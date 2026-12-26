import { describe, expect, it } from "vitest";
import { MARS } from "../src/bodies/mars";
import { MOON } from "../src/bodies/moon";
import { dailyLandmarks, dailySeed, utcDateStamp } from "../src/engine/daily";

describe("deterministic daily seeding", () => {
  it("uses a UTC calendar date stamp", () => {
    expect(utcDateStamp(new Date("2026-12-25T23:15:00.000Z"))).toBe("2026-12-25");
    expect(utcDateStamp(new Date("2026-12-26T00:00:00.000Z"))).toBe("2026-12-26");
  });

  it("returns the same five landmarks for the same UTC date", () => {
    const a = dailyLandmarks(MOON, "2026-12-25").map((l) => l.id);
    const b = dailyLandmarks(MOON, "2026-12-25").map((l) => l.id);
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(new Set(a).size).toBe(5);
  });

  it("changes with the date and seed", () => {
    expect(dailySeed("moon", "2026-12-25")).not.toBe(dailySeed("moon", "2026-12-26"));
    const a = dailyLandmarks(MOON, "2026-12-25").map((l) => l.id).join(",");
    const b = dailyLandmarks(MOON, "2026-12-26").map((l) => l.id).join(",");
    expect(a).not.toBe(b);
  });

  it("seeds Moon and Mars dailies independently", () => {
    expect(dailySeed("moon", "2026-12-25")).not.toBe(dailySeed("mars", "2026-12-25"));
    const moon = dailyLandmarks(MOON, "2026-12-25").map((l) => l.id);
    const mars = dailyLandmarks(MARS, "2026-12-25").map((l) => l.id);
    expect(mars).toHaveLength(5);
    expect(moon).not.toEqual(mars);
    expect(mars.every((id) => MARS.landmarks.some((landmark) => landmark.id === id))).toBe(true);
  });
});
