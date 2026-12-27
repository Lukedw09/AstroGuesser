import { isUtcDateStamp, utcDateStamp } from "../../shared/daily";
import { isBodyId } from "../../shared/catalogs";
import { isClientToken, validateDisplayName } from "../../shared/names";
import type { BodyId } from "../../shared/types";
import { parseBodyId, verifyDailyGuesses } from "../../shared/verify";

type LeaderboardRow = {
  display_name: string;
  score: number;
  submitted_at: string;
};

function requestBodyId(value: unknown): BodyId {
  return parseBodyId(value);
}

export async function getLeaderboard(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? utcDateStamp();
  if (!isUtcDateStamp(date)) {
    return Response.json({ error: "Date must be YYYY-MM-DD UTC." }, { status: 400 });
  }
  const bodyParam = url.searchParams.get("body");
  if (bodyParam && !isBodyId(bodyParam)) {
    return Response.json({ error: "Body must be moon or mars." }, { status: 400 });
  }
  const bodyId = requestBodyId(bodyParam);

  const { results } = await env.DB.prepare(
    `SELECT display_name, score, submitted_at
     FROM daily_scores
     WHERE date_stamp = ? AND body_id = ?
     ORDER BY score DESC, submitted_at ASC
     LIMIT 50`,
  )
    .bind(date, bodyId)
    .all<LeaderboardRow>();

  return Response.json({
    date,
    bodyId,
    entries: (results ?? []).map((row, index) => ({
      rank: index + 1,
      displayName: row.display_name,
      score: row.score,
      submittedAt: row.submitted_at,
    })),
  });
}

export async function submitDaily(request: Request, env: Env): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const data = body as Record<string, unknown>;
  const dateStamp = typeof data.dateStamp === "string" ? data.dateStamp : utcDateStamp();
  if (!isUtcDateStamp(dateStamp)) {
    return Response.json({ error: "Date must be YYYY-MM-DD UTC." }, { status: 400 });
  }
  if (dateStamp !== utcDateStamp()) {
    return Response.json({ error: "Daily scores can only be submitted for the current UTC date." }, { status: 400 });
  }
  if (data.bodyId !== undefined && !isBodyId(data.bodyId)) {
    return Response.json({ error: "Body must be moon or mars." }, { status: 400 });
  }
  const bodyId = requestBodyId(data.bodyId);

  const name = validateDisplayName(data.displayName);
  if (!name.ok) return Response.json({ error: name.error }, { status: 400 });
  if (!isClientToken(data.clientToken)) {
    return Response.json({ error: "Missing or invalid client token." }, { status: 400 });
  }

  const verified = verifyDailyGuesses(dateStamp, data.guesses, bodyId);
  if (!verified.ok) return Response.json({ error: verified.error }, { status: 400 });

  const existing = await env.DB.prepare(
    `SELECT display_name, score, submitted_at
     FROM daily_scores
     WHERE date_stamp = ? AND body_id = ? AND client_token = ?`,
  )
    .bind(dateStamp, bodyId, data.clientToken)
    .first<LeaderboardRow>();

  if (existing) {
    const rank = await dailyRank(env, dateStamp, bodyId, existing.score, existing.submitted_at);
    return Response.json(
      {
        error: "This device already has an official score for today.",
        alreadySubmitted: true,
        rank,
        entry: {
          displayName: existing.display_name,
          score: existing.score,
          submittedAt: existing.submitted_at,
        },
        verified: verified.result,
      },
      { status: 409 },
    );
  }

  const submittedAt = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO daily_scores
        (date_stamp, body_id, client_token, display_name, score, guesses_json, rounds_json, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        dateStamp,
        bodyId,
        data.clientToken,
        name.name,
        verified.result.total,
        JSON.stringify(data.guesses),
        JSON.stringify(verified.result.rounds),
        submittedAt,
      )
      .run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.toLowerCase().includes("unique")) {
      return Response.json(
        { error: "This device already has an official score for today.", alreadySubmitted: true },
        { status: 409 },
      );
    }
    throw error;
  }

  const rank = await dailyRank(env, dateStamp, bodyId, verified.result.total, submittedAt);

  return Response.json({
    ok: true,
    date: dateStamp,
    bodyId,
    displayName: name.name,
    score: verified.result.total,
    rank,
    submittedAt,
    rounds: verified.result.rounds,
  });
}

async function dailyRank(
  env: Env,
  dateStamp: string,
  bodyId: BodyId,
  score: number,
  submittedAt: string,
): Promise<number> {
  const rankRow = await env.DB.prepare(
    `SELECT COUNT(*) AS better
     FROM daily_scores
     WHERE date_stamp = ? AND body_id = ? AND (score > ? OR (score = ? AND submitted_at < ?))`,
  )
    .bind(dateStamp, bodyId, score, score, submittedAt)
    .first<{ better: number }>();
  return (rankRow?.better ?? 0) + 1;
}
