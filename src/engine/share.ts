import type { Difficulty } from "../bodies/types";
import { formatKm, formatScore } from "./geo";

export const SHARE_SITE_URL = "https://astroguesser.lukedw09.com";

export type ShareRound = {
  score: number;
  distanceKm?: number;
};

export type ShareTextOptions = {
  bodyName: string;
  mode: "daily" | "classic";
  dateStamp?: string;
  difficulty?: Difficulty;
  rounds: ShareRound[];
  total: number;
  maxTotal: number;
  rank?: number | null;
};

export function scorePip(score: number): string {
  if (score >= 5000) return "🌕";
  if (score >= 4000) return "🌖";
  if (score >= 2500) return "🌗";
  if (score >= 1000) return "🌘";
  return "🌑";
}

export function formatShareScoreLine(total: number, maxTotal: number, rank?: number | null): string {
  const score = `${formatScore(total)} / ${formatScore(maxTotal)}`;
  if (rank != null && rank > 0) return `Rank #${rank} · ${score}`;
  return score;
}

export function buildShareText(opts: ShareTextOptions): string {
  const lines = ["AstroGuesser"];

  if (opts.mode === "daily") {
    lines.push(`${opts.bodyName} · ${opts.dateStamp ?? ""}`.trim());
    lines.push(formatShareScoreLine(opts.total, opts.maxTotal, opts.rank));
  } else {
    lines.push(`${opts.bodyName} Classic`);
    if (opts.difficulty) lines.push(opts.difficulty.toUpperCase());
    lines.push(formatShareScoreLine(opts.total, opts.maxTotal));
  }

  lines.push(opts.rounds.map((round) => scorePip(round.score)).join(""));

  if (opts.rounds.some((round) => round.distanceKm != null)) {
    lines.push(
      opts.rounds
        .map((round) => (round.distanceKm == null ? "—" : formatKm(round.distanceKm).replace(/ km$/, "")))
        .join(" · ") + " km",
    );
  } else {
    lines.push(opts.rounds.map((round) => formatScore(round.score)).join(" · "));
  }

  lines.push(SHARE_SITE_URL);
  return lines.join("\n");
}

export function buildTweetIntentUrl(text: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

export function scoreCardFileName(opts: {
  bodyName: string;
  mode: "daily" | "classic";
  dateStamp?: string;
  difficulty?: string;
}): string {
  const body = opts.bodyName.toLowerCase();
  if (opts.mode === "daily" && opts.dateStamp) {
    return `astroguesser-${body}-daily-${opts.dateStamp}.png`;
  }
  const difficulty = opts.difficulty ?? "classic";
  return `astroguesser-${body}-classic-${difficulty}.png`;
}
