CREATE TABLE IF NOT EXISTS daily_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date_stamp TEXT NOT NULL,
  client_token TEXT NOT NULL,
  display_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  guesses_json TEXT NOT NULL,
  rounds_json TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  UNIQUE (date_stamp, client_token)
);

CREATE INDEX IF NOT EXISTS idx_daily_scores_board
  ON daily_scores (date_stamp, score DESC, submitted_at ASC);
