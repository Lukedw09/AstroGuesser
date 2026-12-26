import type { Difficulty } from "../bodies/types";
import { formatScore } from "./geo";

export type ShareRound = {
  score: number;
};

function pip(score: number): string {
  if (score >= 5000) return "🌕";
  if (score >= 4000) return "🌖";
  if (score >= 2500) return "🌗";
  if (score >= 1000) return "🌘";
  return "🌑";
}

export function buildShareText(opts: {
  title: string;
  dateStamp?: string;
  difficulty?: Difficulty;
  rounds: ShareRound[];
  total: number;
  maxTotal: number;
}): string {
  const header = opts.dateStamp
    ? `AstroGuesser Daily ${opts.dateStamp}`
    : `AstroGuesser ${opts.title}`;
  const pips = opts.rounds.map((round) => pip(round.score)).join("");
  const lines = [
    header,
    pips,
    opts.rounds.map((round) => formatScore(round.score)).join(" · "),
    `Total ${formatScore(opts.total)} / ${formatScore(opts.maxTotal)}`,
  ];
  if (opts.difficulty && !opts.dateStamp) {
    lines.splice(1, 0, opts.difficulty.toUpperCase());
  }
  return lines.join("\n");
}
