import { getCatalog, isBodyId } from "./catalogs";
import { isClientToken, validateDisplayName } from "./names";
import { hashString } from "./rng";
import { buildRoundView, isDifficulty, pickClassicLandmarks, type RoundView } from "./rounds";
import { scoreGuess } from "./verify";
import {
  MULTIPLAYER_ROUNDS,
  MULTIPLAYER_TIMERS,
  PLAYER_COLORS,
  ROOM_PLAYER_MAX,
  ROOM_PLAYER_MIN,
  type BodyId,
  type Difficulty,
  type GuessPoint,
  type Landmark,
  type LonLat,
  type MultiplayerTimer,
} from "./types";

export type RoomPhase = "lobby" | "playing" | "reveal" | "summary";

export type RoomPlayer = {
  id: string;
  clientToken: string;
  displayName: string;
  color: string;
  connected: boolean;
  score: number;
  guess: GuessPoint;
  locked: boolean;
};

export type RoomRoundResult = {
  playerId: string;
  displayName: string;
  color: string;
  guess: GuessPoint;
  distanceKm: number;
  score: number;
};

export type RoomState = {
  code: string;
  hostId: string;
  bodyId: BodyId;
  difficulty: Difficulty;
  timerSeconds: MultiplayerTimer;
  phase: RoomPhase;
  matchId: string;
  roundIndex: number;
  landmarks: Landmark[];
  views: RoundView[];
  players: RoomPlayer[];
  roundStartedAt: number | null;
  roundEndsAt: number | null;
  lastResults: RoomRoundResult[];
  autoAdvanceAt: number | null;
};

export type PublicPlayer = {
  id: string;
  displayName: string;
  color: string;
  connected: boolean;
  score: number;
  locked: boolean;
  guess: GuessPoint;
};

export type PublicRoundView = {
  camera: LonLat;
  crop: RoundView["crop"];
  spec: RoundView["spec"];
};

export type PublicRoomState = {
  code: string;
  hostId: string;
  youId: string | null;
  bodyId: BodyId;
  difficulty: Difficulty;
  timerSeconds: MultiplayerTimer;
  phase: RoomPhase;
  roundIndex: number;
  rounds: number;
  players: PublicPlayer[];
  view: PublicRoundView | null;
  target: (LonLat & { name: string; region: string; fact: string }) | null;
  roundStartedAt: number | null;
  roundEndsAt: number | null;
  lastResults: RoomRoundResult[];
  autoAdvanceAt: number | null;
  serverNow: number;
};

export type RoomActionResult =
  | { ok: true; state: RoomState }
  | { ok: false; error: string };

export function isMultiplayerTimer(value: unknown): value is MultiplayerTimer {
  return (MULTIPLAYER_TIMERS as readonly number[]).includes(value as number);
}

export function createRoomState(opts: {
  code: string;
  hostId: string;
  clientToken: string;
  displayName: string;
  bodyId?: BodyId;
  difficulty: Difficulty;
  timerSeconds: MultiplayerTimer;
}): RoomState {
  return {
    code: opts.code,
    hostId: opts.hostId,
    bodyId: opts.bodyId ?? "moon",
    difficulty: opts.difficulty,
    timerSeconds: opts.timerSeconds,
    phase: "lobby",
    matchId: "",
    roundIndex: 0,
    landmarks: [],
    views: [],
    players: [
      {
        id: opts.hostId,
        clientToken: opts.clientToken,
        displayName: opts.displayName,
        color: PLAYER_COLORS[0],
        connected: false,
        score: 0,
        guess: null,
        locked: false,
      },
    ],
    roundStartedAt: null,
    roundEndsAt: null,
    lastResults: [],
    autoAdvanceAt: null,
  };
}

function nextColor(players: RoomPlayer[]): string {
  const used = new Set(players.map((player) => player.color));
  return (
    PLAYER_COLORS.find((color) => !used.has(color)) ??
    PLAYER_COLORS[players.length % PLAYER_COLORS.length]!
  );
}

