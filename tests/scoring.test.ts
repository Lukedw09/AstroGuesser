import { describe, expect, it } from "vitest";
import { MARS } from "../src/bodies/mars";
import { MOON } from "../src/bodies/moon";
import { scoreDistance } from "../src/engine/scoring";

describe("0-5000 scoring curve", () => {
  it("awards full marks at or inside 25 km", () => {
    expect(scoreDistance(0, MOON)).toBe(5000);
    expect(scoreDistance(25, MOON)).toBe(5000);
  });

  it("decays smoothly after the full-score radius", () => {
    const near = scoreDistance(26, MOON);
    const mid = scoreDistance(200, MOON);
    const far = scoreDistance(1500, MOON);
    expect(near).toBeLessThan(5000);
    expect(near).toBeGreaterThan(4900);
    expect(mid).toBeLessThan(near);
    expect(far).toBeLessThan(mid);
    expect(far).toBeGreaterThanOrEqual(0);
  });

  it("stays inside 0-5000 and is monotonic", () => {
    let prev = 5000;
    for (let d = 0; d <= 5500; d += 50) {
      const score = scoreDistance(d, MOON);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(5000);
      expect(score).toBeLessThanOrEqual(prev);
      prev = score;
    }
  });
});

describe("mars scoring curve", () => {
  it("scales the full-score radius with Mars mean radius", () => {
    expect(MARS.meanRadiusKm).toBe(3389.5);
    expect(MARS.fullScoreKm).toBe(49);
    expect(scoreDistance(0, MARS)).toBe(5000);
    expect(scoreDistance(49, MARS)).toBe(5000);
    expect(scoreDistance(50, MARS)).toBeLessThan(5000);
  });

  it("uses a longer decay length than the Moon", () => {
    expect(MARS.scoreDecayKm).toBeGreaterThan(MOON.scoreDecayKm);
    expect(scoreDistance(400, MARS)).toBeGreaterThan(scoreDistance(400, MOON));
  });
});
