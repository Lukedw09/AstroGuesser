import { describe, expect, it } from "vitest";
import { isPanelInView } from "../src/engine/leaderboardReveal";

describe("leaderboard reveal", () => {
  it("treats a fully visible sticky panel as already in view", () => {
    expect(isPanelInView({ top: 80, bottom: 420 }, 900)).toBe(true);
  });

  it("asks to scroll when the stacked mobile panel sits below the fold", () => {
    expect(isPanelInView({ top: 980, bottom: 1320 }, 844)).toBe(false);
  });

  it("asks to scroll when the panel is only partly on screen", () => {
    expect(isPanelInView({ top: 700, bottom: 1040 }, 844)).toBe(false);
  });
});
