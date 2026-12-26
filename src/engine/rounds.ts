import type {
  BodyConfig,
  CropSpec,
  Difficulty,
  Landmark,
  LonLat,
} from "../bodies/types";
import { clampLat, wrapLon } from "./geo";
import { mulberry32, shuffleInPlace } from "./rng";

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  easy: 0,
  medium: 1,
  hard: 2,
};

export function landmarksForDifficulty(
  body: BodyConfig,
  difficulty: Difficulty,
): Landmark[] {
  const maxRank = DIFFICULTY_RANK[difficulty];
  return body.landmarks.filter((landmark) => {
    if (DIFFICULTY_RANK[landmark.minDifficulty] > maxRank) return false;
    if (difficulty !== "hard" && landmark.side === "far") return false;
    return true;
  });
}

export function pickClassicLandmarks(
  body: BodyConfig,
  difficulty: Difficulty,
  seed: number,
): Landmark[] {
  const pool = landmarksForDifficulty(body, difficulty);
  const rand = mulberry32(seed);
  return shuffleInPlace([...pool], rand).slice(0, body.roundsPerGame);
}

export type RoundView = {
  target: LonLat;
  camera: LonLat;
  crop: {
    west: number;
    east: number;
    south: number;
    north: number;
  };
  spec: CropSpec;
};

export function buildRoundView(
  body: BodyConfig,
  landmark: Landmark,
  difficulty: Difficulty,
  jitterSeed: number,
): RoundView {
  const spec = body.cropByDifficulty[difficulty];
  const rand = mulberry32(jitterSeed);
  const jitterLon = (rand() * 2 - 1) * spec.lonHalfSpan * spec.centerJitter;
  const jitterLat = (rand() * 2 - 1) * spec.latHalfSpan * spec.centerJitter;
  const camera = {
    lon: wrapLon(landmark.lon + jitterLon),
    lat: clampLat(landmark.lat + jitterLat),
  };

  let south = camera.lat - spec.latHalfSpan;
  let north = camera.lat + spec.latHalfSpan;
  if (south < -90) {
    north += -90 - south;
    south = -90;
  }
  if (north > 90) {
    south -= north - 90;
    north = 90;
  }
  south = clampLat(south);
  north = clampLat(north);

  return {
    target: { lon: landmark.lon, lat: landmark.lat },
    camera,
    crop: {
      west: wrapLon(camera.lon - spec.lonHalfSpan),
      east: wrapLon(camera.lon + spec.lonHalfSpan),
      south,
      north,
    },
    spec,
  };
}
