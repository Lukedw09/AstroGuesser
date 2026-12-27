import { useEffect, useState } from "react";
import { fetchLeaderboard, type LeaderboardEntry } from "../api/client";
import type { BodyId } from "../bodies/types";
import { recentUtcDates } from "../engine/daily";
import { formatScore } from "../engine/geo";

type Props = {
  today: string;
  bodyId: BodyId;
  displayName: string;
  highlightScore?: number | null;
  refreshKey?: number;
  onClose?: () => void;
};

export function Leaderboard({
  today,
  bodyId,
  displayName,
  highlightScore,
  refreshKey = 0,
  onClose,
}: Props) {
  const dates = recentUtcDates(today, 7);
  const [date, setDate] = useState(today);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchLeaderboard(date, bodyId).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (!result.ok) {
        setEntries([]);
        setError(result.error);
        return;
      }
      setError(null);
      setEntries(result.entries);
    });
    return () => {
      cancelled = true;
    };
  }, [bodyId, date, refreshKey]);

  return (
    <section className="panel leaderboard" data-testid="leaderboard" tabIndex={-1}>
      <div className="panel-head">
        <div>
          <p className="kicker">Daily leaderboard · {bodyId === "mars" ? "Mars" : "Moon"}</p>
          <h2>UTC {date}</h2>
        </div>
        {onClose && (
          <button type="button" className="ghost" onClick={onClose} data-testid="close-leaderboard">
            Close
          </button>
        )}
      </div>
      <label className="field">
        <span className="kicker">Board date</span>
        <select
          value={date}
          onChange={(event) => setDate(event.target.value)}
          data-testid="leaderboard-date"
        >
          {dates.map((stamp) => (
            <option key={stamp} value={stamp}>
              {stamp}
              {stamp === today ? " · today" : ""}
            </option>
          ))}
        </select>
      </label>
      {loading && <p className="muted">Loading scores…</p>}
      {error && (
        <p className="status-warn" data-testid="leaderboard-error">
          {error}
        </p>
      )}
      {!loading && !error && entries.length === 0 && (
        <p className="muted" data-testid="leaderboard-empty">
          No official scores yet for this UTC day.
        </p>
      )}
      {entries.length > 0 && (
        <ol className="board-list" data-testid="leaderboard-list">
          {entries.map((entry) => {
            const mine =
              entry.displayName === displayName &&
              (highlightScore == null || entry.score === highlightScore);
            return (
              <li key={`${entry.rank}-${entry.displayName}-${entry.submittedAt}`} className={mine ? "mine" : ""}>
                <span className="rank">{entry.rank}</span>
                <span className="who">{entry.displayName}</span>
                <span className="pts">{formatScore(entry.score)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
