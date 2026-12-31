import { describe, expect, it } from "vitest";
import { clueHolds, clueYes, describeClue } from "../src/game/clues";
import { applyAction, createLobby, playingSeats, RuleError } from "../src/game/engine";
import { viewFor, assertPrivate } from "../src/game/view";
import type { GameState, Seat } from "../src/game/types";

function seat(id: string, name: string, color: Seat["color"]): Seat {
  return {
    id,
    tokenHash: `hash-${id}`,
    nickname: name,
    color,
    ready: false,
    connected: true,
    spectator: false,
    clue: null,
  };
}

function lobbyWith(count: number): GameState {
  const colors: Seat["color"][] = ["crimson", "teal", "gold", "violet", "slate"];
  let state = createLobby("TEST", seat("p0", "Ada", colors[0]), "normal");
  for (let i = 1; i < count; i++) {
    state.seats.push(seat(`p${i}`, `P${i}`, colors[i]));
  }
  return state;
}

function readyAll(state: GameState): GameState {
  let next = state;
  for (const player of playingSeats(next)) {
    next = applyAction(next, player.id, { type: "ready", ready: true });
  }
  return next;
}

function startGame(count = 3, seed = 42): GameState {
  return applyAction(readyAll(lobbyWith(count)), "p0", { type: "start" }, seed);
}

function legalCube(state: GameState, playerId: string): number {
  const seat = state.seats.find((s) => s.id === playerId)!;
  for (const hex of state.map!.hexes) {
    if (state.cubes[hex.id]) continue;
    if (state.discs[hex.id]?.includes(playerId)) continue;
    if (!clueHolds(state.map!, seat.clue!, hex.id)) return hex.id;
  }
  throw new Error("no legal cube");
}

function finishSetup(state: GameState): GameState {
  let next = state;
  while (next.phase === "setup") {
    const actor = playingSeats(next)[next.turnIndex];
    next = applyAction(next, actor.id, { type: "setupCube", hexId: legalCube(next, actor.id) });
  }
  return next;
}

