import { MOON_LANDMARKS } from "./moon-landmarks";
import type { CropSpec, Difficulty, Landmark } from "./types";

export const MOON_ID = "moon";
export const MOON_RADIUS_KM = 1737.4;
export const MOON_FULL_SCORE_KM = 25;
export const MOON_SCORE_DECAY_KM = 450;
export const MOON_MAX_ROUND_SCORE = 5000;
export const MOON_ROUNDS_PER_GAME = 5;

export const MOON_CROP_BY_DIFFICULTY: Record<Difficulty, CropSpec> = {
  easy: {
    lonHalfSpan: 18,
    latHalfSpan: 12,
    startZoom: 5,
    maxZoom: 8,
    centerJitter: 0.12,
  },
  medium: {
    lonHalfSpan: 15,
    latHalfSpan: 10,
    startZoom: 5,
    maxZoom: 8,
    centerJitter: 0.22,
  },
  hard: {
    lonHalfSpan: 12,
    latHalfSpan: 8,
    startZoom: 6,
    maxZoom: 8,
    centerJitter: 0.35,
  },
};

export const MOON_SCORE_CURVE = {
  maxRoundScore: MOON_MAX_ROUND_SCORE,
  fullScoreKm: MOON_FULL_SCORE_KM,
  scoreDecayKm: MOON_SCORE_DECAY_KM,
};

export type MoonCatalog = {
  id: string;
  meanRadiusKm: number;
  landmarks: Landmark[];
  cropByDifficulty: Record<Difficulty, CropSpec>;
  fullScoreKm: number;
  scoreDecayKm: number;
  maxRoundScore: number;
  roundsPerGame: number;
};

export const MOON_CATALOG: MoonCatalog = {
  id: MOON_ID,
  meanRadiusKm: MOON_RADIUS_KM,
  landmarks: MOON_LANDMARKS,
  cropByDifficulty: MOON_CROP_BY_DIFFICULTY,
  fullScoreKm: MOON_FULL_SCORE_KM,
  scoreDecayKm: MOON_SCORE_DECAY_KM,
  maxRoundScore: MOON_MAX_ROUND_SCORE,
  roundsPerGame: MOON_ROUNDS_PER_GAME,
};
