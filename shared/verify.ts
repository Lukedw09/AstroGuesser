import { dailyLandmarks } from "./daily";
import { haversineKm } from "./geo";
import { MOON_CATALOG } from "./moon";
import { scoreDistance } from "./scoring";
import type { DailyScoreResult, GuessPoint, LonLat, RoundScore } from "./types";

export function isLonLat(value: unknown): value is LonLat {
  if (!value || typeof value !== "object") return false;
  const point = value as { lon?: unknown; lat?: unknown };
  return (
    typeof point.lon === "number" &&
    typeof point.lat === "number" &&
    Number.isFinite(point.lon) &&
    Number.isFinite(point.lat) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lon >= -180 &&
    point.lon <= 180
  );
}

export function parseGuess(value: unknown): GuessPoint | undefined {
  if (value === null) return null;
  if (isLonLat(value)) return { lon: value.lon, lat: value.lat };
  return undefined;
}

export function scoreGuess(guess: GuessPoint, target: LonLat): RoundScore {
  const distanceKm = guess
    ? haversineKm(guess, target, MOON_CATALOG.meanRadiusKm)
    : Math.PI * MOON_CATALOG.meanRadiusKm;
  const score = guess ? scoreDistance(distanceKm, MOON_CATALOG) : 0;
  return {
    landmarkId: "",
    guess,
    distanceKm,
    score,
  };
}

export function verifyDailyGuesses(
  dateStamp: string,
  guesses: unknown,
): { ok: true; result: DailyScoreResult } | { ok: false; error: string } {
  if (!Array.isArray(guesses)) {
    return { ok: false, error: "Guesses must be an array of five round pins." };
  }
  const landmarks = dailyLandmarks(MOON_CATALOG, dateStamp, "medium");
  if (guesses.length !== landmarks.length) {
    return { ok: false, error: `Expected ${landmarks.length} daily guesses.` };
  }

  const rounds: RoundScore[] = [];
  for (let i = 0; i < landmarks.length; i++) {
    const parsed = parseGuess(guesses[i]);
    if (parsed === undefined) {
      return { ok: false, error: `Round ${i + 1} guess is invalid.` };
    }
    const landmark = landmarks[i]!;
    const scored = scoreGuess(parsed, { lon: landmark.lon, lat: landmark.lat });
    rounds.push({ ...scored, landmarkId: landmark.id });
  }

  const total = rounds.reduce((sum, round) => sum + round.score, 0);
  return {
    ok: true,
    result: {
      dateStamp,
      rounds,
      total,
      maxTotal: MOON_CATALOG.maxRoundScore * MOON_CATALOG.roundsPerGame,
    },
  };
}
