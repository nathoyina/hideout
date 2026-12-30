import { clueCatalog, clueYes } from "./clues";
import { randomMap } from "./map";
import { mulberry32, randomSeed, shuffle, type Rng } from "./rng";
import type { BoardMap, Clue, GameMode } from "./types";

export interface Puzzle {
  map: BoardMap;
  habitatId: number;
  clues: Clue[];
  seed: number;
}

function intersect(sets: Set<number>[]): Set<number> {
  if (sets.length === 0) return new Set();
  const [first, ...rest] = sets;
  const out = new Set<number>();
  for (const id of first) {
    if (rest.every((set) => set.has(id))) out.add(id);
  }
  return out;
}

function sameSet(a: Set<number>, b: Set<number>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

/** True when every proper subset of the clue sets still leaves more than one candidate. */
export function subsetsLeaveAmbiguity(sets: Set<number>[]): boolean {
  const n = sets.length;
  const full = (1 << n) - 1;
  for (let mask = 1; mask < full; mask++) {
    const chosen: Set<number>[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) chosen.push(sets[i]);
    if (intersect(chosen).size <= 1) return false;
  }
  return true;
}

export function verifyPuzzle(puzzle: Puzzle): string | null {
  const sets = puzzle.clues.map((clue) => clueYes(puzzle.map, clue));
  const together = intersect(sets);
  if (together.size !== 1 || !together.has(puzzle.habitatId)) {
    return "Clues do not identify exactly one hideout";
  }
  if (!subsetsLeaveAmbiguity(sets)) return "A subset of clues already identifies the hideout";
  const ids = new Set(puzzle.clues.map((c) => c.id));
  if (ids.size !== puzzle.clues.length) return "Duplicate clues";
  for (let i = 0; i < sets.length; i++) {
    if (sets[i].size < 6) return "A clue is too narrow";
    for (let j = i + 1; j < sets.length; j++) {
      if (sameSet(sets[i], sets[j])) return "Two clues mark the same spaces";
    }
  }
  return null;
}

function tryPuzzle(playerCount: number, mode: GameMode, rng: Rng): Puzzle | null {
  const map = randomMap(mode, rng);
  const catalog = clueCatalog(mode);
  const evaluated = catalog.map((clue) => ({ clue, yes: clueYes(map, clue) }));
  const habitatId = Math.floor(rng() * map.hexes.length);
  const usable = evaluated.filter((entry) => entry.yes.has(habitatId) && entry.yes.size >= 6 && entry.yes.size <= 96);
  if (usable.length < playerCount) return null;

  for (let trial = 0; trial < 700; trial++) {
    const picked = shuffle(usable, rng).slice(0, playerCount);
    const sets = picked.map((entry) => entry.yes);
    let duplicate = false;
    for (let i = 0; i < sets.length && !duplicate; i++) {
      for (let j = i + 1; j < sets.length; j++) {
        if (sameSet(sets[i], sets[j])) duplicate = true;
      }
    }
    if (duplicate) continue;
    const together = intersect(sets);
    if (together.size !== 1 || !together.has(habitatId)) continue;
    if (!subsetsLeaveAmbiguity(sets)) continue;
    return {
      map,
      habitatId,
      clues: shuffle(
        picked.map((entry) => entry.clue),
        rng,
      ),
      seed: 0,
    };
  }
  return null;
}

export function generatePuzzle(playerCount: number, mode: GameMode, seed = randomSeed()): Puzzle {
  if (playerCount < 3 || playerCount > 5) throw new Error("Hideout is played with 3 to 5 seekers");
  const rng = mulberry32(seed);
  for (let attempt = 0; attempt < 500; attempt++) {
    const puzzle = tryPuzzle(playerCount, mode, rng);
    if (!puzzle) continue;
    puzzle.seed = seed;
    const problem = verifyPuzzle(puzzle);
    if (!problem) return puzzle;
  }
  throw new Error("Could not generate a unique puzzle");
}
