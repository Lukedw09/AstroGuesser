import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getBody, PLAYABLE_BODIES } from "./bodies";
import type { BodyId, Difficulty, Landmark, LonLat } from "./bodies/types";
import { checkApiHealth, createRoom, fetchLeaderboard, lookupRoom, submitDailyScore } from "./api/client";
import { BodyIcon } from "./components/BodyIcon";
import { HowToPlay } from "./components/HowToPlay";
import { Leaderboard } from "./components/Leaderboard";
import { ShareMenu } from "./components/ShareMenu";
import { Starfield } from "./components/Starfield";
import { loadBodyId, saveBodyId } from "./engine/bodyPref";
import { shouldShowHowToPlay } from "./engine/howto";
import { dailyLandmarks, dailyViewSeed, utcDateStamp } from "./engine/daily";
import { formatKm, formatScore, greatCircleSegments, haversineKm } from "./engine/geo";
import { loadClientToken, loadDisplayName, saveDisplayName } from "./engine/identity";
import { sanitizeRoomCode } from "../shared/names";
import { hashString } from "./engine/rng";
import { buildRoundView, pickClassicLandmarks, type RoundView } from "./engine/rounds";
import { scoreDistance } from "./engine/scoring";
import { revealLeaderboardPanel } from "./engine/leaderboardReveal";
import { buildShareText } from "./engine/share";
import type { ScoreCardInput } from "./engine/scoreCard";
import {
  dailyCompletedToday,
  loadStats,
  recordClassicScore,
  recordDailyScore,
  type PersistedStats,
} from "./engine/storage";
import { LunarMap, type MapMarker } from "./map/LunarMap";
import { MultiplayerView } from "./multiplayer/MultiplayerView";
import { MULTIPLAYER_TIMERS, type MultiplayerTimer } from "../shared/types";

type GameMode = "classic" | "daily";
type Screen = "start" | "play" | "reveal" | "summary" | "multiplayer";
type TimerChoice = 0 | 30 | 60 | 120;

type RoundResult = {
  landmark: Landmark;
  guess: LonLat | null;
  distanceKm: number;
  score: number;
};

type Session = {
  mode: GameMode;
  bodyId: BodyId;
  difficulty: Difficulty;
  timer: TimerChoice;
  dateStamp: string;
  landmarks: Landmark[];
  views: RoundView[];
  results: RoundResult[];
  roundIndex: number;
};

function difficultyHint(bodyId: BodyId, level: Difficulty): string {
  if (bodyId === "mars") {
    if (level === "easy") return "Famous landmarks";
    if (level === "medium") return "Major regions";
    return "Full planet";
  }
  if (level === "easy") return "Famous landmarks";
  if (level === "medium") return "Near side";
  return "Whole Moon";
}

const TIMER_OPTIONS: { value: TimerChoice; label: string }[] = [
  { value: 0, label: "Off" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 120, label: "120s" },
];

function Logo() {
  return <img className="logo" src="/icon-192.png" alt="" width={36} height={36} />;
}

function roomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return sanitizeRoomCode(params.get("room") ?? "");
}

