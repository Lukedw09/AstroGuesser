import { describe, expect, it } from "vitest";
import {
  advanceRound,
  createRoomState,
  joinRoom,
  lockGuess,
  maybeEndRound,
  playAgain,
  publicRoomState,
  startMatch,
} from "../shared/room";

function lobby() {
  return createRoomState({
    code: "LUNAR",
    hostId: "host-1",
    clientToken: "host-token-1",
    displayName: "Host",
    bodyId: "moon",
    difficulty: "easy",
    timerSeconds: 30,
  });
}

describe("multiplayer room logic", () => {
  it("lets a second player join the lobby and start with 1+ players", () => {
    const state = lobby();
    const hostJoin = joinRoom(state, {
      playerId: "ignored",
      clientToken: "host-token-1",
      displayName: "Host",
    });
    expect(hostJoin.ok).toBe(true);
    const guest = joinRoom(state, {
      playerId: "guest-1",
      clientToken: "guest-token-2",
      displayName: "Guest",
    });
    expect(guest.ok).toBe(true);
    expect(state.players).toHaveLength(2);

    const started = startMatch(state, "host-1", 1_000, "match-1");
    expect(started.ok).toBe(true);
    expect(state.phase).toBe("playing");
    expect(state.landmarks).toHaveLength(5);
    expect(state.roundEndsAt).toBe(31_000);
  });

  it("ends the round when every connected player locks in and hides targets until reveal", () => {
    const state = lobby();
    joinRoom(state, { playerId: "x", clientToken: "host-token-1", displayName: "Host" });
    joinRoom(state, { playerId: "guest-1", clientToken: "guest-token-2", displayName: "Guest" });
    startMatch(state, "host-1", 1_000, "match-1");

    const playing = publicRoomState(state, "host-1", 1_000);
    expect(playing.target).toBeNull();
    expect(playing.view).not.toBeNull();

    const target = state.landmarks[0]!;
    lockGuess(state, "host-1", { lon: target.lon, lat: target.lat }, 2_000);
    expect(state.phase).toBe("playing");
    lockGuess(state, "guest-1", { lon: target.lon + 2, lat: target.lat }, 2_100);
    expect(state.phase).toBe("reveal");
    expect(state.lastResults).toHaveLength(2);
    expect(state.lastResults[0]?.score).toBe(5000);

    const reveal = publicRoomState(state, "guest-1", 2_100);
    expect(reveal.target?.name).toBe(target.name);
    expect(reveal.players.every((player) => player.guess !== undefined)).toBe(true);
  });

  it("ends the round when the timer expires even if someone has not locked", () => {
    const state = lobby();
    joinRoom(state, { playerId: "x", clientToken: "host-token-1", displayName: "Host" });
    startMatch(state, "host-1", 5_000, "match-2");
    expect(maybeEndRound(state, 10_000)).toBe(false);
    expect(maybeEndRound(state, 35_000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.players[0]?.score).toBe(0);
  });

  it("lets the host advance, finish, and return to the lobby", () => {
    const state = lobby();
    joinRoom(state, { playerId: "x", clientToken: "host-token-1", displayName: "Host" });
    startMatch(state, "host-1", 0, "match-3");
    for (let round = 0; round < 5; round++) {
      lockGuess(state, "host-1", null, round * 1000 + 10);
      expect(state.phase).toBe("reveal");
      const advanced = advanceRound(state, "host-1", round * 1000 + 20);
      expect(advanced.ok).toBe(true);
    }
    expect(state.phase).toBe("summary");
    const again = playAgain(state, "host-1");
    expect(again.ok).toBe(true);
    expect(state.phase).toBe("lobby");
  });

  it("starts a Mars match from the Mars catalog", () => {
    const state = createRoomState({
      code: "MARS1",
      hostId: "host-1",
      clientToken: "host-token-1",
      displayName: "Host",
      bodyId: "mars",
      difficulty: "easy",
      timerSeconds: 30,
    });
    joinRoom(state, { playerId: "x", clientToken: "host-token-1", displayName: "Host" });
    const started = startMatch(state, "host-1", 1_000, "match-mars");
    expect(started.ok).toBe(true);
    expect(state.bodyId).toBe("mars");
    expect(state.landmarks).toHaveLength(5);
    expect(state.landmarks.every((landmark) => landmark.bodyId === "mars")).toBe(true);
    const target = state.landmarks[0]!;
    lockGuess(state, "host-1", { lon: target.lon, lat: target.lat }, 2_000);
    expect(state.phase).toBe("reveal");
    expect(state.lastResults[0]?.score).toBe(5000);
    expect(publicRoomState(state, "host-1", 2_000).bodyId).toBe("mars");
  });
});
