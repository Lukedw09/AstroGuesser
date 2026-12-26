import { MOON_CATALOG, type MoonCatalog } from "./moon";
import { hashString, mulberry32, shuffleInPlace } from "./rng";
import { landmarksForDifficulty } from "./rounds";
import type { Difficulty, Landmark } from "./types";

export function utcDateStamp(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function isUtcDateStamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function dailySeed(bodyId: string, dateStamp: string): number {
  return hashString(`astroguesser:${bodyId}:daily:${dateStamp}`);
}

export function dailyLandmarks(
  body: MoonCatalog = MOON_CATALOG,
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

export function dailyViewSeed(dateStamp: string, roundIndex: number): number {
  return hashString(`daily-view:${dateStamp}:${roundIndex}`);
}

export function recentUtcDates(today: string, count = 7): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${today}T00:00:00.000Z`);
  for (let i = 0; i < count; i++) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return dates;
}
