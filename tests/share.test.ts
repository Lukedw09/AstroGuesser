import { describe, expect, it } from "vitest";
import {
  buildShareText,
  buildTweetIntentUrl,
  formatShareScoreLine,
  scoreCardFileName,
} from "../src/engine/share";

const dailyRounds = [
  { score: 295, distanceKm: 1299 },
  { score: 4974, distanceKm: 27.3 },
  { score: 1039, distanceKm: 732 },
  { score: 98, distanceKm: 1793 },
  { score: 3697, distanceKm: 161 },
];

describe("share text", () => {
  it("prominently includes Daily score, rank, body, and UTC date", () => {
    const text = buildShareText({
      bodyName: "Moon",
      mode: "daily",
      dateStamp: "2026-12-27",
      rounds: dailyRounds,
      total: 10103,
      maxTotal: 25000,
      rank: 1,
    });

    expect(text).toContain("Moon · 2026-12-27");
    expect(text).toContain("Rank #1 · 10,103 / 25,000");
    expect(text).toContain("🌑🌖🌘🌑🌗");
    expect(text).toContain("1,299 · 27.3 · 732 · 1,793 · 161 km");
    expect(text).toContain("https://astroguesser.lukedw09.com");
    expect(text.split("\n")[2]).toBe("Rank #1 · 10,103 / 25,000");
  });

  it("omits rank for Daily shares until a rank is known", () => {
    const text = buildShareText({
      bodyName: "Mars",
      mode: "daily",
      dateStamp: "2026-12-27",
      rounds: dailyRounds,
      total: 10103,
      maxTotal: 25000,
    });

    expect(text).toContain("Mars · 2026-12-27");
    expect(text).toContain("10,103 / 25,000");
    expect(text).not.toMatch(/Rank #/);
  });

  it("keeps Classic shares compact and rank-free", () => {
    const text = buildShareText({
      bodyName: "Moon",
      mode: "classic",
      difficulty: "easy",
      rounds: dailyRounds,
      total: 10103,
      maxTotal: 25000,
      rank: 1,
    });

    expect(text).toContain("Moon Classic");
    expect(text).toContain("EASY");
    expect(text).toContain("10,103 / 25,000");
    expect(text).not.toMatch(/Rank #/);
  });

  it("encodes the X intent URL", () => {
    const text = "Rank #1 · 10,103 / 25,000\nMoon · 2026-12-27";
    const url = buildTweetIntentUrl(text);
    expect(url.startsWith("https://x.com/intent/tweet?text=")).toBe(true);
    expect(url).toContain(encodeURIComponent(text));
    expect(decodeURIComponent(url.split("text=")[1] ?? "")).toBe(text);
  });

  it("formats score lines and PNG filenames", () => {
    expect(formatShareScoreLine(10103, 25000, 1)).toBe("Rank #1 · 10,103 / 25,000");
    expect(formatShareScoreLine(10103, 25000)).toBe("10,103 / 25,000");
    expect(scoreCardFileName({ bodyName: "Moon", mode: "daily", dateStamp: "2026-12-27" })).toBe(
      "astroguesser-moon-daily-2026-12-27.png",
    );
  });
});
