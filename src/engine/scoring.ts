export type ScoreCurve = {
  maxRoundScore: number;
  fullScoreKm: number;
  scoreDecayKm: number;
};

/**
 * Full marks at or inside `fullScoreKm`, then exponential decay.
 * Tuned so a 25 km lunar miss still scores 5,000 and antipodal misses fall near zero.
 */
export function scoreDistance(distanceKm: number, curve: ScoreCurve): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;
  if (distanceKm <= curve.fullScoreKm) return curve.maxRoundScore;
  const extra = distanceKm - curve.fullScoreKm;
  const raw = curve.maxRoundScore * Math.exp(-extra / curve.scoreDecayKm);
  return Math.max(0, Math.round(raw));
}