describe("rules engine", () => {
  it("names structure colours with plain colour words", () => {
    expect(
      describeClue({
        id: "near3-ivory",
        negated: false,
        kind: "nearStructureColor",
        structureColor: "ivory",
      }),
    ).toBe("The hideout is within three spaces of a white structure.");
  });

  it("rejects a start until three players are ready", () => {
    const state = lobbyWith(2);
    expect(() => applyAction(state, "p0", { type: "start" }, 1)).toThrow(RuleError);
  });

  it("deals private clues and hides them from other views", () => {
    const state = startGame(3, 7);
    expect(state.phase).toBe("setup");
    expect(state.habitatId).not.toBeNull();
    const view = viewFor(state, "p0");
    expect(view.you.clueText).toBeTruthy();
    expect(view.reveal).toBeNull();
    assertPrivate(view, state, "p0");
    const other = viewFor(state, "p1");
    expect(other.you.clue?.id).not.toBe(view.you.clue?.id);
    expect(JSON.stringify(other)).not.toContain(state.seats[0].clue!.id);
  });

  it("requires opening cubes on spaces the clue rules out", () => {
    const state = startGame(3, 11);
    const actor = playingSeats(state)[0];
    const yes = [...clueYes(state.map!, actor.clue!)][0];
    expect(() => applyAction(state, actor.id, { type: "setupCube", hexId: yes })).toThrow(/rules|allows/);
    const no = legalCube(state, actor.id);
    const next = applyAction(state, actor.id, { type: "setupCube", hexId: no });
    expect(next.cubes[no]).toBe(actor.id);
  });

  it("answers a question from the asked clue and demands a penalty cube", () => {
    let state = finishSetup(startGame(3, 19));
    const asker = playingSeats(state)[state.turnIndex];
    const target = playingSeats(state).find((s) => s.id !== asker.id)!;
    const noHex = state.map!.hexes.find(
      (hex) => !state.cubes[hex.id] && !clueHolds(state.map!, target.clue!, hex.id),
    )!;
    state = applyAction(state, asker.id, { type: "question", hexId: noHex.id, targetId: target.id });
    expect(state.cubes[noHex.id]).toBe(target.id);
    expect(state.phase).toBe("penalty");
    expect(state.penaltyPlayerId).toBe(asker.id);
    const penalty = legalCube(state, asker.id);
    state = applyAction(state, asker.id, { type: "penaltyCube", hexId: penalty });
    expect(state.phase).toBe("play");
    expect(state.cubes[penalty]).toBe(asker.id);
  });

  it("places a disc when the asked clue allows the space", () => {
    let state = finishSetup(startGame(3, 23));
    const asker = playingSeats(state)[state.turnIndex];
    const target = playingSeats(state).find((s) => s.id !== asker.id)!;
    const yesHex = state.map!.hexes.find(
      (hex) => !state.cubes[hex.id] && clueHolds(state.map!, target.clue!, hex.id),
    )!;
    state = applyAction(state, asker.id, { type: "question", hexId: yesHex.id, targetId: target.id });
    expect(state.discs[yesHex.id]).toContain(target.id);
    expect(state.phase).toBe("play");
  });

  it("refuses a search on a space the searcher's clue rules out", () => {
    const state = finishSetup(startGame(3, 29));
    const actor = playingSeats(state)[state.turnIndex];
    const noHex = state.map!.hexes.find(
      (hex) => !state.cubes[hex.id] && !clueHolds(state.map!, actor.clue!, hex.id),
    )!;
    expect(() => applyAction(state, actor.id, { type: "search", hexId: noHex.id })).toThrow(/clue/);
  });

  it("stops a search at the first cube", () => {
    let state = finishSetup(startGame(3, 31));
    const actor = playingSeats(state)[state.turnIndex];
    const seats = playingSeats(state);
    const start = seats.findIndex((s) => s.id === actor.id);
    const nextPlayer = seats[(start + 1) % seats.length];
    const hex = state.map!.hexes.find(
      (h) =>
        !state.cubes[h.id] &&
        clueHolds(state.map!, actor.clue!, h.id) &&
        !clueHolds(state.map!, nextPlayer.clue!, h.id),
    );
    expect(hex).toBeTruthy();
    state = applyAction(state, actor.id, { type: "search", hexId: hex!.id });
    expect(state.cubes[hex!.id]).toBe(nextPlayer.id);
    expect(state.phase).toBe("penalty");
    const later = seats[(start + 2) % seats.length];
    expect(state.discs[hex!.id] ?? []).not.toContain(later.id);
  });

  it("wins when a search of the hideout draws only discs", () => {
    let state = finishSetup(startGame(3, 37));
    const habitat = state.habitatId!;
    // Clear any cube that landed on the hideout during setup by restarting if needed.
    if (state.cubes[habitat] !== undefined) {
      state = finishSetup(startGame(3, 38));
    }
    const hideout = state.habitatId!;
    expect(state.cubes[hideout]).toBeUndefined();
    // Advance until a player whose clue allows the hideout is up. Every clue allows it.
    const actor = playingSeats(state)[state.turnIndex];
    state = applyAction(state, actor.id, { type: "search", hexId: hideout });
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBe(actor.id);
    const view = viewFor(state, "p1");
    expect(view.reveal?.habitatId).toBe(hideout);
    expect(view.reveal?.clues).toHaveLength(3);
  });

  it("lets a seeker return a finished room to the lobby for another search", () => {
    let state = finishSetup(startGame(3, 37));
    if (state.cubes[state.habitatId!] !== undefined) state = finishSetup(startGame(3, 38));
    const hideout = state.habitatId!;
    const actor = playingSeats(state)[state.turnIndex];
    state = applyAction(state, actor.id, { type: "search", hexId: hideout });
    expect(state.phase).toBe("finished");
    state.seats.push({
      id: "watch",
      tokenHash: "hash-watch",
      nickname: "Dee",
      color: "slate",
      ready: false,
      connected: true,
      spectator: true,
      clue: null,
    });
    expect(() => applyAction(state, "watch", { type: "rematch" })).toThrow(/Spectators/);
    expect(() => applyAction(lobbyWith(3), "p0", { type: "rematch" })).toThrow(/still going/);
    state = applyAction(state, "p1", { type: "rematch" });
    expect(state.phase).toBe("lobby");
    expect(state.map).toBeNull();
    expect(state.habitatId).toBeNull();
    expect(state.winnerId).toBeNull();
    expect(state.cubes).toEqual({});
    expect(state.discs).toEqual({});
    expect(state.seats.map((seat) => seat.nickname)).toEqual(["Ada", "P1", "P2", "Dee"]);
    expect(state.seats.filter((seat) => !seat.spectator).every((seat) => seat.clue === null && !seat.ready)).toBe(true);
    expect(state.seats.find((seat) => seat.id === "watch")?.spectator).toBe(true);
    const lobbyView = viewFor(state, "p1");
    expect(lobbyView.reveal).toBeNull();
    expect(lobbyView.you.clue).toBeNull();
    expect(lobbyView.map).toBeNull();
    state = applyAction(readyAll(state), "p0", { type: "start" }, 99);
    expect(state.phase).toBe("setup");
    expect(state.habitatId).not.toBeNull();
    const nextClues = state.seats.filter((seat) => !seat.spectator).map((seat) => seat.clue!.id);
    expect(nextClues).toHaveLength(3);
    expect(viewFor(state, "p0").reveal).toBeNull();
    assertPrivate(viewFor(state, "p0"), state, "p0");
  });

  it("blocks questions and searches on a cubed space", () => {
    const state = finishSetup(startGame(3, 41));
    const cubed = Number(Object.keys(state.cubes)[0]);
    const actor = playingSeats(state)[state.turnIndex];
    const target = playingSeats(state).find((s) => s.id !== actor.id)!;
    expect(() => applyAction(state, actor.id, { type: "question", hexId: cubed, targetId: target.id })).toThrow(/cube/);
    expect(() => applyAction(state, actor.id, { type: "search", hexId: cubed })).toThrow(/cube/);
  });
});
