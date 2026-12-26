export type BodyId = "moon" | "mars";

export type LonLat = {
  lon: number;
  lat: number;
};

export type LandmarkKind =
  | "crater"
  | "mare"
  | "rille"
  | "mons"
  | "basin"
  | "landing"
  | "vallis"
  | "rupes"
  | "planitia";

export type LandmarkSide = "near" | "far" | "limb" | "pole";

export type Difficulty = "easy" | "medium" | "hard";

export type Landmark = {
  id: string;
  bodyId: BodyId;
  name: string;
  region: string;
  lat: number;
  lon: number;
  kind: LandmarkKind;
  side: LandmarkSide;
  minDifficulty: Difficulty;
  fact: string;
};

export type CropSpec = {
  lonHalfSpan: number;
  latHalfSpan: number;
  startZoom: number;
  maxZoom: number;
  centerJitter: number;
};

export type ScoreCurve = {
  maxRoundScore: number;
  fullScoreKm: number;
  scoreDecayKm: number;
};

export type GuessPoint = LonLat | null;

export type RoundScore = {
  landmarkId: string;
  guess: GuessPoint;
  distanceKm: number;
  score: number;
};

export type DailyScoreResult = {
  dateStamp: string;
  rounds: RoundScore[];
  total: number;
  maxTotal: number;
};

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 20;
export const ROOM_CODE_MIN = 4;
export const ROOM_CODE_MAX = 6;
export const ROOM_PLAYER_MIN = 1;
export const ROOM_PLAYER_MAX = 12;
export const MULTIPLAYER_ROUNDS = 5;
export const MULTIPLAYER_TIMERS = [30, 60, 90] as const;
export type MultiplayerTimer = (typeof MULTIPLAYER_TIMERS)[number];

export const PLAYER_COLORS = [
  "#f8f090",
  "#78c8f8",
  "#f0a0c8",
  "#90e0b0",
  "#f0b070",
  "#c8a0f0",
  "#70d0d8",
  "#f08080",
  "#d0e070",
  "#80a8f0",
  "#e0c090",
  "#b0f0e0",
] as const;
