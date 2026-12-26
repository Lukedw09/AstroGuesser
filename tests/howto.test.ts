import { describe, expect, it, beforeEach } from "vitest";
import { setHideHowToPlay, shouldShowHowToPlay } from "../src/engine/howto";

describe("how to play preference", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });
  });

  it("shows the modal until Don't show this again is saved", () => {
    expect(shouldShowHowToPlay()).toBe(true);
    setHideHowToPlay(true);
    expect(shouldShowHowToPlay()).toBe(false);
    setHideHowToPlay(false);
    expect(shouldShowHowToPlay()).toBe(true);
  });
});
