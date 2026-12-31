import { clueCatalog, clueYes } from "./clues";
import { pick, type Rng } from "./rng";
import type { ClientAction, PlayerView } from "./types";

/** How sure a robot must be of a space before it searches there. */
const SEARCH_AT = 0.6;
/** What a robot notices. It overlooks many pieces and often asks casually, so people can keep up. */
const ATTENTION = 0.6;
const CASUAL = 0.75;

/** The items that share the highest score. */
function best<T>(items: T[], score: (item: T) => number): T[] {
  let top = -Infinity;
  let kept: T[] = [];
  for (const item of items) {
    const value = score(item);
    if (value > top + 1e-9) {
      top = value;
      kept = [item];
    } else if (value > top - 1e-9) kept.push(item);
  }
  return kept;
}

/** How much a yes/no answer tells you when "yes" has this chance. */
function surprise(chance: number): number {
  if (chance <= 0 || chance >= 1) return 0;
  return -(chance * Math.log2(chance) + (1 - chance) * Math.log2(1 - chance));
}

/**
 * Picks a robot's move, or null when it is not that robot's turn.
 * It takes the same view a person in that seat gets, so a robot knows its own clue and the pieces on the map.
 */
export function robotMove(view: PlayerView, rng: Rng = Math.random): ClientAction | null {
  const { map, cubes, discs, you } = view;
  if (!map || !you.clue || view.turnPlayerId !== you.id) return null;
  const hexIds = map.hexes.map((hex) => hex.id);
  const catalog = clueCatalog(view.mode).map((clue) => ({ id: clue.id, yes: clueYes(map, clue) }));
  const mine = clueYes(map, you.clue);

  /** The clues a player could hold, judging by their pieces. */
  const possibleClues = (playerId: string, attention = 1) => {
    const noticed = hexIds.filter(
      (id) => (cubes[id] === playerId || discs[id]?.includes(playerId)) && rng() < attention,
    );
    return catalog.filter(({ yes }) => noticed.every((id) => yes.has(id) === (cubes[id] !== playerId)));
  };

  const open = hexIds.filter((id) => cubes[id] === undefined);
  const undiscovered = (id: number) => !discs[id]?.includes(you.id);

  if (view.phase === "setup" || view.phase === "penalty") {
    const mineToOthers = possibleClues(you.id);
    const legal = open.filter((id) => !mine.has(id));
    if (legal.length === 0) return null;
    // Give away as little as possible: leave the most clues others could still suspect.
    const hexId = pick(best(legal, (id) => mineToOthers.filter(({ yes }) => !yes.has(id)).length), rng);
    return { type: view.phase === "setup" ? "setupCube" : "penaltyCube", hexId };
  }
  if (view.phase !== "play") return null;

  const others = view.players
    .filter((player) => !player.spectator && player.id !== you.id)
    .map((player) => {
      const noticed = possibleClues(player.id, ATTENTION).filter((clue) => clue.id !== you.clue!.id);
      // Overlooking too much can rule out every clue. Then the robot falls back on all of them.
      const clues = noticed.length > 0 ? noticed : catalog;
      return { id: player.id, chance: hexIds.map((id) => clues.filter(({ yes }) => yes.has(id)).length / clues.length) };
    });
  const weight = hexIds.map((id) =>
    mine.has(id) && cubes[id] === undefined ? others.reduce((product, other) => product * other.chance[id], 1) : 0,
  );
  const total = weight.reduce((sum, value) => sum + value, 0);

  const askable = others.flatMap((other) =>
    open
      .filter((id) => !discs[id]?.includes(other.id))
      .map((hexId) => ({ targetId: other.id, hexId, chance: other.chance[hexId] })),
  );
  const questions = askable.filter((q) => surprise(q.chance) > 0);
  const likely = open.filter((id) => mine.has(id));
  const search = (hexId: number): ClientAction | null => {
    if (undiscovered(hexId)) return { type: "search", hexId };
    const spare = open.filter((id) => id !== hexId && mine.has(id) && undiscovered(id));
    return spare.length > 0 ? { type: "search", hexId, discHexId: pick(spare, rng) } : null;
  };
  if (likely.length > 0 && (questions.length === 0 || Math.max(...likely.map((id) => weight[id])) / total >= SEARCH_AT)) {
    const move = search(pick(best(likely, (id) => weight[id]), rng));
    if (move) return move;
  }
  if (questions.length > 0) {
    const likeliest = Math.max(...weight, 1e-9);
    const question =
      rng() < CASUAL
        ? pick(questions, rng)
        : pick(
            best(questions, (q) => surprise(q.chance) * (1 + weight[q.hexId] / likeliest)),
            rng,
          );
    return { type: "question", targetId: question.targetId, hexId: question.hexId };
  }
  // Nothing left worth asking: search the open space the robot's own clue finds most believable.
  const mineOpen = open.filter((id) => mine.has(id));
  const hexId = best(mineOpen, (id) => weight[id])[0];
  if (hexId === undefined) return null;
  if (undiscovered(hexId)) return { type: "search", hexId };
  const discHexId = open.find((id) => id !== hexId && undiscovered(id));
  return discHexId === undefined ? null : { type: "search", hexId, discHexId };
}
