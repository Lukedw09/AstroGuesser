import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_BODY_ID, getBody } from "./bodies";
import type { Difficulty, Landmark, LonLat } from "./bodies/types";
import { dailyLandmarks, utcDateStamp } from "./engine/daily";
import { formatKm, formatScore, greatCircleSegments, haversineKm } from "./engine/geo";
import { hashString } from "./engine/rng";
import {
  buildRoundView,
  pickClassicLandmarks,
  type RoundView,
} from "./engine/rounds";
import { scoreDistance } from "./engine/scoring";
import { buildShareText } from "./engine/share";
import {
  dailyCompletedToday,
  loadStats,
  recordClassicScore,
  recordDailyScore,
  type PersistedStats,
} from "./engine/storage";
import { LunarMap, type MapMarker } from "./map/LunarMap";

type GameMode = "classic" | "daily";
type Screen = "start" | "play" | "reveal" | "summary";
type TimerChoice = 0 | 30 | 60 | 120;

type RoundResult = {
  landmark: Landmark;
  guess: LonLat | null;
  distanceKm: number;
  score: number;
};

type Session = {
  mode: GameMode;
  difficulty: Difficulty;
  timer: TimerChoice;
  dateStamp: string;
  landmarks: Landmark[];
  views: RoundView[];
  results: RoundResult[];
  roundIndex: number;
};

const TIMER_OPTIONS: { value: TimerChoice; label: string }[] = [
  { value: 0, label: "Off" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 120, label: "120s" },
];

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="18" fill="none" stroke="#78c8f8" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="11.5" fill="none" stroke="#549ca8" strokeWidth="1.2" />
      <circle cx="32" cy="32" r="3.2" fill="#f8f090" />
      <path d="M32 8v8M32 48v8M8 32h8M48 32h8" stroke="#cccca8" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="44.5" cy="20.5" r="2.1" fill="#fcfcfc" />
    </svg>
  );
}

