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
    if (stats && stats.litRatio > 0.2 && stats.mean > 20) return stats;
    await page.waitForTimeout(250);
  }
  fail(`Canvas ${testId} stayed blank`);
}

async function placeGuess(page) {
  const toggle = page.getByTestId("toggle-minimap");
  if (await toggle.count()) {
    const expanded = await page.locator(".minimap.expanded").count();
    if (!expanded) await toggle.click();
  }
  const guessCanvas = page.getByTestId("guess-canvas");
  await guessCanvas.waitFor();
  const gbox = await guessCanvas.boundingBox();
  if (!gbox) fail("Guess canvas missing");
  await page.mouse.click(gbox.x + gbox.width * 0.52, gbox.y + gbox.height * 0.48);
}

async function finishDaily(page) {
  for (let round = 1; round <= 5; round++) {
    await page.getByTestId("play-screen").waitFor();
    await waitForTiles(page, "guess-canvas");
    await placeGuess(page);
    await page.getByTestId("submit-guess").click();
    await page.getByTestId("reveal-screen").waitFor();
    await page.getByTestId("next-round").click();
  }
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const home = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await home.goto(BASE, { waitUntil: "networkidle" });
await home.getByTestId("start-screen").waitFor();
if (await home.getByTestId("how-to-play").count()) {
  await home.getByTestId("how-to-play-got-it").click();
}
await home.getByTestId("display-name").fill("LunaHost");
await home.getByTestId("save-name").click();
await home.waitForTimeout(400);
await home.screenshot({ path: `${ARTIFACTS}/home_background.png`, fullPage: true });

await home.getByTestId("start-daily").click();
await finishDaily(home);
await home.getByTestId("leaderboard").waitFor({ timeout: 15000 });
await home.getByTestId("leaderboard-list").waitFor({ timeout: 15000 });
await home.screenshot({ path: `${ARTIFACTS}/daily_leaderboard.png`, fullPage: true });
const boardText = await home.getByTestId("leaderboard").innerText();
if (!/LunaHost/.test(boardText)) fail(`Leaderboard missing LunaHost: ${boardText}`);

const hostContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const guestContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const host = await hostContext.newPage();
const guest = await guestContext.newPage();
await host.goto(BASE, { waitUntil: "networkidle" });
if (await host.getByTestId("how-to-play").count()) {
  await host.getByTestId("how-to-play-got-it").click();
}
await host.getByTestId("display-name").fill("LunaHost");
await host.getByTestId("save-name").click();
await host.getByTestId("mp-difficulty-easy").click();
await host.getByTestId("mp-timer-30").click();
await host.getByTestId("create-room").click();
await host.getByTestId("mp-lobby").waitFor({ timeout: 15000 });
const code = (await host.getByTestId("mp-code").innerText()).trim();
if (!/^[A-Z0-9]{4,6}$/.test(code)) fail(`Bad room code ${code}`);

await guest.goto(`${BASE}?room=${code}`, { waitUntil: "networkidle" });
if (await guest.getByTestId("how-to-play").count()) {
  await guest.getByTestId("how-to-play-got-it").click();
}
await guest.getByTestId("display-name").fill("OrbitGuest");
await guest.getByTestId("save-name").click();
await guest.getByTestId("mp-lobby").waitFor({ timeout: 15000 });
await host.getByTestId("mp-player-list").waitFor();
const hostList = await host.getByTestId("mp-player-list").innerText();
if (!/OrbitGuest/.test(hostList) || !/LunaHost/.test(hostList)) {
  fail(`Lobby missing players: ${hostList}`);
}

await host.getByTestId("mp-start").click();
await host.getByTestId("mp-play").waitFor();
await guest.getByTestId("mp-play").waitFor();
await waitForTiles(host, "guess-canvas");
await waitForTiles(guest, "guess-canvas");

async function lockGuess(page, xRatio, yRatio) {
  const guessCanvas = page.getByTestId("guess-canvas");
  const gbox = await guessCanvas.boundingBox();
  if (!gbox) fail("MP guess canvas missing");
  await page.mouse.click(gbox.x + gbox.width * xRatio, gbox.y + gbox.height * yRatio);
  await page.getByTestId("mp-lock").click();
}

await lockGuess(host, 0.42, 0.46);
await lockGuess(guest, 0.61, 0.55);
await host.getByTestId("mp-reveal").waitFor({ timeout: 15000 });
await guest.getByTestId("mp-reveal").waitFor({ timeout: 15000 });
await waitForTiles(host, "reveal-canvas");
const revealCard = await host.getByTestId("mp-reveal-card").innerText();
if (!/LunaHost/.test(revealCard) || !/OrbitGuest/.test(revealCard)) {
  fail(`Reveal missing both players: ${revealCard}`);
}
await host.screenshot({ path: `${ARTIFACTS}/multiplayer_reveal.png` });

const report = {
  roomCode: code,
  leaderboardHasHost: /LunaHost/.test(boardText),
  revealHasBoth: /LunaHost/.test(revealCard) && /OrbitGuest/.test(revealCard),
};
writeFileSync(`${ARTIFACTS}/browser_verify_v2.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
