import type { Difficulty } from "../bodies/types";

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

export function loadStats(): PersistedStats {
  return {
    bestClassic: readJson(`${PREFIX}.bestClassic`, {}),
    bestDaily: readJson(`${PREFIX}.bestDaily`, 0),
    daily: readJson(`${PREFIX}.daily`, null),
    streak: readJson(`${PREFIX}.streak`, 0),
    lastDailyDate: readJson(`${PREFIX}.lastDailyDate`, null),
  };
}

export function recordClassicScore(difficulty: Difficulty, score: number): PersistedStats {
  const stats = loadStats();
  const prev = stats.bestClassic[difficulty] ?? 0;
  if (score > prev) {
    stats.bestClassic[difficulty] = score;
    writeJson(`${PREFIX}.bestClassic`, stats.bestClassic);
  }
  return loadStats();
}

function previousUtcDate(dateStamp: string): string {
  const d = new Date(`${dateStamp}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function recordDailyScore(dateStamp: string, score: number): PersistedStats {
  const stats = loadStats();
  const alreadyToday = stats.daily?.date === dateStamp;
  if (!alreadyToday) {
    const yesterday = previousUtcDate(dateStamp);
    stats.streak = stats.lastDailyDate === yesterday ? stats.streak + 1 : 1;
    stats.lastDailyDate = dateStamp;
    writeJson(`${PREFIX}.streak`, stats.streak);
    writeJson(`${PREFIX}.lastDailyDate`, stats.lastDailyDate);
  }
  if (!alreadyToday || score > (stats.daily?.score ?? 0)) {
    stats.daily = { date: dateStamp, score, completedAt: new Date().toISOString() };
    writeJson(`${PREFIX}.daily`, stats.daily);
  }
  if (score > stats.bestDaily) {
    stats.bestDaily = score;
    writeJson(`${PREFIX}.bestDaily`, stats.bestDaily);
  }
  return loadStats();
}

export function dailyCompletedToday(dateStamp: string): DailyRecord | null {
  const stats = loadStats();
  return stats.daily?.date === dateStamp ? stats.daily : null;
}