export function App() {
  const body = getBody(DEFAULT_BODY_ID);
  const [screen, setScreen] = useState<Screen>("start");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [timer, setTimer] = useState<TimerChoice>(0);
  const [stats, setStats] = useState<PersistedStats>(() =>
    typeof localStorage === "undefined"
      ? { bestClassic: {}, bestDaily: 0, daily: null, streak: 0, lastDailyDate: null }
      : loadStats(),
  );
  const [session, setSession] = useState<Session | null>(null);
  const [guess, setGuess] = useState<LonLat | null>(null);
  const [camera, setCamera] = useState<LonLat>({ lon: 0, lat: 0 });
  const [zoom, setZoom] = useState(5);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const guessRef = useRef<LonLat | null>(null);
  const submitGuessRef = useRef<(forcedGuess?: LonLat | null) => void>(() => {});
  guessRef.current = guess;
  const dateStamp = utcDateStamp();
  const todayDaily = dailyCompletedToday(dateStamp);

  const round = session?.landmarks[session.roundIndex] ?? null;
  const view = session?.views[session.roundIndex] ?? null;
  const lastResult = session?.results[session.results.length - 1] ?? null;
  const totalScore = session?.results.reduce((sum, r) => sum + r.score, 0) ?? 0;
  const maxTotal = body.maxRoundScore * body.roundsPerGame;

  const startGame = useCallback(
    (mode: GameMode) => {
      const chosenDifficulty = mode === "daily" ? "medium" : difficulty;
      const landmarks =
        mode === "daily"
          ? dailyLandmarks(body, dateStamp, "medium")
          : pickClassicLandmarks(body, chosenDifficulty, hashString(`${Date.now()}:${Math.random()}`));
      const views = landmarks.map((landmark, index) =>
        buildRoundView(
          body,
          landmark,
          chosenDifficulty,
          mode === "daily"
            ? hashString(`daily-view:${dateStamp}:${index}`)
            : hashString(`classic-view:${landmark.id}:${index}:${Date.now()}`),
        ),
      );
    const next: Session = {
      mode,
      difficulty: chosenDifficulty,
      timer,
      dateStamp,
      landmarks,
      views,
      results: [],
      roundIndex: 0,
    };
      setSession(next);
      setGuess(null);
      setCamera(views[0].camera);
      setZoom(views[0].spec.startZoom);
      setMapExpanded(false);
      setTimeLeft(timer || null);
      setCopied(false);
      setScreen("play");
    },
    [body, dateStamp, difficulty, timer],
  );

  const submitGuess = useCallback(
    (forcedGuess?: LonLat | null) => {
      if (!session || !round || screen !== "play") return;
      const placed = forcedGuess === undefined ? guess : forcedGuess;
      const target = { lon: round.lon, lat: round.lat };
      const distanceKm = placed ? haversineKm(placed, target, body.meanRadiusKm) : Math.PI * body.meanRadiusKm;
      const score = placed
        ? scoreDistance(distanceKm, body)
        : 0;
      const result: RoundResult = { landmark: round, guess: placed, distanceKm, score };
      setSession({
        ...session,
        results: [...session.results, result],
      });
      setTimeLeft(null);
      setScreen("reveal");
    },
    [body, guess, round, screen, session],
  );
  submitGuessRef.current = submitGuess;

  const advance = useCallback(() => {
    if (!session || screen !== "reveal") return;
    const nextIndex = session.roundIndex + 1;
    if (nextIndex >= session.landmarks.length) {
      const total = session.results.reduce((sum, r) => sum + r.score, 0);
      const nextStats =
        session.mode === "daily"
          ? recordDailyScore(session.dateStamp, total)
          : recordClassicScore(session.difficulty, total);
      setStats(nextStats);
      setScreen("summary");
      return;
    }
    const nextView = session.views[nextIndex];
    setSession({ ...session, roundIndex: nextIndex });
    setGuess(null);
    setCamera(nextView.camera);
    setZoom(nextView.spec.startZoom);
    setMapExpanded(false);
    setTimeLeft(session.timer || null);
    setScreen("play");
  }, [screen, session]);

  useEffect(() => {
    if (screen !== "play" || !session?.timer) return;
    setTimeLeft(session.timer);
    const started = Date.now();
    const id = window.setInterval(() => {
      const remain = session.timer - Math.floor((Date.now() - started) / 1000);
      if (remain <= 0) {
        window.clearInterval(id);
        setTimeLeft(0);
        submitGuessRef.current(guessRef.current);
      } else {
        setTimeLeft(remain);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [screen, session?.roundIndex, session?.timer]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code !== "Space") return;
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      ev.preventDefault();
      if (screen === "play" && guess) submitGuess();
      else if (screen === "reveal") advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, guess, screen, submitGuess]);

  const shareText = useMemo(() => {
    if (!session) return "";
    return buildShareText({
      title: session.mode === "daily" ? "Daily" : "Classic",
      dateStamp: session.mode === "daily" ? session.dateStamp : undefined,
      difficulty: session.difficulty,
      rounds: session.results,
      total: totalScore,
      maxTotal,
    });
  }, [maxTotal, session, totalScore]);

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const revealPaths =
    lastResult?.guess
      ? greatCircleSegments(lastResult.guess, {
          lon: lastResult.landmark.lon,
          lat: lastResult.landmark.lat,
        })
      : [];

  const summaryMarkers: MapMarker[] = session
    ? session.results.flatMap((result, index) => {
        const marks: MapMarker[] = [
          {
            id: `t-${index}`,
            lon: result.landmark.lon,
            lat: result.landmark.lat,
            kind: "round-target",
            label: String(index + 1),
          },
        ];
        if (result.guess) {
          marks.push({
            id: `g-${index}`,
            lon: result.guess.lon,
            lat: result.guess.lat,
            kind: "round-guess",
          });
        }
        return marks;
      })
    : [];

  const summaryPaths = session
    ? session.results.flatMap((result) =>
        result.guess
          ? greatCircleSegments(result.guess, {
              lon: result.landmark.lon,
              lat: result.landmark.lat,
            })
          : [],
      )
    : [];

  return (
    <div className="app" data-screen={screen} data-testid="app">
      {screen === "start" && (
        <main className="start" data-testid="start-screen">
          <div className="brand">
            <Logo />
            <div>
              <p className="kicker">Orbital imagery game</p>
              <h1>AstroGuesser</h1>
            </div>
          </div>
          <p className="lede">
            Study a bounded crop of real LRO Wide Angle Camera mosaics, then drop a pin on the unlabeled
            lunar map. Moon only in v1 — the engine is ready for later worlds.
          </p>

          <section className="panel">
            <p className="kicker">Classic · 5 rounds</p>
            <div className="choice-row" role="group" aria-label="Difficulty">
              {(["easy", "medium", "hard"] as Difficulty[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  className={difficulty === level ? "choice on" : "choice"}
                  aria-pressed={difficulty === level}
                  onClick={() => setDifficulty(level)}
                  data-testid={`difficulty-${level}`}
                >
                  <strong>{level}</strong>
                  <span>
                    {level === "easy" && "Famous landmarks"}
                    {level === "medium" && "Near side"}
                    {level === "hard" && "Whole Moon"}
                  </span>
                </button>
              ))}
            </div>
            <p className="kicker">Round timer</p>
            <div className="choice-row compact" role="group" aria-label="Round timer">
              {TIMER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={timer === option.value ? "choice on" : "choice"}
                  aria-pressed={timer === option.value}
                  onClick={() => setTimer(option.value)}
                  data-testid={`timer-${option.value}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="primary"
              onClick={() => startGame("classic")}
              data-testid="start-classic"
            >
              Start classic
            </button>
            <p className="meta">
              Best {difficulty}: {formatScore(stats.bestClassic[difficulty] ?? 0)}
            </p>
          </section>

          <section className="panel">
            <p className="kicker">Daily challenge · UTC {dateStamp}</p>
            <p className="muted">
              Same five near-side rounds for every player today. Medium crop.
            </p>
            <button
              type="button"
              className="primary"
              onClick={() => startGame("daily")}
              data-testid="start-daily"
            >
              {todayDaily ? "Replay daily" : "Play daily"}
            </button>
            <p className="meta">
              Streak {stats.streak} · Best daily {formatScore(stats.bestDaily)}
              {todayDaily ? ` · Today ${formatScore(todayDaily.score)}` : ""}
            </p>
          </section>

          <p className="credit">
            Imagery: {body.tileLayer.attribution}. Distances use a mean lunar radius of {body.meanRadiusKm} km.
          </p>
        </main>
      )}

      {(screen === "play" || screen === "reveal") && session && round && view && (
        <div className="stage" data-testid={screen === "play" ? "play-screen" : "reveal-screen"}>
          <header className="hud">
            <div className="hud-brand">
              <Logo />
              <span>AstroGuesser</span>
            </div>
            <div className="hud-metrics">
              <div>
                <span className="kicker">Round</span>
                <strong data-testid="round-counter">
                  {session.roundIndex + 1}/{session.landmarks.length}
                </strong>
              </div>
              <div>
                <span className="kicker">Score</span>
                <strong data-testid="score-total">{formatScore(totalScore)}</strong>
              </div>
              <div>
                <span className="kicker">Timer</span>
                <strong data-testid="timer-readout">
                  {session.timer ? `${timeLeft ?? session.timer}s` : "Off"}
                </strong>
              </div>
              <div>
                <span className="kicker">Body</span>
                <strong>{body.name}</strong>
              </div>
            </div>
          </header>

          {screen === "play" && (
            <>
              <div
                className="viewport"
                data-testid="orbital-viewport"
                data-zoom={zoom}
                data-min-zoom={view.spec.startZoom}
                data-max-zoom={view.spec.maxZoom}
              >
                <LunarMap
                  layer={body.tileLayer}
                  mode="crop"
                  camera={camera}
                  zoom={zoom}
                  minZoom={view.spec.startZoom}
                  maxZoom={view.spec.maxZoom}
                  crop={view.crop}
                  interactivePan
                  onCameraChange={(next, nextZoom) => {
                    setCamera(next);
                    setZoom(nextZoom);
                  }}
                  ariaLabel="Bounded orbital crop of the lunar surface"
                  testId="orbital-canvas"
                />
                <div className="viewport-hint">Pan and zoom inside this orbital crop. No labels this round.</div>
              </div>

              <aside
                className={mapExpanded ? "minimap expanded" : "minimap"}
                data-testid="minimap"
                onMouseEnter={() => {
                  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
                    setMapExpanded(true);
                  }
                }}
                onMouseLeave={() => {
                  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
                    setMapExpanded(false);
                  }
                }}
              >
                <div className="minimap-bar">
                  <span className="kicker">Guess map</span>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => setMapExpanded((v) => !v)}
                    data-testid="toggle-minimap"
                  >
                    {mapExpanded ? "Collapse" : "Expand"}
                  </button>
                </div>
                <div className="minimap-map">
                  <LunarMap
                    layer={body.tileLayer}
                    mode="full"
                    camera={{ lon: 0, lat: 0 }}
                    zoom={2}
                    minZoom={2}
                    maxZoom={2}
                    markers={
                      guess
                        ? [{ id: "guess", lon: guess.lon, lat: guess.lat, kind: "guess" }]
                        : []
                    }
                    interactivePan={false}
                    interactiveGuess
                    onGuess={setGuess}
                    ariaLabel="Unlabeled lunar map for placing a guess"
                    testId="guess-canvas"
                  />
                </div>
                <button
                  type="button"
                  className="primary"
                  disabled={!guess}
                  onClick={() => submitGuess()}
                  data-testid="submit-guess"
                >
                  Submit guess
                </button>
              </aside>
            </>
          )}

          {screen === "reveal" && lastResult && (
            <div className="reveal-layout">
              <div className="fullmap" data-testid="reveal-map">
                <LunarMap
                  layer={body.tileLayer}
                  mode="full"
                  camera={{ lon: 0, lat: 0 }}
                  zoom={2}
                  minZoom={2}
                  maxZoom={2}
                  markers={[
                    {
                      id: "target",
                      lon: lastResult.landmark.lon,
                      lat: lastResult.landmark.lat,
                      kind: "target",
                    },
                    ...(lastResult.guess
                      ? [
                          {
                            id: "guess",
                            lon: lastResult.guess.lon,
                            lat: lastResult.guess.lat,
                            kind: "guess" as const,
                          },
                        ]
                      : []),
                  ]}
                  paths={revealPaths}
                  interactivePan={false}
                  ariaLabel="Post-round map showing guess, target, and great-circle path"
                  testId="reveal-canvas"
                />
              </div>
              <section className="reveal-card" data-testid="reveal-card">
                <p className="kicker">{lastResult.landmark.region}</p>
                <h2 data-testid="reveal-name">{lastResult.landmark.name}</h2>
                <p className="reveal-stats">
                  <span data-testid="reveal-distance">{formatKm(lastResult.distanceKm)}</span>
                  <span data-testid="reveal-score">{formatScore(lastResult.score)} pts</span>
                </p>
                <p className="fact">{lastResult.landmark.fact}</p>
                <button type="button" className="primary" onClick={advance} data-testid="next-round">
                  {session.roundIndex + 1 >= session.landmarks.length ? "See summary" : "Next round"}
                </button>
              </section>
            </div>
          )}
        </div>
      )}

      {screen === "summary" && session && (
        <main className="summary" data-testid="summary-screen">
          <header className="hud">
            <div className="hud-brand">
              <Logo />
              <span>AstroGuesser</span>
            </div>
            <div className="hud-metrics">
              <div>
                <span className="kicker">Total</span>
                <strong data-testid="summary-total">
                  {formatScore(totalScore)} / {formatScore(maxTotal)}
                </strong>
              </div>
            </div>
          </header>
          <div className="summary-map">
            <LunarMap
              layer={body.tileLayer}
              mode="full"
              camera={{ lon: 0, lat: 0 }}
              zoom={2}
              minZoom={2}
              maxZoom={2}
              markers={summaryMarkers}
              paths={summaryPaths}
              interactivePan={false}
              ariaLabel="Summary map of all guesses and targets"
              testId="summary-canvas"
            />
          </div>
          <ol className="breakdown">
            {session.results.map((result, index) => (
              <li key={result.landmark.id}>
                <span>
                  {index + 1}. {result.landmark.name}
                </span>
                <span>{formatKm(result.distanceKm)}</span>
                <span>{formatScore(result.score)}</span>
              </li>
            ))}
          </ol>
          <div className="summary-actions">
            <button type="button" className="primary" onClick={() => setScreen("start")} data-testid="play-again">
              Play again
            </button>
            <button type="button" className="ghost" onClick={copyShare} data-testid="share-result">
              {copied ? "Copied" : session.mode === "daily" ? "Copy result" : "Share result"}
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
