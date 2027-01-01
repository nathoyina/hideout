import { clueHolds, describeClue, terrainName } from "./clues";
import { generatePuzzle } from "./generator";
import type { ClientAction, GameMode, GameState, PlayerColorId, Seat } from "./types";
import { PLAYER_COLORS } from "./types";

export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleError";
  }
}

const MAX_SEATS = 5;
const ROBOT_NAMES = ["Cogbot", "Boltbot", "Gearbot", "Sparkbot"];

export function playingSeats(state: GameState): Seat[] {
  return state.seats.filter((seat) => !seat.spectator);
}

function seatById(state: GameState, id: string): Seat {
  const seat = state.seats.find((s) => s.id === id);
  if (!seat) throw new RuleError("You are not in this room");
  return seat;
}

function requireMap(state: GameState) {
  if (!state.map) throw new RuleError("The map is not ready");
  return state.map;
}

function log(state: GameState, text: string) {
  state.log.push({ id: state.nextLogId++, text });
  if (state.log.length > 80) state.log.splice(0, state.log.length - 80);
}

function playerName(state: GameState, id: string): string {
  return state.seats.find((s) => s.id === id)?.nickname ?? "Someone";
}

function hexLabel(state: GameState, hexId: number): string {
  const hex = state.map?.hexes[hexId];
  if (!hex) return "a space";
  return `${terrainName(hex.terrain)} space`;
}

function hasCube(state: GameState, hexId: number): boolean {
  return state.cubes[hexId] !== undefined;
}

function discsOn(state: GameState, hexId: number): string[] {
  return state.discs[hexId] ?? [];
}

function ownsPiece(state: GameState, playerId: string, hexId: number): boolean {
  if (state.cubes[hexId] === playerId) return true;
  return discsOn(state, hexId).includes(playerId);
}

function clueOf(state: GameState, playerId: string) {
  const seat = seatById(state, playerId);
  if (!seat.clue) throw new RuleError("No clue has been dealt");
  return seat.clue;
}

function assertOpenHex(state: GameState, hexId: number) {
  const map = requireMap(state);
  if (!Number.isInteger(hexId) || hexId < 0 || hexId >= map.hexes.length) {
    throw new RuleError("That space is not on the map");
  }
  if (hasCube(state, hexId)) throw new RuleError("A cube already marks that space");
}

function placeDisc(state: GameState, playerId: string, hexId: number) {
  assertOpenHex(state, hexId);
  if (ownsPiece(state, playerId, hexId)) throw new RuleError("You already have a piece on that space");
  const map = requireMap(state);
  if (!clueHolds(map, clueOf(state, playerId), hexId)) {
    throw new RuleError("Your clue rules that space out");
  }
  state.discs[hexId] = [...discsOn(state, hexId), playerId];
}

function placeCube(state: GameState, playerId: string, hexId: number) {
  assertOpenHex(state, hexId);
  if (ownsPiece(state, playerId, hexId)) throw new RuleError("You already have a piece on that space");
  const map = requireMap(state);
  if (clueHolds(map, clueOf(state, playerId), hexId)) {
    throw new RuleError("Your clue still allows that space");
  }
  state.cubes[hexId] = playerId;
}

function currentPlayerId(state: GameState): string {
  const seats = playingSeats(state);
  const seat = seats[state.turnIndex];
  if (!seat) throw new RuleError("No active player");
  return seat.id;
}

function advanceTurn(state: GameState) {
  const seats = playingSeats(state);
  state.turnIndex = (state.turnIndex + 1) % seats.length;
}

function answer(state: GameState, playerId: string, hexId: number): "disc" | "cube" | "skip" {
  if (discsOn(state, hexId).includes(playerId)) return "skip";
  const map = requireMap(state);
  if (clueHolds(map, clueOf(state, playerId), hexId)) {
    placeDisc(state, playerId, hexId);
    return "disc";
  }
  placeCube(state, playerId, hexId);
  return "cube";
}

export function freeColor(state: GameState): PlayerColorId {
  const taken = new Set(playingSeats(state).map((seat) => seat.color));
  return PLAYER_COLORS.find((color) => !taken.has(color.id))?.id ?? "slate";
}