export function joinRoom(
  state: RoomState,
  opts: { playerId: string; clientToken: string; displayName: string },
): RoomActionResult & { playerId?: string } {
  const name = validateDisplayName(opts.displayName);
  if (!name.ok) return name;
  if (!isClientToken(opts.clientToken)) {
    return { ok: false, error: "Missing or invalid client token." };
  }

  const existing = state.players.find((player) => player.clientToken === opts.clientToken);
  if (existing) {
    existing.displayName = name.name;
    existing.connected = true;
    return { ok: true, state, playerId: existing.id };
  }

  if (state.phase !== "lobby" && state.phase !== "summary") {
    return { ok: false, error: "This match is already underway. Wait for the next lobby." };
  }
  if (state.players.length >= ROOM_PLAYER_MAX) {
    return { ok: false, error: `Rooms hold at most ${ROOM_PLAYER_MAX} players.` };
  }

  const player: RoomPlayer = {
    id: opts.playerId,
    clientToken: opts.clientToken,
    displayName: name.name,
    color: nextColor(state.players),
    connected: true,
    score: 0,
    guess: null,
    locked: false,
  };
  state.players.push(player);
  if (!state.hostId) state.hostId = player.id;
  return { ok: true, state, playerId: player.id };
}

export function markDisconnected(state: RoomState, playerId: string): RoomState {
  const player = state.players.find((entry) => entry.id === playerId);
  if (player) player.connected = false;
  if (state.hostId === playerId) {
    const nextHost = state.players.find((entry) => entry.connected);
    if (nextHost) state.hostId = nextHost.id;
  }
  return state;
}

function connectedPlayers(state: RoomState): RoomPlayer[] {
  return state.players.filter((player) => player.connected);
}

function startRound(state: RoomState, now: number): void {
  state.phase = "playing";
  state.roundStartedAt = now;
  state.roundEndsAt = now + state.timerSeconds * 1000;
  state.autoAdvanceAt = null;
  state.lastResults = [];
  for (const player of state.players) {
    player.guess = null;
    player.locked = false;
  }
}

export function startMatch(
  state: RoomState,
  playerId: string,
  now: number,
  matchId: string,
): RoomActionResult {
  if (playerId !== state.hostId) return { ok: false, error: "Only the host can start the match." };
  if (state.phase !== "lobby" && state.phase !== "summary") {
    return { ok: false, error: "The match is already running." };
  }
  const ready = connectedPlayers(state);
  if (ready.length < ROOM_PLAYER_MIN) {
    return { ok: false, error: "Need at least one connected player to start." };
  }

  const catalog = getCatalog(state.bodyId ?? "moon");
  const seed = hashString(`astroguesser:room:${state.code}:${matchId}`);
  state.matchId = matchId;
  state.landmarks = pickClassicLandmarks(catalog, state.difficulty, seed);
  state.views = state.landmarks.map((landmark, index) =>
    buildRoundView(
      catalog,
      landmark,
      state.difficulty,
      hashString(`astroguesser:room-view:${state.code}:${matchId}:${index}`),
    ),
  );
  state.roundIndex = 0;
  for (const player of state.players) {
    player.score = 0;
  }
  startRound(state, now);
  return { ok: true, state };
}

export function placeGuess(state: RoomState, playerId: string, guess: GuessPoint): RoomActionResult {
  if (state.phase !== "playing") return { ok: false, error: "Guesses are only accepted during a round." };
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player) return { ok: false, error: "Unknown player." };
  if (player.locked) return { ok: false, error: "Guess already locked." };
  player.guess = guess;
  return { ok: true, state };
}

export function lockGuess(
  state: RoomState,
  playerId: string,
  guess: GuessPoint | undefined,
  now: number,
): RoomActionResult {
  if (state.phase !== "playing") return { ok: false, error: "Lock-in is only available during a round." };
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player) return { ok: false, error: "Unknown player." };
  if (guess !== undefined) player.guess = guess;
  player.locked = true;
  maybeEndRound(state, now);
  return { ok: true, state };
}

export function maybeEndRound(state: RoomState, now: number): boolean {
  if (state.phase !== "playing") return false;
  const active = connectedPlayers(state);
  const timedOut = state.roundEndsAt !== null && now >= state.roundEndsAt;
  const allLocked = active.length > 0 && active.every((player) => player.locked);
  if (!timedOut && !allLocked) return false;

  const landmark = state.landmarks[state.roundIndex];
  if (!landmark) return false;
  const target = { lon: landmark.lon, lat: landmark.lat };
  state.lastResults = state.players.map((player) => {
    const scored = scoreGuess(player.guess, target, state.bodyId ?? "moon");
    player.score += scored.score;
    player.locked = true;
    return {
      playerId: player.id,
      displayName: player.displayName,
      color: player.color,
      guess: player.guess,
      distanceKm: scored.distanceKm,
      score: scored.score,
    };
  });
  state.phase = "reveal";
  state.roundEndsAt = null;
  state.autoAdvanceAt = now + 12_000;
  return true;
}

