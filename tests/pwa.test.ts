import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cacheStrategyForRequest, isApiPath, isWebSocketRequest } from "../src/pwa/cachePolicy";

const ROOT = resolve(__dirname, "..");

function pngSize(path: string): { width: number; height: number; colorType: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    colorType: buf.readUInt8(25),
  };
}

describe("PWA manifest and icons", () => {
  it("declares an installable standalone AstroGuesser manifest", () => {
    const manifest = JSON.parse(readFileSync(resolve(ROOT, "public/manifest.webmanifest"), "utf8")) as {
      name: string;
      short_name: string;
      start_url: string;
      scope: string;
      display: string;
      background_color: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;
    };
    expect(manifest.name).toBe("AstroGuesser");
    expect(manifest.short_name).toBe("AstroGuesser");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color).toBe("#080c14");
    expect(manifest.theme_color).toBe("#080c14");
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: "/icon-192.png", sizes: "192x192", purpose: "any" }),
        expect.objectContaining({ src: "/icon-512.png", sizes: "512x512", purpose: "any" }),
        expect.objectContaining({ src: "/icon-512-maskable.png", sizes: "512x512", purpose: "maskable" }),
      ]),
    );
  });

  it("ships opaque PNG icons at the required sizes", () => {
    expect(pngSize(resolve(ROOT, "public/favicon-32x32.png"))).toEqual({ width: 32, height: 32, colorType: 2 });
    expect(pngSize(resolve(ROOT, "public/apple-touch-icon.png"))).toEqual({ width: 180, height: 180, colorType: 2 });
    expect(pngSize(resolve(ROOT, "public/icon-192.png"))).toEqual({ width: 192, height: 192, colorType: 2 });
    expect(pngSize(resolve(ROOT, "public/icon-512.png"))).toEqual({ width: 512, height: 512, colorType: 2 });
    expect(pngSize(resolve(ROOT, "public/icon-512-maskable.png"))).toEqual({
      width: 512,
      height: 512,
      colorType: 2,
    });
  });

  it("points index.html at the manifest, theme color, and home-screen icons", () => {
    const html = readFileSync(resolve(ROOT, "index.html"), "utf8");
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('name="theme-color" content="#080c14"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="apple-mobile-web-app-status-bar-style" content="black-translucent"');
    expect(html).toContain('name="apple-mobile-web-app-title" content="AstroGuesser"');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
    expect(html).toContain('href="/favicon-32x32.png"');
    expect(html).toContain('href="/favicon.svg"');
    const favicon = readFileSync(resolve(ROOT, "public/favicon.svg"), "utf8");
    expect(favicon).toContain("#7aeffc");
    expect(favicon).not.toContain("#f8f090");
  });
});

describe("service worker cache policy", () => {
  const origin = "https://astroguesser.lukedw09.com";

  it("never caches API or WebSocket traffic", () => {
    expect(isApiPath("/api/health")).toBe(true);
    expect(isApiPath("/api/daily/leaderboard")).toBe(true);
    expect(isWebSocketRequest({ protocol: "wss:", upgrade: null })).toBe(true);
    expect(
      cacheStrategyForRequest({
        method: "GET",
        url: `${origin}/api/rooms/ABCD/ws`,
        origin,
        upgrade: "websocket",
      }),
    ).toBe("bypass");
    expect(
      cacheStrategyForRequest({
        method: "GET",
        url: `${origin}/api/daily/leaderboard?date=2026-12-26`,
        origin,
      }),
    ).toBe("bypass");
    expect(
      cacheStrategyForRequest({
        method: "POST",
        url: `${origin}/api/daily/submit`,
        origin,
      }),
    ).toBe("bypass");
  });

  it("uses network-first HTML and cache-first hashed assets", () => {
    expect(
      cacheStrategyForRequest({
        method: "GET",
        url: `${origin}/`,
        origin,
        mode: "navigate",
      }),
    ).toBe("network-first");
    expect(
      cacheStrategyForRequest({
        method: "GET",
        url: `${origin}/assets/index-abc123.js`,
        origin,
      }),
    ).toBe("cache-first");
    expect(
      cacheStrategyForRequest({
        method: "GET",
        url: `${origin}/icon-192.png`,
        origin,
      }),
    ).toBe("stale-while-revalidate");
  });

  it("keeps the service worker source aligned with the cache policy", () => {
    const sw = readFileSync(resolve(ROOT, "public/sw.js"), "utf8");
    expect(sw).toContain('pathname.startsWith("/api/")');
    expect(sw).toContain('upgrade === "websocket"');
    expect(sw).toContain('url.pathname.startsWith("/assets/")');
    expect(sw).toContain("networkFirst");
    expect(sw).toContain("cacheFirst");
    expect(sw).toContain("staleWhileRevalidate");
    expect(sw).toContain("caches.delete");
    expect(sw).toContain("skipWaiting");
  });
});
