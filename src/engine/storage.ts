import type { BodyId, Difficulty } from "../bodies/types";

const PREFIX = "astroguesser.v1";

export type DailyRecord = {
  date: string;
  score: number;
  completedAt: string;
};

export type PersistedStats = {
  bestClassic: Partial<Record<Difficulty, number>>;
  bestDaily: number;
  daily: DailyRecord | null;
  streak: number;
  lastDailyDate: string | null;
};

function storageKey(bodyId: BodyId, suffix: string): string {
  return bodyId === "moon" ? `${PREFIX}.${suffix}` : `${PREFIX}.${bodyId}.${suffix}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadStats(bodyId: BodyId = "moon"): PersistedStats {
  return {
    bestClassic: readJson(storageKey(bodyId, "bestClassic"), {}),
    bestDaily: readJson(storageKey(bodyId, "bestDaily"), 0),
    daily: readJson(storageKey(bodyId, "daily"), null),
    streak: readJson(storageKey(bodyId, "streak"), 0),
    lastDailyDate: readJson(storageKey(bodyId, "lastDailyDate"), null),
  };
}

export function recordClassicScore(difficulty: Difficulty, score: number, bodyId: BodyId = "moon"): PersistedStats {
  const stats = loadStats(bodyId);
  const prev = stats.bestClassic[difficulty] ?? 0;
  if (score > prev) {
    stats.bestClassic[difficulty] = score;
    writeJson(storageKey(bodyId, "bestClassic"), stats.bestClassic);
  }
  return loadStats(bodyId);
}

function previousUtcDate(dateStamp: string): string {
  const d = new Date(`${dateStamp}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function recordDailyScore(dateStamp: string, score: number, bodyId: BodyId = "moon"): PersistedStats {
  const stats = loadStats(bodyId);
  const alreadyToday = stats.daily?.date === dateStamp;
  if (!alreadyToday) {
    const yesterday = previousUtcDate(dateStamp);
    stats.streak = stats.lastDailyDate === yesterday ? stats.streak + 1 : 1;
    stats.lastDailyDate = dateStamp;
    writeJson(storageKey(bodyId, "streak"), stats.streak);
    writeJson(storageKey(bodyId, "lastDailyDate"), stats.lastDailyDate);
  }
  if (!alreadyToday || score > (stats.daily?.score ?? 0)) {
    stats.daily = { date: dateStamp, score, completedAt: new Date().toISOString() };
    writeJson(storageKey(bodyId, "daily"), stats.daily);
  }
  if (score > stats.bestDaily) {
    stats.bestDaily = score;
    writeJson(storageKey(bodyId, "bestDaily"), stats.bestDaily);
  }
  return loadStats(bodyId);
}

export function dailyCompletedToday(dateStamp: string, bodyId: BodyId = "moon"): DailyRecord | null {
  const stats = loadStats(bodyId);
  return stats.daily?.date === dateStamp ? stats.daily : null;
}