export function addRobot(state: GameState) {
  if (playingSeats(state).length >= MAX_SEATS) throw new RuleError("Every seat is taken");
  const number = ROBOT_NAMES.findIndex((_, i) => !state.seats.some((seat) => seat.id === `robot-${i}`));
  if (number < 0) throw new RuleError("Every robot is already here");
  state.seats.push({
    id: `robot-${number}`,
    // No token hashes to this, so nobody can sit in for a robot.
    tokenHash: "robot",
    nickname: ROBOT_NAMES[number],
    color: freeColor(state),
    ready: true,
    connected: true,
    spectator: false,
    robot: true,
    clue: null,
  });
}

/** The robot that has to move now, if any. */
export function robotUp(state: GameState): Seat | null {
  if (state.phase !== "setup" && state.phase !== "play" && state.phase !== "penalty") return null;
  const id = state.phase === "penalty" ? state.penaltyPlayerId : currentPlayerId(state);
  return state.seats.find((seat) => seat.id === id && seat.robot) ?? null;
}

export function createLobby(code: string, host: Seat, mode: GameMode): GameState {
  return {
    code,
    version: 1,
    hostId: host.id,
    mode,
    phase: "lobby",
    seats: [host],
    map: null,
    habitatId: null,
    startSeat: 0,
    turnIndex: 0,
    setupPlaced: 0,
    cubes: {},
    discs: {},
    penaltyPlayerId: null,
    winnerId: null,
    log: [],
    nextLogId: 1,
    createdAt: Date.now(),
  };
}

