import { describe, expect, it } from "vitest";
import { MARS } from "../src/bodies/mars";
import { MOON } from "../src/bodies/moon";
import { landmarksForDifficulty } from "../src/engine/rounds";
import { tileIndexForLonLat } from "../src/engine/tiles";

describe("dataset coordinate validity", () => {
  it("keeps every landmark on the selenographic globe", () => {
    const ids = new Set<string>();
    for (const landmark of MOON.landmarks) {
      expect(landmark.bodyId).toBe("moon");
      expect(landmark.lat).toBeGreaterThanOrEqual(-90);
      expect(landmark.lat).toBeLessThanOrEqual(90);
      expect(landmark.lon).toBeGreaterThanOrEqual(-180);
      expect(landmark.lon).toBeLessThanOrEqual(180);
      expect(landmark.fact.length).toBeGreaterThan(20);
      expect(ids.has(landmark.id)).toBe(false);
      ids.add(landmark.id);
    }
  });

  it("sizes the difficulty catalogs as specified", () => {
    const easy = landmarksForDifficulty(MOON, "easy");
    const medium = landmarksForDifficulty(MOON, "medium");
    const hard = landmarksForDifficulty(MOON, "hard");
    expect(easy.length).toBeGreaterThanOrEqual(25);
    expect(easy.length).toBeLessThanOrEqual(30);
    expect(medium.length).toBeGreaterThanOrEqual(45);
    expect(medium.length).toBeLessThanOrEqual(55);
    expect(hard.length).toBeGreaterThan(medium.length);
    expect(hard.some((l) => l.side === "far")).toBe(true);
    expect(medium.every((l) => l.side !== "far")).toBe(true);
    expect(easy.some((l) => l.id === "tycho")).toBe(true);
    expect(easy.some((l) => l.id === "apollo-11")).toBe(true);
  });

  it("maps Tycho and Copernicus onto the expected Trek tile indices", () => {
    const tycho = tileIndexForLonLat(-11.36, -43.31, MOON.tileLayer, 6);
    expect(tycho.col).toBe(59);
    expect(tycho.row).toBe(47);
    const copernicus = tileIndexForLonLat(-20.08, 9.62, MOON.tileLayer, 3);
    expect(copernicus.col).toBe(7);
    expect(copernicus.row).toBe(3);
  });
});

describe("mars dataset", () => {
  it("keeps every landmark on the Martian globe", () => {
    const ids = new Set<string>();
    for (const landmark of MARS.landmarks) {
      expect(landmark.bodyId).toBe("mars");
      expect(landmark.lat).toBeGreaterThanOrEqual(-90);
      expect(landmark.lat).toBeLessThanOrEqual(90);
      expect(landmark.lon).toBeGreaterThanOrEqual(-180);
      expect(landmark.lon).toBeLessThanOrEqual(180);
      expect(landmark.fact.length).toBeGreaterThan(20);
      expect(ids.has(landmark.id)).toBe(false);
      ids.add(landmark.id);
    }
  });

  it("includes the famous easy landmarks and grows with difficulty", () => {
    const easy = landmarksForDifficulty(MARS, "easy");
    const medium = landmarksForDifficulty(MARS, "medium");
    const hard = landmarksForDifficulty(MARS, "hard");
    expect(easy.length).toBeGreaterThanOrEqual(20);
    expect(medium.length).toBeGreaterThan(easy.length);
    expect(hard.length).toBeGreaterThan(medium.length);
    for (const id of [
      "olympus-mons",
      "valles-marineris",
      "jezero",
      "gale",
      "hellas",
      "syrtis-major",
      "arsia-mons",
      "pavonis-mons",
      "ascraeus-mons",
      "argyre",
      "elysium-mons",
    ]) {
      expect(easy.some((landmark) => landmark.id === id)).toBe(true);
    }
  });

  it("maps Olympus Mons onto the Mars Trek tile grid", () => {
    const olympus = tileIndexForLonLat(-133.8, 18.65, MARS.tileLayer, 3);
    expect(olympus.cols).toBe(16);
    expect(olympus.rows).toBe(8);
    expect(olympus.col).toBeGreaterThanOrEqual(0);
    expect(olympus.row).toBeGreaterThanOrEqual(0);
  });
});
