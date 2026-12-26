import { DurableObject } from "cloudflare:workers";
import { isClientToken, validateDisplayName } from "../../shared/names";
import {
  advanceRound,
  createRoomState,
  joinRoom,
  lockGuess,
  markDisconnected,
  maybeAutoAdvance,
  maybeEndRound,
  parseCreateRoomBody,
  placeGuess,
  playAgain,
  publicRoomState,
  startMatch,
  type RoomState,
} from "../../shared/room";
import { parseGuess } from "../../shared/verify";

type SocketAttachment = {
  playerId: string;
  clientToken: string;
};

type ClientMessage =
  | { type: "join"; displayName: string; clientToken: string }
  | { type: "start" }
  | { type: "guess"; lon: number; lat: number }
  | { type: "lock"; lon?: number; lat?: number }
  | { type: "next" }
  | { type: "playAgain" }
  | { type: "rename"; displayName: string };

export class MultiplayerRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          json TEXT NOT NULL
        )
      `);
    });
  }

  private load(): RoomState | null {
    const row = this.ctx.storage.sql
      .exec<{ json: string }>("SELECT json FROM room_state WHERE id = 1")
      .toArray()[0];
    if (!row) return null;
    return JSON.parse(row.json) as RoomState;
  }

  private save(state: RoomState): void {
    this.ctx.storage.sql.exec(
      "INSERT INTO room_state (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json",
      JSON.stringify(state),
    );
  }

  async exists(): Promise<boolean> {
    return this.load() !== null;
  }

  async create(payload: unknown): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
    if (this.load()) return { ok: false, error: "Room already exists." };
    const parsed = parseCreateRoomBody(payload);
    if (!parsed.ok) return parsed;
    const code =
      payload && typeof payload === "object" && typeof (payload as { code?: unknown }).code === "string"
        ? (payload as { code: string }).code
        : "";
    if (!code) return { ok: false, error: "Missing room code." };
    const hostId = crypto.randomUUID();
    const state = createRoomState({
      code,
      hostId,
      clientToken: parsed.clientToken,
      displayName: parsed.displayName,
      bodyId: parsed.bodyId,
      difficulty: parsed.difficulty,
      timerSeconds: parsed.timerSeconds,
    });
    this.save(state);
    return { ok: true, code };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade") !== "websocket") {
      const state = this.load();
      if (!state) return Response.json({ error: "Room not found." }, { status: 404 });
      return Response.json({
        code: state.code,
        phase: state.phase,
        players: state.players.length,
        bodyId: state.bodyId ?? "moon",
        difficulty: state.difficulty,
        timerSeconds: state.timerSeconds,
      });
    }

    const state = this.load();
    if (!state) return new Response("Room not found", { status: 404 });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: "", clientToken: "" } satisfies SocketAttachment);

    const displayName = url.searchParams.get("name") ?? "";
    const clientToken = url.searchParams.get("token") ?? "";
    if (displayName && clientToken) {
      await this.handleJoin(server, displayName, clientToken);
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") {
      ws.send(JSON.stringify({ type: "error", error: "Expected a text message." }));
      return;
    }
    if (message === "ping") {
      ws.send("pong");
      return;
    }

    let parsed: ClientMessage;
    try {
      parsed = JSON.parse(message) as ClientMessage;
    } catch {
      ws.send(JSON.stringify({ type: "error", error: "Invalid JSON." }));
      return;
    }

    const attachment = (ws.deserializeAttachment() as SocketAttachment | null) ?? {
      playerId: "",
      clientToken: "",
    };

    if (parsed.type === "join") {
      await this.handleJoin(ws, parsed.displayName, parsed.clientToken);
      return;
    }

    const state = this.load();
    if (!state || !attachment.playerId) {
      ws.send(JSON.stringify({ type: "error", error: "Join the room first." }));
      return;
    }

    const now = Date.now();
    this.tick(state, now);

    let result: { ok: true; state: RoomState } | { ok: false; error: string } | null = null;
    if (parsed.type === "start") {
      result = startMatch(state, attachment.playerId, now, crypto.randomUUID());
    } else if (parsed.type === "guess") {
      const guess = parseGuess({ lon: parsed.lon, lat: parsed.lat });
      if (guess === undefined || guess === null) {
        result = { ok: false, error: "Invalid guess coordinates." };
      } else {
        result = placeGuess(state, attachment.playerId, guess);
      }
    } else if (parsed.type === "lock") {
      const guess =
        typeof parsed.lon === "number" && typeof parsed.lat === "number"
          ? parseGuess({ lon: parsed.lon, lat: parsed.lat })
          : undefined;
      if (guess === undefined && (parsed.lon !== undefined || parsed.lat !== undefined)) {
        result = { ok: false, error: "Invalid guess coordinates." };
      } else {
        result = lockGuess(state, attachment.playerId, guess ?? undefined, now);
      }
    } else if (parsed.type === "next") {
      result = advanceRound(state, attachment.playerId, now);
    } else if (parsed.type === "playAgain") {
      result = playAgain(state, attachment.playerId);
    } else if (parsed.type === "rename") {
      const name = validateDisplayName(parsed.displayName);
      if (!name.ok) {
        result = name;
      } else {
        const player = state.players.find((entry) => entry.id === attachment.playerId);
        if (player) player.displayName = name.name;
        result = { ok: true, state };
      }
    } else {
      result = { ok: false, error: "Unknown message type." };
    }

    if (!result.ok) {
      ws.send(JSON.stringify({ type: "error", error: result.error }));
      this.broadcast(state, now);
      return;
    }

    this.save(result.state);
    await this.schedule(result.state);
    this.broadcast(result.state, Date.now());
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    const state = this.load();
    if (state && attachment?.playerId) {
      markDisconnected(state, attachment.playerId);
      const now = Date.now();
      maybeEndRound(state, now);
      this.save(state);
      await this.schedule(state);
      this.broadcast(state, now);
    }
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    } else {
      ws.close();
    }
  }

  async alarm(): Promise<void> {
    const state = this.load();
    if (!state) return;
    const now = Date.now();
    this.tick(state, now);
    this.save(state);
    await this.schedule(state);
    this.broadcast(state, now);
  }

  private tick(state: RoomState, now: number): void {
    maybeEndRound(state, now);
    maybeAutoAdvance(state, now);
  }

  private async schedule(state: RoomState): Promise<void> {
    const times = [state.roundEndsAt, state.autoAdvanceAt].filter((value): value is number => value !== null);
    if (!times.length) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Math.min(...times));
  }

  private async handleJoin(ws: WebSocket, displayName: string, clientToken: string): Promise<void> {
    const state = this.load();
    if (!state) {
      ws.send(JSON.stringify({ type: "error", error: "Room not found." }));
      return;
    }
    if (!isClientToken(clientToken)) {
      ws.send(JSON.stringify({ type: "error", error: "Missing or invalid client token." }));
      return;
    }

    const previous = ws.deserializeAttachment() as SocketAttachment | null;
    if (previous?.playerId && previous.clientToken && previous.clientToken !== clientToken) {
      markDisconnected(state, previous.playerId);
    }

    const joined = joinRoom(state, {
      playerId: crypto.randomUUID(),
      clientToken,
      displayName,
    });
    if (!joined.ok) {
      ws.send(JSON.stringify({ type: "error", error: joined.error }));
      return;
    }

    ws.serializeAttachment({
      playerId: joined.playerId ?? "",
      clientToken,
    } satisfies SocketAttachment);

    const now = Date.now();
    this.tick(joined.state, now);
    this.save(joined.state);
    await this.schedule(joined.state);
    this.broadcast(joined.state, now);
  }

  private broadcast(state: RoomState, now: number): void {
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment() as SocketAttachment | null;
      socket.send(
        JSON.stringify({
          type: "state",
          state: publicRoomState(state, attachment?.playerId || null, now),
        }),
      );
    }
  }
}