export function applyAction(state: GameState, playerId: string, action: ClientAction, seed?: number): GameState {
  const next = structuredClone(state);
  const actor = seatById(next, playerId);

  if (action.type === "ready") {
    if (next.phase !== "lobby") throw new RuleError("The game has already started");
    if (actor.spectator) throw new RuleError("Spectators do not ready up");
    actor.ready = action.ready;
    return next;
  }

  if (action.type === "mode") {
    if (next.phase !== "lobby") throw new RuleError("The game has already started");
    if (actor.id !== next.hostId) throw new RuleError("Only the host can change the mode");
    if (action.mode !== "normal" && action.mode !== "advanced") throw new RuleError("Unknown mode");
    next.mode = action.mode;
    return next;
  }

  if (action.type === "color") {
    if (next.phase !== "lobby") throw new RuleError("Colors are locked once the search begins");
    if (actor.spectator) throw new RuleError("Spectators have no color");
    if (!PLAYER_COLORS.some((c) => c.id === action.color)) throw new RuleError("Unknown color");
    const holder = next.seats.find((s) => !s.spectator && s.id !== actor.id && s.color === action.color);
    if (holder && !holder.robot) throw new RuleError("That color is taken");
    if (holder) holder.color = actor.color;
    actor.color = action.color as PlayerColorId;
    return next;
  }

  if (action.type === "addRobot" || action.type === "removeRobot") {
    if (next.phase !== "lobby") throw new RuleError("The game has already started");
    if (actor.id !== next.hostId) throw new RuleError("Only the host can add or remove robots");
    if (action.type === "addRobot") addRobot(next);
    else next.seats = next.seats.filter((seat) => !(seat.robot && seat.id === action.playerId));
    return next;
  }

  if (action.type === "rematch") {
    if (next.phase !== "finished") throw new RuleError("The search is still going");
    if (actor.spectator) throw new RuleError("Spectators cannot start another search");
    next.phase = "lobby";
    next.map = null;
    next.habitatId = null;
    next.startSeat = 0;
    next.turnIndex = 0;
    next.setupPlaced = 0;
    next.cubes = {};
    next.discs = {};
    next.penaltyPlayerId = null;
    next.winnerId = null;
    next.log = [];
    next.nextLogId = 1;
    for (const seat of next.seats) {
      seat.clue = null;
      seat.ready = seat.robot === true;
    }
    log(next, "The room is ready for another search.");
    return next;
  }

  if (action.type === "start") {
    if (next.phase !== "lobby") throw new RuleError("The game has already started");
    if (actor.id !== next.hostId) throw new RuleError("Only the host can start");
    const players = playingSeats(next);
    if (players.length < 3 || players.length > MAX_SEATS) throw new RuleError("Need 3 to 5 players");
    if (players.some((p) => !p.ready)) throw new RuleError("Every player must be ready");
    const puzzle = generatePuzzle(players.length, next.mode, seed);
    next.map = puzzle.map;
    next.habitatId = puzzle.habitatId;
    players.forEach((player, index) => {
      player.clue = puzzle.clues[index];
      player.ready = true;
    });
    next.startSeat = 0;
    next.turnIndex = 0;
    next.setupPlaced = 0;
    next.phase = "setup";
    next.cubes = {};
    next.discs = {};
    log(next, `The search begins in ${next.mode} mode. Each seeker places two cubes.`);
    return next;
  }

  if (action.type === "setupCube") {
    if (next.phase !== "setup") throw new RuleError("Opening cubes are already placed");
    if (actor.spectator) throw new RuleError("Spectators cannot place pieces");
    if (currentPlayerId(next) !== actor.id) throw new RuleError("It is not your turn to place a cube");
    placeCube(next, actor.id, action.hexId);
    log(next, `${actor.nickname} placed an opening cube on a ${hexLabel(next, action.hexId)}.`);
    next.setupPlaced += 1;
    const players = playingSeats(next);
    if (next.setupPlaced >= players.length * 2) {
      next.phase = "play";
      next.turnIndex = next.startSeat;
      log(next, `${playerName(next, currentPlayerId(next))} takes the first turn.`);
    } else {
      advanceTurn(next);
    }
    return next;
  }

  if (action.type === "question") {
    if (next.phase !== "play") throw new RuleError("You cannot ask right now");
    if (currentPlayerId(next) !== actor.id) throw new RuleError("It is not your turn");
    if (action.targetId === actor.id) throw new RuleError("Ask another player");
    const target = seatById(next, action.targetId);
    if (target.spectator) throw new RuleError("Spectators cannot be asked");
    assertOpenHex(next, action.hexId);
    if (discsOn(next, action.hexId).includes(target.id)) {
      throw new RuleError("That player already marked this space");
    }
    const result = answer(next, target.id, action.hexId);
    if (result === "disc") {
      log(next, `${actor.nickname} asked ${target.nickname} about a ${hexLabel(next, action.hexId)}. ${target.nickname} placed a disc.`);
      advanceTurn(next);
    } else {
      log(next, `${actor.nickname} asked ${target.nickname} about a ${hexLabel(next, action.hexId)}. ${target.nickname} placed a cube.`);
      next.phase = "penalty";
      next.penaltyPlayerId = actor.id;
    }
    return next;
  }

  if (action.type === "search") {
    if (next.phase !== "play") throw new RuleError("You cannot search right now");
    if (currentPlayerId(next) !== actor.id) throw new RuleError("It is not your turn");
    assertOpenHex(next, action.hexId);
    const map = requireMap(next);
    if (!clueHolds(map, clueOf(next, actor.id), action.hexId)) {
      throw new RuleError("You can only search a space your clue allows");
    }
    const already = discsOn(next, action.hexId).includes(actor.id);
    if (already) {
      if (action.discHexId === undefined) throw new RuleError("Place your disc on a different space");
      if (action.discHexId === action.hexId) throw new RuleError("Place your disc on a different space");
      placeDisc(next, actor.id, action.discHexId);
    } else {
      placeDisc(next, actor.id, action.hexId);
    }
    log(next, `${actor.nickname} searched a ${hexLabel(next, action.hexId)}.`);

    const seats = playingSeats(next);
    const start = seats.findIndex((s) => s.id === actor.id);
    let failed = false;
    for (let step = 1; step < seats.length; step++) {
      const other = seats[(start + step) % seats.length];
      const result = answer(next, other.id, action.hexId);
      if (result === "skip") {
        log(next, `${other.nickname} already had a disc there.`);
        continue;
      }
      if (result === "disc") {
        log(next, `${other.nickname} placed a disc.`);
        continue;
      }
      log(next, `${other.nickname} placed a cube. The search stops.`);
      failed = true;
      break;
    }

    if (!failed) {
      next.phase = "finished";
      next.winnerId = actor.id;
      log(next, `${actor.nickname} found the hideout.`);
      return next;
    }
    next.phase = "penalty";
    next.penaltyPlayerId = actor.id;
    return next;
  }

  if (action.type === "penaltyCube") {
    if (next.phase !== "penalty") throw new RuleError("No cube is owed");
    if (next.penaltyPlayerId !== actor.id) throw new RuleError("Another player must place the cube");
    placeCube(next, actor.id, action.hexId);
    log(next, `${actor.nickname} placed a cube on a ${hexLabel(next, action.hexId)}.`);
    next.penaltyPlayerId = null;
    next.phase = "play";
    advanceTurn(next);
    return next;
  }

  throw new RuleError("Unknown action");
}

export function clueTextFor(state: GameState, playerId: string): string | null {
  const seat = state.seats.find((s) => s.id === playerId);
  if (!seat?.clue || state.phase === "lobby") return null;
  return describeClue(seat.clue);
}
