import { describeClue } from "./clues";
import { playingSeats } from "./engine";
import type { GameState, PlayerView } from "./types";

export function viewFor(state: GameState, playerId: string): PlayerView {
  const you = state.seats.find((s) => s.id === playerId);
  if (!you) throw new Error("Unknown player");
  const players = playingSeats(state);
  const turnPlayerId =
    state.phase === "setup" || state.phase === "play" ? (players[state.turnIndex]?.id ?? null) : state.penaltyPlayerId;
  const finished = state.phase === "finished" && state.habitatId !== null && state.map;
  return {
    code: state.code,
    version: state.version,
    mode: state.mode,
    phase: state.phase,
    you: {
      id: you.id,
      nickname: you.nickname,
      spectator: you.spectator,
      clueText: you.clue && state.phase !== "lobby" ? describeClue(you.clue) : null,
      clue: you.clue && state.phase !== "lobby" ? you.clue : null,
    },
    players: state.seats.map((seat) => ({
      id: seat.id,
      nickname: seat.nickname,
      color: seat.color,
      ready: seat.ready,
      connected: seat.connected,
      spectator: seat.spectator,
      robot: seat.robot === true,
      isHost: seat.id === state.hostId,
    })),
    map: state.map,
    startSeat: state.startSeat,
    turnPlayerId,
    setupPlaced: state.setupPlaced,
    setupNeeded: players.length * 2,
    cubes: state.cubes,
    discs: state.discs,
    penaltyPlayerId: state.penaltyPlayerId,
    winnerId: state.winnerId,
    log: state.log,
    reveal: finished
      ? {
          habitatId: state.habitatId!,
          clues: players.map((seat) => ({
            playerId: seat.id,
            nickname: seat.nickname,
            clueText: seat.clue ? describeClue(seat.clue) : "",
          })),
        }
      : null,
  };
}

/** Strip anything a client must never see. Used by tests. */
export function assertPrivate(view: PlayerView, state: GameState, playerId: string) {
  const json = JSON.stringify(view);
  if (state.phase !== "finished" && state.habitatId !== null && json.includes(`"habitatId":${state.habitatId}`)) {
    throw new Error("Habitat leaked");
  }
  for (const seat of state.seats) {
    if (seat.id === playerId || !seat.clue || state.phase === "finished") continue;
    if (json.includes(seat.clue.id)) throw new Error("Another clue leaked");
  }
  if (json.includes("tokenHash")) throw new Error("Token leaked");
}
