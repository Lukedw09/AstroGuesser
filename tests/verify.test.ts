import { describe, expect, it } from "vitest";
import { MARS_CATALOG } from "../shared/mars";
import { dailyLandmarks } from "../shared/daily";
import { MOON_CATALOG } from "../shared/moon";
import { verifyDailyGuesses } from "../shared/verify";

describe("server-side daily score verification", () => {
  it("recomputes a perfect score from landmark coordinates", () => {
    const dateStamp = "2026-12-26";
    const landmarks = dailyLandmarks(MOON_CATALOG, dateStamp, "medium");
    const guesses = landmarks.map((landmark) => ({ lon: landmark.lon, lat: landmark.lat }));
    const verified = verifyDailyGuesses(dateStamp, guesses);
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.result.total).toBe(25000);
    expect(verified.result.rounds).toHaveLength(5);
    expect(verified.result.rounds.every((round) => round.score === 5000)).toBe(true);
  });

  it("scores a missing pin as zero and rejects the wrong guess count", () => {
    const dateStamp = "2026-12-26";
    const landmarks = dailyLandmarks(MOON_CATALOG, dateStamp, "medium");
    const guesses = landmarks.map((landmark, index) =>
      index === 0 ? null : { lon: landmark.lon, lat: landmark.lat },
    );
    const verified = verifyDailyGuesses(dateStamp, guesses);
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.result.rounds[0]?.score).toBe(0);
    expect(verified.result.total).toBe(20000);

    const bad = verifyDailyGuesses(dateStamp, guesses.slice(0, 3));
    expect(bad.ok).toBe(false);
  });

  it("does not trust a raw client total", () => {
    const verified = verifyDailyGuesses("2026-12-26", [
      { lon: 0, lat: 0 },
      { lon: 10, lat: 10 },
      { lon: -20, lat: 5 },
      { lon: 40, lat: -8 },
      { lon: -70, lat: 12 },
    ]);
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.result.total).toBeLessThan(25000);
    expect(verified.result.total).toBeGreaterThanOrEqual(0);
  });

  it("verifies a perfect Mars daily with Mars radius and scoring", () => {
    const dateStamp = "2026-12-26";
    const landmarks = dailyLandmarks(MARS_CATALOG, dateStamp, "medium");
    const guesses = landmarks.map((landmark) => ({ lon: landmark.lon, lat: landmark.lat }));
    const verified = verifyDailyGuesses(dateStamp, guesses, "mars");
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.result.total).toBe(25000);
    expect(landmarks.every((landmark) => landmark.bodyId === "mars")).toBe(true);
  });
});
