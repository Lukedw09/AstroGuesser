import { describe, expect, it } from "vitest";
import { greatCircleSegments, haversineKm } from "../src/engine/geo";

const R = 1737.4;

describe("lunar haversine", () => {
  it("returns 0 for identical points", () => {
    expect(haversineKm({ lon: 23.47, lat: 0.67 }, { lon: 23.47, lat: 0.67 }, R)).toBe(0);
  });

  it("matches one degree of longitude at the equator", () => {
    const km = haversineKm({ lon: 0, lat: 0 }, { lon: 1, lat: 0 }, R);
    expect(km).toBeCloseTo((Math.PI / 180) * R, 6);
  });

  it("returns half the circumference for antipodes", () => {
    const km = haversineKm({ lon: 0, lat: 0 }, { lon: 180, lat: 0 }, R);
    expect(km).toBeCloseTo(Math.PI * R, 5);
  });

  it("scales one equatorial degree with Mars radius", () => {
    const marsR = 3389.5;
    const km = haversineKm({ lon: 0, lat: 0 }, { lon: 1, lat: 0 }, marsR);
    expect(km).toBeCloseTo((Math.PI / 180) * marsR, 6);
  });

  it("is symmetric and handles antimeridian wrap", () => {
    const a = { lon: 179, lat: 10 };
    const b = { lon: -179, lat: 10 };
    const ab = haversineKm(a, b, R);
    const ba = haversineKm(b, a, R);
    expect(ab).toBeCloseTo(ba, 8);
    expect(ab).toBeLessThan(70);
  });
});

describe("great-circle segments", () => {
  it("splits a path that crosses the antimeridian", () => {
    const segments = greatCircleSegments({ lon: 170, lat: 0 }, { lon: -170, lat: 0 }, 32);
    expect(segments.length).toBeGreaterThan(1);
    for (const segment of segments) {
      for (let i = 1; i < segment.length; i++) {
        expect(Math.abs(segment[i].lon - segment[i - 1].lon)).toBeLessThanOrEqual(180);
      }
    }
  });
});
