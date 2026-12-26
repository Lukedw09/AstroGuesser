import type { BodyConfig, Difficulty, Landmark } from "../bodies/types";
import { hashString, mulberry32, shuffleInPlace } from "./rng";
import { landmarksForDifficulty } from "./rounds";

export function utcDateStamp(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function dailySeed(bodyId: string, dateStamp: string): number {
  return hashString(`astroguesser:${bodyId}:daily:${dateStamp}`);
}

export function dailyLandmarks(
  body: BodyConfig,
  dateStamp: string,
  difficulty: Difficulty = "medium",
): Landmark[] {
  const pool = landmarksForDifficulty(body, difficulty);
  const rand = mulberry32(dailySeed(body.id, dateStamp));
  const shuffled = shuffleInPlace([...pool], rand);
  return shuffled.slice(0, body.roundsPerGame);
}

export function dailyJitterSeed(dateStamp: string, roundIndex: number): number {
  return hashString(`astroguesser:daily-jitter:${dateStamp}:${roundIndex}`);
}
