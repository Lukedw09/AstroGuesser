import { useEffect, useMemo, useRef, useState } from "react";
import { getBody } from "../bodies";
import type { LonLat } from "../bodies/types";
import { connectRoomSocket } from "../api/client";
import { formatKm, formatScore, greatCircleSegments } from "../engine/geo";
import { LunarMap, type MapMarker } from "../map/LunarMap";
import type { PublicRoomState } from "../../shared/room";

type Props = {
  code: string;
  displayName: string;
  clientToken: string;
  onLeave: () => void;
  onHowToPlay?: () => void;
};

export function MultiplayerView({ code, displayName, clientToken, onLeave, onHowToPlay }: Props) {
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guess, setGuess] = useState<LonLat | null>(null);
  const [camera, setCamera] = useState<LonLat>({ lon: 0, lat: 0 });
  const [zoom, setZoom] = useState(5);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const skewRef = useRef(0);
  const [copied, setCopied] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const guessRef = useRef<LonLat | null>(null);
  guessRef.current = guess;

  useEffect(() => {
    let closed = false;
    let retry: number | undefined;
    const connect = () => {
      const socket = connectRoomSocket(code, displayName, clientToken, {
        onState: (state) => {
          skewRef.current = state.serverNow - Date.now();
          setRoom(state);
          setError(null);
        },
        onError: (message) => setError(message),
        onClose: () => {
          if (closed) return;
          retry = window.setTimeout(connect, 1200);
        },
      });
      socketRef.current = socket;
    };
    connect();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      socketRef.current?.close();
    };
  }, [clientToken, code, displayName]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!room?.view) return;
    setCamera(room.view.camera);
    setZoom(room.view.spec.startZoom);
    setGuess(null);
    setMapExpanded(false);
  }, [room?.roundIndex, room?.phase, room?.view?.camera.lon, room?.view?.camera.lat]);

  const send = (payload: unknown) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setError("Still connecting to the room…");
      return;
    }
    socket.send(JSON.stringify(payload));
  };

  const you = room?.players.find((player) => player.id === room.youId) ?? null;
  const isHost = Boolean(room && room.youId && room.youId === room.hostId);
  const remaining = (() => {
    if (!room || room.phase !== "playing" || !room.roundEndsAt) return null;
    void now;
    return Math.max(0, Math.ceil((room.roundEndsAt - (Date.now() + skewRef.current)) / 1000));
  })();

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${code}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const revealMarkers: MapMarker[] = useMemo(() => {
    if (!room?.target) return [];
    const marks: MapMarker[] = [
      { id: "target", lon: room.target.lon, lat: room.target.lat, kind: "target" },
    ];
    for (const result of room.lastResults) {
      if (!result.guess) continue;
      marks.push({
        id: result.playerId,
        lon: result.guess.lon,
        lat: result.guess.lat,
        kind: "player-guess",
        label: result.displayName,
        color: result.color,
      });
    }
    return marks;
  }, [room]);

  const revealPaths = room?.target
    ? room.lastResults.flatMap((result) =>
        result.guess ? greatCircleSegments(result.guess, { lon: room.target!.lon, lat: room.target!.lat }) : [],
      )
    : [];
  const revealPathColors = room?.target
    ? room.lastResults.flatMap((result) =>
        result.guess
          ? greatCircleSegments(result.guess, { lon: room.target!.lon, lat: room.target!.lat }).map(() => result.color)
          : [],
      )
    : [];

  const standings = [...(room?.players ?? [])].sort((a, b) => b.score - a.score);
  const body = getBody(room?.bodyId ?? "moon");

  if (!room) {
    return (
      <main className="start" data-testid="mp-connecting">
        <p className="kicker">Multiplayer</p>
        <h1>Joining {code}</h1>
        <p className="muted">{error ?? "Connecting to the room…"}</p>
        <button type="button" className="ghost" onClick={onLeave}>
          Back
        </button>
      </main>
    );
  }

  return (
    <div className="app mp" data-testid="mp-root" data-phase={room.phase}>
      {room.phase === "lobby" && (
        <main className="start" data-testid="mp-lobby">
          <p className="kicker">Room lobby</p>
          <h1 data-testid="mp-code">{room.code}</h1>
          <p className="muted">
            {body.name} · {room.difficulty} · {room.timerSeconds}s rounds · {room.players.length} player
            {room.players.length === 1 ? "" : "s"}
          </p>
          <div className="summary-actions">
            <button type="button" className="ghost" onClick={copyLink} data-testid="mp-copy-link">
              {copied ? "Link copied" : "Copy invite link"}
            </button>
            <button type="button" className="ghost" onClick={onLeave}>
              Leave
            </button>
          </div>
          <ul className="player-list" data-testid="mp-player-list">
            {room.players.map((player) => (
              <li key={player.id}>
                <span className="swatch" style={{ background: player.color }} />
                <span>{player.displayName}</span>
                {player.id === room.hostId && <span className="badge">Host</span>}
                {!player.connected && <span className="muted">offline</span>}
              </li>
            ))}
          </ul>
          {error && <p className="status-warn">{error}</p>}
          {isHost ? (
            <button type="button" className="primary" onClick={() => send({ type: "start" })} data-testid="mp-start">
              Start match
            </button>
          ) : (
            <p className="muted">Waiting for the host to start.</p>
          )}
        </main>
      )}

      {room.phase === "playing" && room.view && (
        <div className="stage" data-testid="mp-play">
          <header className="hud">
            <div className="hud-brand">
              <span>Room {room.code}</span>
              {onHowToPlay && (
                <button type="button" className="help-btn" onClick={onHowToPlay} aria-label="How to play">
                  ?
                </button>
              )}
            </div>
            <div className="hud-metrics">
              <div>
                <span className="kicker">Round</span>
                <strong data-testid="mp-round">
                  {room.roundIndex + 1}/{room.rounds}
                </strong>
              </div>
              <div>
                <span className="kicker">Timer</span>
                <strong data-testid="mp-timer">{remaining ?? 0}s</strong>
              </div>
              <div>
                <span className="kicker">Locked</span>
                <strong>
                  {room.players.filter((player) => player.connected && player.locked).length}/
                  {room.players.filter((player) => player.connected).length}
                </strong>
              </div>
            </div>
          </header>
          <div
            className="viewport"
            data-testid="orbital-viewport"
            data-zoom={zoom}
            data-min-zoom={room.view.spec.startZoom}
            data-max-zoom={room.view.spec.maxZoom}
          >
            <LunarMap
              layer={body.tileLayer}
              mode="crop"
              camera={camera}
              zoom={zoom}
              minZoom={room.view.spec.startZoom}
              maxZoom={room.view.spec.maxZoom}
              crop={room.view.crop}
              interactivePan
              onCameraChange={(next, nextZoom) => {
                setCamera(next);
                setZoom(nextZoom);
              }}
              ariaLabel="Shared orbital crop"
              testId="orbital-canvas"
            />
          </div>
          <aside className={mapExpanded ? "minimap expanded" : "minimap"} data-testid="minimap">
            <div className="minimap-bar">
              <span className="kicker">Guess map</span>
              <button type="button" className="ghost" onClick={() => setMapExpanded((value) => !value)}>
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
                markers={guess ? [{ id: "guess", lon: guess.lon, lat: guess.lat, kind: "guess", color: you?.color }] : []}
                interactivePan={false}
                interactiveGuess={!you?.locked}
                onGuess={(point) => {
                  setGuess(point);
                  send({ type: "guess", lon: point.lon, lat: point.lat });
                }}
                ariaLabel={`Unlabeled ${body.name} map for placing a guess`}
                testId="guess-canvas"
              />
            </div>
            <button
              type="button"
              className="primary"
              disabled={!guess || Boolean(you?.locked)}
              onClick={() => guess && send({ type: "lock", lon: guess.lon, lat: guess.lat })}
              data-testid="mp-lock"
            >
              {you?.locked ? "Locked in" : "Lock in guess"}
            </button>
          </aside>
        </div>
      )}

      {room.phase === "reveal" && room.target && (
        <div className="stage" data-testid="mp-reveal">
          <header className="hud">
            <div className="hud-brand">
              <span>{room.target.name}</span>
            </div>
            <div className="hud-metrics">
              <div>
                <span className="kicker">Round</span>
                <strong>
                  {room.roundIndex + 1}/{room.rounds}
                </strong>
              </div>
            </div>
          </header>
          <div className="reveal-layout">
            <div className="fullmap" data-testid="reveal-map">
              <LunarMap
                layer={body.tileLayer}
                mode="full"
                camera={{ lon: 0, lat: 0 }}
                zoom={2}
                minZoom={2}
                maxZoom={2}
                markers={revealMarkers}
                paths={revealPaths}
                pathColors={revealPathColors}
                interactivePan={false}
                ariaLabel="Multiplayer reveal map with every player pin"
                testId="reveal-canvas"
              />
            </div>
            <section className="reveal-card" data-testid="mp-reveal-card">
              <p className="kicker">Round results</p>
              <h2 data-testid="reveal-name">{room.target.name}</h2>
              <p className="fact">{room.target.fact}</p>
              <ol className="board-list">
                {room.lastResults
                  .slice()
                  .sort((a, b) => b.score - a.score)
                  .map((result) => (
                    <li key={result.playerId}>
                      <span className="swatch" style={{ background: result.color }} />
                      <span className="who">
                        {result.displayName}
                        <small>{formatKm(result.distanceKm)}</small>
                      </span>
                      <span className="pts">{formatScore(result.score)}</span>
                    </li>
                  ))}
              </ol>
              <p className="kicker">Standings</p>
              <ol className="board-list" data-testid="mp-standings">
                {standings.map((player, index) => (
                  <li key={player.id} className={player.id === room.youId ? "mine" : ""}>
                    <span className="rank">{index + 1}</span>
                    <span className="who">{player.displayName}</span>
                    <span className="pts">{formatScore(player.score)}</span>
                  </li>
                ))}
              </ol>
              {isHost ? (
                <button type="button" className="primary" onClick={() => send({ type: "next" })} data-testid="mp-next">
                  {room.roundIndex + 1 >= room.rounds ? "See podium" : "Next round"}
                </button>
              ) : (
                <p className="muted">Host advances the round. Auto-advance in a few seconds.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {room.phase === "summary" && (
        <main className="summary" data-testid="mp-summary">
          <p className="kicker">Match complete</p>
          <h1>Podium</h1>
          <ol className="podium" data-testid="mp-podium">
            {standings.map((player, index) => (
              <li key={player.id} className={player.id === room.youId ? "mine" : ""}>
                <span className="rank">{index + 1}</span>
                <span className="swatch" style={{ background: player.color }} />
                <span className="who">{player.displayName}</span>
                <span className="pts">{formatScore(player.score)}</span>
              </li>
            ))}
          </ol>
          <div className="summary-actions">
            {isHost && (
              <button type="button" className="primary" onClick={() => send({ type: "playAgain" })} data-testid="mp-play-again">
                Play again
              </button>
            )}
            <button type="button" className="ghost" onClick={onLeave}>
              Leave room
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
