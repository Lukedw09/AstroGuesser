import { generateRoomCode, isRoomCode, sanitizeRoomCode } from "../../shared/names";
import { emptyCors, json, withCors } from "./cors";
import { getLeaderboard, submitDaily } from "./daily";
import { MultiplayerRoom } from "./room";

export { MultiplayerRoom };

async function createRoom(request: Request, env: Env): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(request, { error: "Expected JSON body." }, 400);
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = new Uint8Array(5);
    crypto.getRandomValues(bytes);
    const code = generateRoomCode(bytes);
    const stub = env.MULTIPLAYER_ROOM.getByName(code);
    if (await stub.exists()) continue;
    const created = await stub.create({ ...(body as object), code });
    if (!created.ok) return json(request, { error: created.error }, 400);
    return json(request, {
      code,
      wsPath: `/api/rooms/${code}/ws`,
    });
  }
  return json(request, { error: "Could not allocate a room code. Try again." }, 503);
}

async function roomInfo(request: Request, env: Env, code: string): Promise<Response> {
  const stub = env.MULTIPLAYER_ROOM.getByName(code);
  if (!(await stub.exists())) return json(request, { error: "Room not found." }, 404);
  const response = await stub.fetch(new Request("https://room.internal/info"));
  const payload = await response.json();
  return json(request, payload, response.status);
}

async function roomSocket(request: Request, env: Env, code: string): Promise<Response> {
  if (request.headers.get("Upgrade") !== "websocket") {
    return json(request, { error: "Expected a WebSocket upgrade." }, 426);
  }
  const stub = env.MULTIPLAYER_ROOM.getByName(code);
  if (!(await stub.exists())) return json(request, { error: "Room not found." }, 404);
  return stub.fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return emptyCors(request);
    }

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return json(request, { ok: true, service: "astroguesser-api" });
      }

      if (url.pathname === "/api/daily/leaderboard" && request.method === "GET") {
        return withCors(request, await getLeaderboard(request, env));
      }

      if (url.pathname === "/api/daily/submit" && request.method === "POST") {
        return withCors(request, await submitDaily(request, env));
      }

      if (url.pathname === "/api/rooms" && request.method === "POST") {
        return createRoom(request, env);
      }

      const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)(?:\/(ws))?$/);
      if (roomMatch) {
        const code = sanitizeRoomCode(roomMatch[1]);
        if (!isRoomCode(code)) return json(request, { error: "Invalid room code." }, 400);
        if (roomMatch[2] === "ws") return roomSocket(request, env, code);
        if (request.method === "GET") return roomInfo(request, env, code);
      }

      return json(request, { error: "Not found." }, 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ message: "request failed", error: message, path: url.pathname }));
      return json(request, { error: "Internal server error." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
