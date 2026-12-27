import type { PublicRoomState } from "../../shared/room";
import type { BodyId, Difficulty, MultiplayerTimer } from "../../shared/types";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

export type ApiStatus = "unknown" | "online" | "offline";

export type LeaderboardEntry = {
  rank: number;
  displayName: string;
  score: number;
  submittedAt: string;
};

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function parseJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const response = await fetch(apiUrl("/api/health"), { method: "GET" });
    if (!response.ok) return false;
    const data = await parseJson(response);
    return data.ok === true;
  } catch {
    return false;
  }
}

export async function fetchLeaderboard(date: string, bodyId: BodyId = "moon"): Promise<
  | { ok: true; date: string; entries: LeaderboardEntry[] }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch(
      apiUrl(`/api/daily/leaderboard?date=${encodeURIComponent(date)}&body=${encodeURIComponent(bodyId)}`),
    );
    const data = await parseJson(response);
    if (!response.ok) {
      return { ok: false, error: String(data.error ?? "Leaderboard unavailable.") };
    }
    return {
      ok: true,
      date: String(data.date ?? date),
      entries: Array.isArray(data.entries) ? (data.entries as LeaderboardEntry[]) : [],
    };
  } catch {
    return { ok: false, error: "Leaderboard API is unreachable. Classic and Daily still play locally." };
  }
}

export async function submitDailyScore(payload: {
  dateStamp: string;
  displayName: string;
  clientToken: string;
  bodyId: BodyId;
  guesses: Array<{ lon: number; lat: number } | null>;
}): Promise<
  | { ok: true; score: number; rank: number; displayName: string }
  | { ok: false; error: string; alreadySubmitted?: boolean; score?: number; rank?: number }
> {
  try {
    const response = await fetch(apiUrl("/api/daily/submit"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await parseJson(response);
    if (response.status === 409) {
      const entry = data.entry as { score?: number } | undefined;
      const rank = Number(data.rank ?? 0);
      return {
        ok: false,
        alreadySubmitted: true,
        score: entry?.score,
        rank: rank > 0 ? rank : undefined,
        error: String(data.error ?? "Already submitted today."),
      };
    }
    if (!response.ok) {
      return { ok: false, error: String(data.error ?? "Could not submit daily score.") };
    }
    return {
      ok: true,
      score: Number(data.score ?? 0),
      rank: Number(data.rank ?? 0),
      displayName: String(data.displayName ?? payload.displayName),
    };
  } catch {
    return { ok: false, error: "Could not reach the leaderboard API. Your local daily score is still saved." };
  }
}

export async function createRoom(payload: {
  displayName: string;
  clientToken: string;
  bodyId: BodyId;
  difficulty: Difficulty;
  timerSeconds: MultiplayerTimer;
}): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  try {
    const response = await fetch(apiUrl("/api/rooms"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await parseJson(response);
    if (!response.ok) return { ok: false, error: String(data.error ?? "Could not create room.") };
    return { ok: true, code: String(data.code) };
  } catch {
    return { ok: false, error: "Multiplayer API is unreachable." };
  }
}

export async function lookupRoom(code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(code)}`));
    const data = await parseJson(response);
    if (!response.ok) return { ok: false, error: String(data.error ?? "Room not found.") };
    return { ok: true };
  } catch {
    return { ok: false, error: "Multiplayer API is unreachable." };
  }
}

export function roomSocketUrl(code: string, displayName: string, clientToken: string): string {
  const base = API_BASE || `${window.location.protocol}//${window.location.host}`;
  const url = new URL(`/api/rooms/${encodeURIComponent(code)}/ws`, base);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("name", displayName);
  url.searchParams.set("token", clientToken);
  return url.toString();
}

export type RoomSocketHandlers = {
  onState: (state: PublicRoomState) => void;
  onError: (error: string) => void;
  onClose: () => void;
};

export function connectRoomSocket(
  code: string,
  displayName: string,
  clientToken: string,
  handlers: RoomSocketHandlers,
): WebSocket {
  const socket = new WebSocket(roomSocketUrl(code, displayName, clientToken));
  socket.addEventListener("message", (event) => {
    if (typeof event.data !== "string" || event.data === "pong") return;
    try {
      const payload = JSON.parse(event.data) as { type?: string; state?: PublicRoomState; error?: string };
      if (payload.type === "state" && payload.state) handlers.onState(payload.state);
      if (payload.type === "error" && payload.error) handlers.onError(payload.error);
    } catch {
      handlers.onError("Received an unreadable room update.");
    }
  });
  socket.addEventListener("close", () => handlers.onClose());
  socket.addEventListener("error", () => handlers.onError("Room connection failed."));
  return socket;
}
