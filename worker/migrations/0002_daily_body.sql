-- Keep existing Moon daily scores, and allow one official score per body per UTC day.
CREATE TABLE daily_scores_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date_stamp TEXT NOT NULL,
  body_id TEXT NOT NULL DEFAULT 'moon',
  client_token TEXT NOT NULL,
  display_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  guesses_json TEXT NOT NULL,
  rounds_json TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  UNIQUE (date_stamp, body_id, client_token)
);

INSERT INTO daily_scores_v2 (
  id, date_stamp, body_id, client_token, display_name, score, guesses_json, rounds_json, submitted_at
)
SELECT
  id, date_stamp, 'moon', client_token, display_name, score, guesses_json, rounds_json, submitted_at
FROM daily_scores;

DROP TABLE daily_scores;
ALTER TABLE daily_scores_v2 RENAME TO daily_scores;

CREATE INDEX IF NOT EXISTS idx_daily_scores_board
  ON daily_scores (date_stamp, body_id, score DESC, submitted_at ASC);
