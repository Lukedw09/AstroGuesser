import { describe, expect, it } from "vitest";
import {
  generateRoomCode,
  isClientToken,
  isRoomCode,
  sanitizeDisplayName,
  sanitizeRoomCode,
  validateDisplayName,
} from "../shared/names";

describe("display name sanitization", () => {
  it("trims, collapses whitespace, and strips junk", () => {
    expect(sanitizeDisplayName("  Luna   Pilot!! ")).toBe("Luna Pilot");
    expect(sanitizeDisplayName("A")).toBe("A");
  });

  it("accepts 2-20 character names", () => {
    expect(validateDisplayName("Al").ok).toBe(true);
    expect(validateDisplayName("A").ok).toBe(false);
    const long = validateDisplayName("x".repeat(21));
    expect(long.ok).toBe(true);
    if (long.ok) expect(long.name).toHaveLength(20);
  });
});

describe("room codes and tokens", () => {
  it("normalizes room codes to uppercase alphanumerics", () => {
    expect(sanitizeRoomCode(" ab-12 ")).toBe("AB12");
    expect(isRoomCode("AB12")).toBe(true);
    expect(isRoomCode("ab")).toBe(false);
  });

  it("generates a 5-character unambiguous code", () => {
    const code = generateRoomCode(new Uint8Array([1, 2, 3, 4, 5]));
    expect(code).toHaveLength(5);
    expect(isRoomCode(code)).toBe(true);
  });

  it("accepts uuid-like client tokens", () => {
    expect(isClientToken("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isClientToken("short")).toBe(false);
  });
});