export function App() {
  const [bodyId, setBodyId] = useState<BodyId>(() =>
    typeof localStorage === "undefined" ? "moon" : loadBodyId(),
  );
  const [screen, setScreen] = useState<Screen>(() => (roomFromUrl() ? "multiplayer" : "start"));
  const [howToOpen, setHowToOpen] = useState(() =>
    typeof localStorage === "undefined" ? true : shouldShowHowToPlay(),
  );
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [timer, setTimer] = useState<TimerChoice>(0);
  const [mpDifficulty, setMpDifficulty] = useState<Difficulty>("medium");
  const [mpTimer, setMpTimer] = useState<MultiplayerTimer>(60);
  const [joinCode, setJoinCode] = useState(roomFromUrl);
  const [roomCode, setRoomCode] = useState(roomFromUrl);
  const [stats, setStats] = useState<PersistedStats>(() =>
    typeof localStorage === "undefined"
      ? { bestClassic: {}, bestDaily: 0, daily: null, streak: 0, lastDailyDate: null }
      : loadStats(typeof localStorage === "undefined" ? "moon" : loadBodyId()),
  );
  const [session, setSession] = useState<Session | null>(null);
  const [guess, setGuess] = useState<LonLat | null>(null);
  const [camera, setCamera] = useState<LonLat>({ lon: 0, lat: 0 });
  const [zoom, setZoom] = useState(5);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [boardModalOpen, setBoardModalOpen] = useState(false);
  const [displayName, setDisplayName] = useState(() =>
    typeof localStorage === "undefined" ? "" : loadDisplayName(),
  );
  const [nameDraft, setNameDraft] = useState(displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [clientToken] = useState(() => (typeof localStorage === "undefined" ? "local-dev-token" : loadClientToken()));
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [boardNote, setBoardNote] = useState<string | null>(null);
  const [boardScore, setBoardScore] = useState<number | null>(null);
  const [boardRank, setBoardRank] = useState<number | null>(null);
  const [boardRefresh, setBoardRefresh] = useState(0);
  const [mpError, setMpError] = useState<string | null>(null);
  const guessRef = useRef<LonLat | null>(null);
  const submitGuessRef = useRef<(forcedGuess?: LonLat | null) => void>(() => {});
  guessRef.current = guess;
  const dateStamp = utcDateStamp();
  const todayDaily = dailyCompletedToday(dateStamp, bodyId);
  const body = getBody(
    screen === "play" || screen === "reveal" || screen === "summary" ? (session?.bodyId ?? bodyId) : bodyId,
  );

  const round = session?.landmarks[session.roundIndex] ?? null;
  const view = session?.views[session.roundIndex] ?? null;
  const lastResult = session?.results[session.results.length - 1] ?? null;
  const totalScore = session?.results.reduce((sum, r) => sum + r.score, 0) ?? 0;
  const maxTotal = body.maxRoundScore * body.roundsPerGame;
  const playing = screen === "play" || screen === "reveal" || screen === "multiplayer";

  const chooseBody = (next: BodyId) => {
    setBodyId(next);
    saveBodyId(next);
    setStats(loadStats(next));
  };

  useEffect(() => {
    checkApiHealth().then(setApiOnline);
  }, []);

  const persistName = () => {
    const saved = saveDisplayName(nameDraft);
    if (!saved.ok) {
      setNameError(saved.error);
      return null;
    }
    setDisplayName(saved.name);
    setNameDraft(saved.name);
    setNameError(null);
    return saved.name;
  };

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
            ? dailyViewSeed(dateStamp, index, body.id)
            : hashString(`classic-view:${body.id}:${landmark.id}:${index}:${Date.now()}`),
        ),
      );
      const next: Session = {
        mode,
        bodyId: body.id,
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
      setBoardNote(null);
      setBoardScore(null);
      setBoardRank(null);
      setBoardModalOpen(false);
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
      const score = placed ? scoreDistance(distanceKm, body) : 0;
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

  const submitOfficialDaily = useCallback(
    async (finished: Session, total: number) => {
      const name = displayName || persistName();
      if (!name) {
        setBoardNote("Choose a display name to post this Daily Challenge score.");
        return;
      }
      const result = await submitDailyScore({
        dateStamp: finished.dateStamp,
        displayName: name,
        clientToken,
        bodyId: finished.bodyId,
        guesses: finished.results.map((entry) => entry.guess),
      });
      if (result.ok) {
        setBoardScore(result.score);
        setBoardRank(result.rank > 0 ? result.rank : null);
        setBoardNote(`Posted ${formatScore(result.score)} as ${result.displayName} · rank ${result.rank}`);
        setBoardRefresh((value) => value + 1);
        return;
      }
      if (result.alreadySubmitted) {
        const score = result.score ?? total;
        setBoardScore(score);
        if (result.rank && result.rank > 0) {
          setBoardRank(result.rank);
        } else {
          const board = await fetchLeaderboard(finished.dateStamp, finished.bodyId);
          if (board.ok) {
            const mine = board.entries.find(
              (entry) => entry.displayName === name && entry.score === score,
            );
            setBoardRank(mine?.rank ?? null);
          }
        }
        setBoardNote(result.error);
        setBoardRefresh((value) => value + 1);
        return;
      }
      setBoardNote(result.error);
    },
    [clientToken, displayName],
  );

  const advance = useCallback(() => {
    if (!session || screen !== "reveal") return;
    const nextIndex = session.roundIndex + 1;
    if (nextIndex >= session.landmarks.length) {
      const total = session.results.reduce((sum, r) => sum + r.score, 0);
      const nextStats =
        session.mode === "daily"
          ? recordDailyScore(session.dateStamp, total, session.bodyId)
          : recordClassicScore(session.difficulty, total, session.bodyId);
      setStats(nextStats);
      setScreen("summary");
      if (session.mode === "daily") {
        void submitOfficialDaily(session, total);
      }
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
  }, [screen, session, submitOfficialDaily]);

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
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT") return;
      ev.preventDefault();
      if (screen === "play" && guess) submitGuess();
      else if (screen === "reveal") advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, guess, screen, submitGuess]);

  const shareBodyName = (session?.bodyId ?? bodyId) === "mars" ? "Mars" : "Moon";
  const shareText = useMemo(() => {
    if (!session) return "";
    return buildShareText({
      bodyName: shareBodyName,
      mode: session.mode,
      dateStamp: session.mode === "daily" ? session.dateStamp : undefined,
      difficulty: session.difficulty,
      rounds: session.results,
      total: totalScore,
      maxTotal,
      rank: session.mode === "daily" ? boardRank : null,
    });
  }, [boardRank, maxTotal, session, shareBodyName, totalScore]);

  const scoreCard = useMemo<ScoreCardInput | null>(() => {
    if (!session) return null;
    return {
      bodyName: shareBodyName,
      mode: session.mode,
      dateStamp: session.mode === "daily" ? session.dateStamp : undefined,
      difficulty: session.mode === "classic" ? session.difficulty : undefined,
      total: totalScore,
      maxTotal,
      rank: session.mode === "daily" ? boardRank : null,
      rounds: session.results.map((result) => ({
        name: result.landmark.name,
        distanceKm: result.distanceKm,
        score: result.score,
      })),
    };
  }, [boardRank, maxTotal, session, shareBodyName, totalScore]);

  const revealLeaderboard = () => {
    const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="leaderboard"]'));
    const panel = panels.find((node) => node.getClientRects().length > 0) ?? panels[0] ?? null;
    if (revealLeaderboardPanel(panel)) {
      setBoardModalOpen(false);
      return;
    }
    setBoardModalOpen(true);
  };

  const enterRoom = (code: string) => {
    const clean = sanitizeRoomCode(code);
    setRoomCode(clean);
    setScreen("multiplayer");
    const url = new URL(window.location.href);
    url.searchParams.set("room", clean);
    window.history.replaceState({}, "", url);
  };

  const leaveRoom = () => {
    setRoomCode("");
    setScreen("start");
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    window.history.replaceState({}, "", url.pathname + url.search);
  };

  const handleCreateRoom = async () => {
    const name = persistName();
    if (!name) return;
    setMpError(null);
    const created = await createRoom({
      displayName: name,
      clientToken,
      bodyId,
      difficulty: mpDifficulty,
      timerSeconds: mpTimer,
    });
    if (!created.ok) {
      setMpError(created.error);
      setApiOnline(false);
      return;
    }
    enterRoom(created.code);
  };

  const handleJoinRoom = async () => {
    const name = persistName();
    if (!name) return;
    const code = sanitizeRoomCode(joinCode);
    if (code.length < 4) {
      setMpError("Enter a 4–6 character room code.");
      return;
    }
    setMpError(null);
    const found = await lookupRoom(code);
    if (!found.ok) {
      setMpError(found.error);
      return;
    }
    enterRoom(code);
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
      <Starfield dimmed={playing} />
      <HowToPlay open={howToOpen} onClose={() => setHowToOpen(false)} />
      {boardModalOpen && (
        <div
          className="modal-backdrop"
          data-testid="leaderboard-modal"
          onClick={() => setBoardModalOpen(false)}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Daily leaderboard"
            onClick={(event) => event.stopPropagation()}
          >
            <Leaderboard
              today={session?.dateStamp ?? dateStamp}
              bodyId={session?.bodyId ?? bodyId}
              displayName={displayName}
              highlightScore={boardScore}
              refreshKey={boardRefresh}
              onClose={() => setBoardModalOpen(false)}
            />
          </div>
        </div>
      )}
      {screen === "multiplayer" && roomCode && displayName && (
        <MultiplayerView
          code={roomCode}
          displayName={displayName}
          clientToken={clientToken}
          onLeave={leaveRoom}
          onHowToPlay={() => setHowToOpen(true)}
        />
      )}
      {screen === "multiplayer" && roomCode && !displayName && (
        <main className="start" data-testid="mp-need-name">
          <p className="kicker">Join room {roomCode}</p>
          <h1>Choose a display name</h1>
          <div className="name-row">
            <input
              value={nameDraft}
              maxLength={20}
              placeholder="2–20 characters"
              onChange={(event) => setNameDraft(event.target.value)}
              data-testid="display-name"
            />
            <button
              type="button"
              className="primary"
              onClick={() => persistName()}
              data-testid="save-name"
            >
              Join room
            </button>
          </div>
          {nameError && <p className="status-warn">{nameError}</p>}
          <button type="button" className="ghost" onClick={leaveRoom}>
            Back
          </button>
        </main>
      )}

      {screen === "start" && (
        <div className="home-shell" data-testid="start-screen">
          <main className="start">
            <div className="brand">
              <Logo />
              <div>
                <h1>AstroGuesser</h1>
              </div>
              <button
                type="button"
                className="help-btn"
                onClick={() => setHowToOpen(true)}
                aria-label="How to play"
                data-testid="open-how-to-play"
              >
                ?
              </button>
            </div>

            <div className="choice-row compact body-select" role="group" aria-label="World">
              {PLAYABLE_BODIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={bodyId === id ? "choice on" : "choice"}
                  aria-pressed={bodyId === id}
                  onClick={() => chooseBody(id)}
                  data-testid={`body-${id}`}
                >
                  <BodyIcon bodyId={id} />
                  {id === "mars" ? "Mars" : "Moon"}
                </button>
              ))}
            </div>

            <section className="panel" data-testid="identity-panel">
              <p className="kicker">Display name</p>
              <div className="name-row">
                <input
                  value={nameDraft}
                  maxLength={20}
                  placeholder="2–20 characters"
                  onChange={(event) => setNameDraft(event.target.value)}
                  data-testid="display-name"
                />
                <button type="button" className="ghost" onClick={() => persistName()} data-testid="save-name">
                  Save
                </button>
              </div>
              {nameError && <p className="status-warn">{nameError}</p>}
              <p className="meta">
                {apiOnline === false
                  ? "Leaderboard and rooms are offline — Classic and Daily still play."
                  : apiOnline
                    ? "Leaderboard and rooms are online."
                    : "Checking live services…"}
              </p>
            </section>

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
                    <span>{difficultyHint(bodyId, level)}</span>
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
              <button type="button" className="primary" onClick={() => startGame("classic")} data-testid="start-classic">
                Start classic
              </button>
              <p className="meta">
                Best {difficulty}: {formatScore(stats.bestClassic[difficulty] ?? 0)}
              </p>
            </section>

            <section className="panel">
              <p className="kicker">Daily challenge · UTC {dateStamp}</p>
              <div className="summary-actions">
                <button type="button" className="primary" onClick={() => startGame("daily")} data-testid="start-daily">
                  {todayDaily ? "Replay daily" : "Play daily"}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={revealLeaderboard}
                  data-testid="open-leaderboard"
                >
                  Leaderboard
                </button>
              </div>
              <p className="meta">
                Streak {stats.streak} · Best daily {formatScore(stats.bestDaily)}
                {todayDaily ? ` · Today ${formatScore(todayDaily.score)}` : ""}
              </p>
            </section>

            <section className="panel" data-testid="mp-panel">
              <p className="kicker">Live multiplayer</p>
              <p className="kicker">Room difficulty</p>
              <div className="choice-row" role="group" aria-label="Multiplayer difficulty">
                {(["easy", "medium", "hard"] as Difficulty[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={mpDifficulty === level ? "choice on" : "choice"}
                    onClick={() => setMpDifficulty(level)}
                    data-testid={`mp-difficulty-${level}`}
                  >
                    {level}
                  </button>
                ))}
              </div>
              <p className="kicker">Shared timer</p>
              <div className="choice-row compact" role="group" aria-label="Multiplayer timer">
                {MULTIPLAYER_TIMERS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={mpTimer === value ? "choice on" : "choice"}
                    onClick={() => setMpTimer(value)}
                    data-testid={`mp-timer-${value}`}
                  >
                    {value}s
                  </button>
                ))}
              </div>
              <div className="summary-actions">
                <button type="button" className="primary" onClick={() => void handleCreateRoom()} data-testid="create-room">
                  Create room
                </button>
              </div>
              <div className="name-row">
                <input
                  value={joinCode}
                  maxLength={6}
                  placeholder="ROOM CODE"
                  onChange={(event) => setJoinCode(sanitizeRoomCode(event.target.value))}
                  data-testid="join-code"
                />
                <button type="button" className="ghost" onClick={() => void handleJoinRoom()} data-testid="join-room">
                  Join room
                </button>
              </div>
              {mpError && (
                <p className="status-warn" data-testid="mp-error">
                  {mpError}
                </p>
              )}
            </section>

            <p className="credit">Imagery: {body.tileLayer.attribution}.</p>
          </main>

          <aside className="home-board" data-testid="home-leaderboard">
            {boardNote && <p className="status-ok">{boardNote}</p>}
            <Leaderboard
              today={dateStamp}
              bodyId={bodyId}
              displayName={displayName}
              highlightScore={boardScore}
              refreshKey={boardRefresh}
            />
          </aside>
        </div>
      )}

      {(screen === "play" || screen === "reveal") && session && round && view && (
        <div className="stage" data-testid={screen === "play" ? "play-screen" : "reveal-screen"}>
          <header className="hud">
            <div className="hud-brand">
              <Logo />
              <span>AstroGuesser</span>
              <button
                type="button"
                className="help-btn"
                onClick={() => setHowToOpen(true)}
                aria-label="How to play"
                data-testid="open-how-to-play"
              >
                ?
              </button>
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
                <strong data-testid="timer-readout">{session.timer ? `${timeLeft ?? session.timer}s` : "Off"}</strong>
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
                  ariaLabel={`Bounded orbital crop of the ${body.name} surface`}
                  testId="orbital-canvas"
                />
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
                    markers={guess ? [{ id: "guess", lon: guess.lon, lat: guess.lat, kind: "guess" }] : []}
                    interactivePan={false}
                    interactiveGuess
                    onGuess={setGuess}
                    ariaLabel={`Unlabeled ${body.name} map for placing a guess`}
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
        <main
          className={session.mode === "daily" ? "summary has-board" : "summary"}
          data-testid="summary-screen"
        >
          <header className="hud">
            <div className="hud-brand">
              <Logo />
              <span>AstroGuesser</span>
              <button
                type="button"
                className="help-btn"
                onClick={() => setHowToOpen(true)}
                aria-label="How to play"
                data-testid="open-how-to-play"
              >
                ?
              </button>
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
          {boardNote && <p className="status-ok">{boardNote}</p>}
          <div className={session.mode === "daily" ? "summary-layout" : undefined}>
            <div className="summary-main">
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
                <button
                  type="button"
                  className="primary"
                  onClick={() => setScreen("start")}
                  aria-label="Home"
                  data-testid="summary-home"
                >
                  Home
                </button>
                {session.mode === "daily" && (
                  <button type="button" className="ghost" onClick={revealLeaderboard} data-testid="summary-leaderboard">
                    Leaderboard
                  </button>
                )}
                {scoreCard && <ShareMenu shareText={shareText} scoreCard={scoreCard} />}
              </div>
            </div>
            {session.mode === "daily" && (
              <aside className="home-board" data-testid="summary-leaderboard-panel">
                <Leaderboard
                  today={session.dateStamp}
                  bodyId={session.bodyId}
                  displayName={displayName}
                  highlightScore={boardScore}
                  refreshKey={boardRefresh}
                />
              </aside>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
