import { isUtcDateStamp, utcDateStamp } from "../../shared/daily";
import { isClientToken, validateDisplayName } from "../../shared/names";
import { verifyDailyGuesses } from "../../shared/verify";

type LeaderboardRow = {
  display_name: string;
  score: number;
  submitted_at: string;
};

export async function getLeaderboard(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? utcDateStamp();
  if (!isUtcDateStamp(date)) {
    return Response.json({ error: "Date must be YYYY-MM-DD UTC." }, { status: 400 });
  }

  const { results } = await env.DB.prepare(
    `SELECT display_name, score, submitted_at
     FROM daily_scores
     WHERE date_stamp = ?
     ORDER BY score DESC, submitted_at ASC
     LIMIT 50`,
  )
    .bind(date)
    .all<LeaderboardRow>();

  return Response.json({
    date,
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

  const name = validateDisplayName(data.displayName);
  if (!name.ok) return Response.json({ error: name.error }, { status: 400 });
  if (!isClientToken(data.clientToken)) {
    return Response.json({ error: "Missing or invalid client token." }, { status: 400 });
  }

  const verified = verifyDailyGuesses(dateStamp, data.guesses);
  if (!verified.ok) return Response.json({ error: verified.error }, { status: 400 });

  const existing = await env.DB.prepare(
    `SELECT display_name, score, submitted_at
     FROM daily_scores
     WHERE date_stamp = ? AND client_token = ?`,
  )
    .bind(dateStamp, data.clientToken)
    .first<LeaderboardRow>();

  if (existing) {
    return Response.json(
      {
        error: "This device already has an official score for today.",
        alreadySubmitted: true,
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
        (date_stamp, client_token, display_name, score, guesses_json, rounds_json, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        dateStamp,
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

  const rankRow = await env.DB.prepare(
    `SELECT COUNT(*) AS better
     FROM daily_scores
     WHERE date_stamp = ? AND (score > ? OR (score = ? AND submitted_at < ?))`,
  )
    .bind(dateStamp, verified.result.total, verified.result.total, submittedAt)
    .first<{ better: number }>();

  return Response.json({
    ok: true,
    date: dateStamp,
    displayName: name.name,
    score: verified.result.total,
    rank: (rankRow?.better ?? 0) + 1,
    submittedAt,
    rounds: verified.result.rounds,
  });
}
