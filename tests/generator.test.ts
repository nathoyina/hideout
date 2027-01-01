import { describe, expect, it } from "vitest";
import { clueCatalog, clueYes } from "../src/game/clues";
import { generatePuzzle, subsetsLeaveAmbiguity, verifyPuzzle } from "../src/game/generator";
import { MAP_COLS, MAP_ROWS } from "../src/game/map";
import { assertTiles, TILES } from "../src/game/tiles";
import type { GameMode } from "../src/game/types";

function intersectionSize(sets: Set<number>[]): number {
  const [first, ...rest] = sets;
  let n = 0;
  for (const id of first) if (rest.every((set) => set.has(id))) n++;
  return n;
}

describe("tiles", () => {
  it("defines six 6x3 tiles with terrain and territories", () => {
    assertTiles();
    expect(TILES).toHaveLength(6);
  });
});

describe("puzzle generator", () => {
  const cases: { players: number; mode: GameMode; seed: number }[] = [];
  for (const mode of ["normal", "advanced"] as GameMode[]) {
    for (const players of [3, 4, 5]) {
      for (let i = 0; i < 4; i++) cases.push({ players, mode, seed: 1000 + players * 17 + i * 91 + (mode === "advanced" ? 5000 : 0) });
    }
  }

  it.each(cases)("builds a unique $players-player $mode puzzle (seed $seed)", ({ players, mode, seed }) => {
    const puzzle = generatePuzzle(players, mode, seed);
    expect(puzzle.map.hexes).toHaveLength(MAP_COLS * MAP_ROWS);
    expect(verifyPuzzle(puzzle)).toBeNull();
    expect(puzzle.clues).toHaveLength(players);

    const sets = puzzle.clues.map((clue) => clueYes(puzzle.map, clue));
    expect(intersectionSize(sets)).toBe(1);
    expect(sets.every((set) => set.has(puzzle.habitatId))).toBe(true);
    expect(subsetsLeaveAmbiguity(sets)).toBe(true);

    const terrains = new Set(puzzle.map.hexes.map((h) => h.terrain));
    expect(terrains.size).toBe(5);
    expect(puzzle.map.hexes.some((h) => h.territory === "otter")).toBe(true);
    expect(puzzle.map.hexes.some((h) => h.territory === "macaque")).toBe(true);

    const hdbs = puzzle.map.hexes.filter((h) => h.structure?.kind === "hdb");
    const shophouses = puzzle.map.hexes.filter((h) => h.structure?.kind === "shophouse");
    const expected = mode === "advanced" ? 4 : 3;
    expect(hdbs).toHaveLength(expected);
    expect(shophouses).toHaveLength(expected);

    const catalogIds = new Set(clueCatalog(mode).map((c) => c.id));
    for (const clue of puzzle.clues) expect(catalogIds.has(clue.id)).toBe(true);
    if (mode === "normal") expect(puzzle.clues.every((c) => !c.negated)).toBe(true);
  });

  it("can deal a negative clue in advanced mode", () => {
    let sawNegative = false;
    for (let seed = 1; seed <= 40 && !sawNegative; seed++) {
      const puzzle = generatePuzzle(4, "advanced", seed * 13);
      sawNegative = puzzle.clues.some((clue) => clue.negated);
    }
    expect(sawNegative).toBe(true);
  });
});