export function advanceRound(state: RoomState, playerId: string | null, now: number): RoomActionResult {
  if (state.phase !== "reveal") return { ok: false, error: "Nothing to advance." };
  if (playerId && playerId !== state.hostId) {
    return { ok: false, error: "Only the host can advance the round." };
  }
  const nextIndex = state.roundIndex + 1;
  if (nextIndex >= state.landmarks.length || nextIndex >= MULTIPLAYER_ROUNDS) {
    state.phase = "summary";
    state.autoAdvanceAt = null;
    return { ok: true, state };
  }
  state.roundIndex = nextIndex;
  startRound(state, now);
  return { ok: true, state };
}

export function maybeAutoAdvance(state: RoomState, now: number): boolean {
  if (state.phase !== "reveal" || state.autoAdvanceAt === null || now < state.autoAdvanceAt) {
    return false;
  }
  const result = advanceRound(state, null, now);
  return result.ok;
}

export function playAgain(state: RoomState, playerId: string): RoomActionResult {
  if (playerId !== state.hostId) return { ok: false, error: "Only the host can start a rematch." };
  if (state.phase !== "summary") {
    return { ok: false, error: "Play again is available after the match summary." };
  }
  state.phase = "lobby";
  state.matchId = "";
  state.roundIndex = 0;
  state.landmarks = [];
  state.views = [];
  state.lastResults = [];
  state.roundStartedAt = null;
  state.roundEndsAt = null;
  state.autoAdvanceAt = null;
  for (const player of state.players) {
    player.score = 0;
    player.guess = null;
    player.locked = false;
  }
  return { ok: true, state };
}

export function publicRoomState(state: RoomState, youId: string | null, now: number): PublicRoomState {
  const view = state.views[state.roundIndex] ?? null;
  const landmark = state.landmarks[state.roundIndex] ?? null;
  const reveal = state.phase === "reveal" || state.phase === "summary";
  return {
    code: state.code,
    hostId: state.hostId,
    youId,
    bodyId: state.bodyId ?? "moon",
    difficulty: state.difficulty,
    timerSeconds: state.timerSeconds,
    phase: state.phase,
    roundIndex: state.roundIndex,
    rounds: MULTIPLAYER_ROUNDS,
    players: state.players.map((player) => ({
      id: player.id,
      displayName: player.displayName,
      color: player.color,
      connected: player.connected,
      score: player.score,
      locked: player.locked,
      guess: reveal || player.id === youId ? player.guess : null,
    })),
    view: view ? { camera: view.camera, crop: view.crop, spec: view.spec } : null,
    target:
      reveal && landmark
        ? {
            lon: landmark.lon,
            lat: landmark.lat,
            name: landmark.name,
            region: landmark.region,
            fact: landmark.fact,
          }
        : null,
    roundStartedAt: state.roundStartedAt,
    roundEndsAt: state.roundEndsAt,
    lastResults: reveal ? state.lastResults : [],
    autoAdvanceAt: state.autoAdvanceAt,
    serverNow: now,
  };
}

export function parseCreateRoomBody(body: unknown):
  | {
      ok: true;
      displayName: string;
      clientToken: string;
      bodyId: BodyId;
      difficulty: Difficulty;
      timerSeconds: MultiplayerTimer;
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON body." };
  const data = body as Record<string, unknown>;
  const name = validateDisplayName(data.displayName);
  if (!name.ok) return name;
  if (!isClientToken(data.clientToken)) return { ok: false, error: "Missing or invalid client token." };
  const bodyId = data.bodyId === undefined ? "moon" : data.bodyId;
  if (!isBodyId(bodyId)) return { ok: false, error: "Body must be moon or mars." };
  if (!isDifficulty(data.difficulty)) return { ok: false, error: "Difficulty must be easy, medium, or hard." };
  if (!isMultiplayerTimer(data.timerSeconds)) {
    return { ok: false, error: "Timer must be 30, 60, or 90 seconds." };
  }
  return {
    ok: true,
    displayName: name.name,
    clientToken: data.clientToken,
    bodyId,
    difficulty: data.difficulty,
    timerSeconds: data.timerSeconds,
  };
}
