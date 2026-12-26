import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.ASTRO_URL ?? "http://127.0.0.1:4173/";
const ARTIFACTS = process.env.ARTIFACTS_DIR ?? "/opt/cursor/artifacts";

mkdirSync(ARTIFACTS, { recursive: true });

function fail(message) {
  throw new Error(message);
}

async function canvasStats(page, testId) {
  return page.evaluate((id) => {
    const canvas = document.querySelector(`[data-testid="${id}"]`);
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const { width, height } = canvas;
    const sample = ctx.getImageData(0, 0, width, height).data;
    let sum = 0;
    let lit = 0;
    const step = 16;
    let count = 0;
    for (let i = 0; i < sample.length; i += 4 * step) {
      const v = (sample[i] + sample[i + 1] + sample[i + 2]) / 3;
      sum += v;
      if (v > 18) lit += 1;
      count += 1;
    }
    return { width, height, mean: sum / count, litRatio: lit / count };
  }, testId);
}

async function waitForTiles(page, testId, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const stats = await canvasStats(page, testId);
    // Placeholder tiles sit near luminance 23; real WAC mosaics are brighter and textured.
    if (stats && stats.litRatio > 0.35 && stats.mean > 40) return stats;
    await page.waitForTimeout(250);
  }
  fail(`Canvas ${testId} stayed blank`);
}

async function waitForNasaTiles(tileResponses, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ok = tileResponses.filter((r) => r.status === 200);
    if (ok.length >= 4) return ok;
    await new Promise((r) => setTimeout(r, 200));
  }
  fail(`Expected NASA tiles HTTP 200, got ${tileResponses.filter((r) => r.status === 200).length}`);
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const tileResponses = [];
page.on("response", (response) => {
  const url = response.url();
  if (url.includes("trek.nasa.gov/tiles/Moon/")) {
    tileResponses.push({ url, status: response.status() });
  }
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByTestId("start-screen").waitFor();
if (await page.getByTestId("how-to-play").count()) {
  await page.getByTestId("how-to-play-got-it").click();
}
await page.screenshot({ path: `${ARTIFACTS}/start_screen.png`, fullPage: true });

await page.getByTestId("difficulty-easy").click();
await page.getByTestId("start-classic").click();
await page.getByTestId("play-screen").waitFor();
const okTiles = await waitForNasaTiles(tileResponses);
await waitForTiles(page, "orbital-canvas");
await waitForTiles(page, "guess-canvas");
if (tileResponses.some((r) => r.status >= 400)) {
  fail(`Tile errors: ${JSON.stringify(tileResponses.filter((r) => r.status >= 400).slice(0, 5))}`);
}

const viewport = page.getByTestId("orbital-viewport");
const startZoom = Number(await viewport.getAttribute("data-zoom"));
const minZoom = Number(await viewport.getAttribute("data-min-zoom"));
if (startZoom < minZoom) fail(`Start zoom ${startZoom} < min zoom ${minZoom}`);

const orbital = page.getByTestId("orbital-canvas");
const box = await orbital.boundingBox();
if (!box) fail("Orbital canvas missing box");
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.wheel(0, 800);
await page.waitForTimeout(200);
const zoomAfterOut = Number(await viewport.getAttribute("data-zoom"));
if (zoomAfterOut < startZoom) fail("Zoomed out past the starting crop zoom");
if (zoomAfterOut !== startZoom) fail(`Bounded zoom-out failed: ${zoomAfterOut} vs start ${startZoom}`);

await page.mouse.wheel(0, -800);
await page.waitForTimeout(900);
const zoomAfterIn = Number(await viewport.getAttribute("data-zoom"));
if (zoomAfterIn <= minZoom) fail("Zoom in did not increase zoom");

await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 180, box.y + box.height / 2 + 80, { steps: 8 });
await page.mouse.up();
await waitForTiles(page, "orbital-canvas");

await page.screenshot({ path: `${ARTIFACTS}/active_round.png` });

await page.getByTestId("toggle-minimap").click();
const guessCanvas = page.getByTestId("guess-canvas");
const gbox = await guessCanvas.boundingBox();
if (!gbox) fail("Guess canvas missing");
await page.mouse.click(gbox.x + gbox.width * 0.52, gbox.y + gbox.height * 0.48);
await page.getByTestId("submit-guess").click();
await page.getByTestId("reveal-screen").waitFor();
await waitForTiles(page, "reveal-canvas");
const revealName = await page.getByTestId("reveal-name").innerText();
const revealDistance = await page.getByTestId("reveal-distance").innerText();
const revealScore = await page.getByTestId("reveal-score").innerText();
if (!revealName) fail("Reveal missing landmark name");
if (!/km/.test(revealDistance)) fail(`Reveal distance missing: ${revealDistance}`);
if (!/pts/.test(revealScore)) fail(`Reveal score missing: ${revealScore}`);
await page.screenshot({ path: `${ARTIFACTS}/post_round_reveal.png` });

await page.getByTestId("next-round").click();
await page.getByTestId("play-screen").waitFor();

await page.goto(BASE, { waitUntil: "networkidle" });
if (await page.getByTestId("how-to-play").count()) {
  await page.getByTestId("how-to-play-got-it").click();
}
await page.getByTestId("start-daily").click();
await page.getByTestId("play-screen").waitFor();
await waitForTiles(page, "orbital-canvas");
await waitForTiles(page, "guess-canvas");
const dailyRound = await page.getByTestId("round-counter").innerText();
if (dailyRound !== "1/5") fail(`Daily round counter ${dailyRound}`);
await page.screenshot({ path: `${ARTIFACTS}/daily_challenge_round.png` });

const report = {
  tilesLoaded: okTiles.length,
  sampleTile: okTiles[0],
  startZoom,
  zoomAfterOut,
  zoomAfterIn,
  revealName,
  revealDistance,
  revealScore,
  dailyRound,
};
writeFileSync(`${ARTIFACTS}/browser_verify.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
