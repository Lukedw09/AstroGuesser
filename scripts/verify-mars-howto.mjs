import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.ASTRO_URL ?? "http://127.0.0.1:5173/";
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
    let warm = 0;
    const step = 16;
    let count = 0;
    for (let i = 0; i < sample.length; i += 4 * step) {
      const r = sample[i];
      const g = sample[i + 1];
      const b = sample[i + 2];
      const v = (r + g + b) / 3;
      sum += v;
      if (v > 18) lit += 1;
      if (r > g && r > b && r > 40) warm += 1;
      count += 1;
    }
    return { width, height, mean: sum / count, litRatio: lit / count, warmRatio: warm / count };
  }, testId);
}

async function waitForTiles(page, testId, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const stats = await canvasStats(page, testId);
    if (stats && stats.litRatio > 0.25 && stats.mean > 25) return stats;
    await page.waitForTimeout(250);
  }
  fail(`Canvas ${testId} stayed blank`);
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
const marsTiles = [];
const moonTiles = [];
page.on("response", (response) => {
  const url = response.url();
  if (url.includes("trek.nasa.gov/tiles/Mars/")) marsTiles.push({ url, status: response.status() });
  if (url.includes("trek.nasa.gov/tiles/Moon/")) moonTiles.push({ url, status: response.status() });
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByTestId("how-to-play").waitFor();
const modalText = await page.getByTestId("how-to-play").innerText();
if (!/Don't show this again/.test(modalText)) fail("How to play missing checkbox label");
if (!/Got it/.test(modalText)) fail("How to play missing Got it");
await page.screenshot({ path: `${ARTIFACTS}/how_to_play_modal.png` });

await page.getByTestId("how-to-play-hide").check();
await page.getByTestId("how-to-play-got-it").click();
await page.getByTestId("how-to-play").waitFor({ state: "hidden" });

await page.reload({ waitUntil: "networkidle" });
await page.getByTestId("start-screen").waitFor();
if (await page.getByTestId("how-to-play").count()) fail("How to play reopened after Don't show this again");
await page.getByTestId("open-how-to-play").click();
await page.getByTestId("how-to-play").waitFor();
await page.keyboard.press("Escape");
await page.getByTestId("how-to-play").waitFor({ state: "hidden" });

await page.getByTestId("body-mars").click();
const credit = await page.locator(".credit").innerText();
if (!/Mars Trek/.test(credit)) fail(`Mars credit missing: ${credit}`);
await page.screenshot({ path: `${ARTIFACTS}/home_mars_selected.png`, fullPage: true });

await page.getByTestId("start-classic").click();
await page.getByTestId("play-screen").waitFor();
const start = Date.now();
while (Date.now() - start < 25000) {
  if (marsTiles.filter((tile) => tile.status === 200).length >= 4) break;
  await page.waitForTimeout(200);
}
const okMars = marsTiles.filter((tile) => tile.status === 200);
if (okMars.length < 4) fail(`Expected Mars tiles HTTP 200, got ${okMars.length}`);
if (marsTiles.some((tile) => tile.status >= 400)) {
  fail(`Mars tile errors: ${JSON.stringify(marsTiles.filter((tile) => tile.status >= 400).slice(0, 5))}`);
}
const orbital = await waitForTiles(page, "orbital-canvas");
const guess = await waitForTiles(page, "guess-canvas");
if (orbital.warmRatio < 0.15) fail(`Mars crop does not look Martian: ${JSON.stringify(orbital)}`);
await page.screenshot({ path: `${ARTIFACTS}/mars_round.png` });

const bodyLabel = await page.locator(".hud-metrics").innerText();
if (!/Mars/.test(bodyLabel)) fail(`HUD missing Mars: ${bodyLabel}`);

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByTestId("body-moon").click();
await page.getByTestId("start-classic").click();
await page.getByTestId("play-screen").waitFor();
const moonStart = Date.now();
while (Date.now() - moonStart < 25000) {
  if (moonTiles.filter((tile) => tile.status === 200).length >= 4) break;
  await page.waitForTimeout(200);
}
if (moonTiles.filter((tile) => tile.status === 200).length < 4) fail("Moon tiles failed after Mars");

const report = {
  marsTilesOk: okMars.length,
  sampleMarsTile: okMars[0],
  orbital,
  guess,
  moonStillLoads: moonTiles.filter((tile) => tile.status === 200).length,
};
writeFileSync(`${ARTIFACTS}/mars_tile_verify.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
