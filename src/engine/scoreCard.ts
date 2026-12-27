import { formatKm, formatScore } from "./geo";
import { formatShareScoreLine, scorePip, SHARE_SITE_URL } from "./share";

export const SCORE_CARD_WIDTH = 1080;
export const SCORE_CARD_HEIGHT = 1350;

export type ScoreCardRound = {
  name: string;
  distanceKm: number;
  score: number;
};

export type ScoreCardInput = {
  bodyName: string;
  mode: "daily" | "classic";
  dateStamp?: string;
  difficulty?: string;
  total: number;
  maxTotal: number;
  rank?: number | null;
  rounds: ScoreCardRound[];
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

export function renderScoreCardCanvas(input: ScoreCardInput): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SCORE_CARD_WIDTH;
  canvas.height = SCORE_CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");

  ctx.fillStyle = "#05070b";
  ctx.fillRect(0, 0, SCORE_CARD_WIDTH, SCORE_CARD_HEIGHT);

  const glow = ctx.createRadialGradient(540, 1280, 40, 540, 980, 720);
  glow.addColorStop(0, "rgba(120, 168, 188, 0.18)");
  glow.addColorStop(1, "rgba(5, 7, 11, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SCORE_CARD_WIDTH, SCORE_CARD_HEIGHT);

  const topGlow = ctx.createRadialGradient(540, 0, 20, 540, 80, 520);
  topGlow.addColorStop(0, "rgba(48, 40, 136, 0.38)");
  topGlow.addColorStop(1, "rgba(5, 7, 11, 0)");
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, SCORE_CARD_WIDTH, 420);

  ctx.strokeStyle = "rgba(198, 220, 232, 0.28)";
  ctx.lineWidth = 2;
  roundRect(ctx, 48, 48, 984, 1254, 36);
  ctx.stroke();

  ctx.fillStyle = "#787878";
  ctx.font = "700 28px 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
  ctx.fillText("ASTROGUESSER", 96, 140);

  const modeLine =
    input.mode === "daily"
      ? `${input.bodyName} · Daily`
      : `${input.bodyName} · Classic${input.difficulty ? ` · ${input.difficulty}` : ""}`;
  ctx.fillStyle = "#fcfcfc";
  ctx.font = "650 64px 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
  ctx.fillText(modeLine, 96, 220);

  ctx.fillStyle = "#9a9a9a";
  ctx.font = "500 32px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
  ctx.fillText(input.mode === "daily" ? `UTC ${input.dateStamp ?? ""}`.trim() : "5 rounds", 96, 272);

  ctx.fillStyle = "#f8f090";
  ctx.font = "700 92px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
  ctx.fillText(formatScore(input.total), 96, 390);

  ctx.fillStyle = "#9a9a9a";
  ctx.font = "500 36px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
  ctx.fillText(`/ ${formatScore(input.maxTotal)}`, 96, 444);

  ctx.font = "700 36px 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
  if (input.mode === "daily" && input.rank != null && input.rank > 0) {
    ctx.fillStyle = "#78c8f8";
    ctx.fillText(formatShareScoreLine(input.total, input.maxTotal, input.rank), 96, 508);
  } else {
    ctx.fillStyle = "#9a9a9a";
    ctx.fillText(formatShareScoreLine(input.total, input.maxTotal), 96, 508);
  }

  ctx.strokeStyle = "rgba(198, 220, 232, 0.22)";
  ctx.beginPath();
  ctx.moveTo(96, 552);
  ctx.lineTo(984, 552);
  ctx.stroke();

  input.rounds.forEach((round, index) => {
    const top = 584 + index * 112;
    ctx.fillStyle = "rgba(12, 22, 42, 0.82)";
    roundRect(ctx, 96, top, 888, 96, 18);
    ctx.fill();

    const baseline = top + 60;
    ctx.font = "36px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
    ctx.fillText(scorePip(round.score), 120, baseline);

    ctx.fillStyle = "#fcfcfc";
    ctx.font = "600 32px 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
    ctx.fillText(fitText(ctx, `${index + 1}. ${round.name}`, 500), 176, baseline);

    ctx.fillStyle = "#9a9a9a";
    ctx.font = "500 28px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
    const km = formatKm(round.distanceKm);
    const kmWidth = ctx.measureText(km).width;
    ctx.fillText(km, 820 - kmWidth, baseline);

    ctx.fillStyle = "#f8f090";
    ctx.font = "700 30px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
    const pts = formatScore(round.score);
    const ptsWidth = ctx.measureText(pts).width;
    ctx.fillText(pts, 956 - ptsWidth, baseline);
  });

  ctx.fillStyle = "#78c8f8";
  ctx.font = "500 28px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
  ctx.fillText(SHARE_SITE_URL.replace("https://", ""), 96, 1248);

  return canvas;
}

export async function renderScoreCardBlob(input: ScoreCardInput): Promise<Blob> {
  const canvas = renderScoreCardCanvas(input);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not export the score card.");
  return blob;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
