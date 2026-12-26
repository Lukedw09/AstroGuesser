import { MARS_LANDMARKS } from "./mars-landmarks";
import type { BodyId, CropSpec, Difficulty, Landmark } from "./types";

export const MARS_ID: BodyId = "mars";
export const MARS_RADIUS_KM = 3389.5;
/** Moon 25 km full-score radius scaled by Mars/Moon mean radii (~1.951). */
export const MARS_FULL_SCORE_KM = 49;
/** Moon 450 km decay length scaled by Mars/Moon mean radii (~1.951). */
export const MARS_SCORE_DECAY_KM = 878;
export const MARS_MAX_ROUND_SCORE = 5000;
export const MARS_ROUNDS_PER_GAME = 5;

export const MARS_CROP_BY_DIFFICULTY: Record<Difficulty, CropSpec> = {
  easy: {
    lonHalfSpan: 18,
    latHalfSpan: 12,
    startZoom: 5,
    maxZoom: 7,
    centerJitter: 0.12,
  },
  medium: {
    lonHalfSpan: 15,
    latHalfSpan: 10,
    startZoom: 5,
    maxZoom: 7,
    centerJitter: 0.22,
  },
  hard: {
    lonHalfSpan: 12,
    latHalfSpan: 8,
    startZoom: 6,
    maxZoom: 7,
    centerJitter: 0.35,
  },
};

export type BodyCatalog = {
  id: BodyId;
  meanRadiusKm: number;
  landmarks: Landmark[];
  cropByDifficulty: Record<Difficulty, CropSpec>;
  fullScoreKm: number;
  scoreDecayKm: number;
  maxRoundScore: number;
  roundsPerGame: number;
};

export const MARS_CATALOG: BodyCatalog = {
  id: MARS_ID,
  meanRadiusKm: MARS_RADIUS_KM,
  landmarks: MARS_LANDMARKS,
  cropByDifficulty: MARS_CROP_BY_DIFFICULTY,
  fullScoreKm: MARS_FULL_SCORE_KM,
  scoreDecayKm: MARS_SCORE_DECAY_KM,
  maxRoundScore: MARS_MAX_ROUND_SCORE,
  roundsPerGame: MARS_ROUNDS_PER_GAME,
};
