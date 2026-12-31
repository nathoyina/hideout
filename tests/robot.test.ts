import { describe, expect, it } from "vitest";
import { addRobot, applyAction, createLobby, robotUp } from "../src/game/engine";
import { robotMove } from "../src/game/robot";
import { mulberry32 } from "../src/game/rng";
import { assertPrivate, viewFor } from "../src/game/view";
import type { GameMode, GameState } from "../src/game/types";

function robotGame(players: number, mode: GameMode, seed: number): GameState {
  let state = createLobby(
    "BOTS",
    {
      id: "host",
      tokenHash: "hash",
      nickname: "Ada",
      color: "crimson",
      ready: true,
      connected: true,
      spectator: false,
      robot: true,
      clue: null,
    },
    mode,
  );
  for (let i = 1; i < players; i++) addRobot(state);
  state = applyAction(state, "host", { type: "start" }, seed);
  const rng = mulberry32(seed * 31);
  let guard = 0;
  while (state.phase !== "finished" && guard++ < 400) {
    const robot = robotUp(state);
    expect(robot).not.toBeNull();
    const move = robotMove(viewFor(state, robot!.id), rng);
    expect(move, `no move in phase ${state.phase}`).not.toBeNull();
    state = applyAction(state, robot!.id, move!);
  }
  return state;
}

describe("robots", () => {
  const cases: { players: number; mode: GameMode; seed: number }[] = [];
  for (const mode of ["normal", "advanced"] as GameMode[]) {
    for (const players of [3, 4, 5]) {
      for (let seed = 1; seed <= 4; seed++) cases.push({ players, mode, seed: seed * 101 });
    }
  }

  it.each(cases)("finish a $players-seeker $mode game on their own (seed $seed)", ({ players, mode, seed }) => {
    const state = robotGame(players, mode, seed);
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBeTruthy();
    const again = applyAction(state, "host", { type: "rematch" });
    expect(again.phase).toBe("lobby");
    expect(again.seats.every((seat) => seat.ready && seat.clue === null)).toBe(true);
  });

  it("only read what a person in that seat could see", () => {
    let state = createLobby(
      "BOTS",
      {
        id: "host",
        tokenHash: "hash",
        nickname: "Ada",
        color: "crimson",
        ready: true,
        connected: true,
        spectator: false,
        clue: null,
      },
      "normal",
    );
    addRobot(state);
    addRobot(state);
    state = applyAction(state, "host", { type: "start" }, 5);
    const robot = state.seats.find((seat) => seat.robot)!;
    const view = viewFor(state, robot.id);
    assertPrivate(view, state, robot.id);
    expect(view.players.filter((player) => player.robot)).toHaveLength(2);
    expect(robotMove(viewFor(state, robot.id))).toBeNull();
  });
});

describe("robot seats", () => {
  function lobby(): GameState {
    return createLobby(
      "BOTS",
      {
        id: "host",
        tokenHash: "hash",
        nickname: "Ada",
        color: "crimson",
        ready: true,
        connected: true,
        spectator: false,
        clue: null,
      },
      "normal",
    );
  }

  it("lets the host add robots and take a robot's color", () => {
    let state = lobby();
    state = applyAction(state, "host", { type: "addRobot" });
    state = applyAction(state, "host", { type: "addRobot" });
    expect(state.seats.map((seat) => seat.nickname)).toEqual(["Ada", "Cogbot", "Boltbot"]);
    expect(state.seats.every((seat) => seat.ready)).toBe(true);
    const robotColor = state.seats[1].color;
    state = applyAction(state, "host", { type: "color", color: robotColor });
    expect(state.seats[0].color).toBe(robotColor);
    expect(new Set(state.seats.map((seat) => seat.color)).size).toBe(3);
    state = applyAction(state, "host", { type: "removeRobot", playerId: "robot-0" });
    expect(state.seats.some((seat) => seat.id === "robot-0")).toBe(false);
    state = applyAction(state, "host", { type: "addRobot" });
    expect(state.seats.map((seat) => seat.nickname)).toContain("Cogbot");
    expect(() => applyAction(state, "host", { type: "start" }, 3)).not.toThrow();
  });

  it("refuses robots from anyone but the host, and a sixth seat", () => {
    let state = lobby();
    state.seats.push({ ...state.seats[0], id: "guest", nickname: "Bea", color: "teal" });
    expect(() => applyAction(state, "guest", { type: "addRobot" })).toThrow(/host/);
    for (let i = 0; i < 3; i++) state = applyAction(state, "host", { type: "addRobot" });
    expect(() => applyAction(state, "host", { type: "addRobot" })).toThrow(/seat/);
  });
});
