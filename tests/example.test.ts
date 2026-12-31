import { describe, expect, it } from "vitest";
import {
  EXAMPLE_ANSWERS,
  EXAMPLE_CLUES,
  EXAMPLE_CUBES,
  EXAMPLE_DISCS,
  EXAMPLE_HABITAT,
  EXAMPLE_MAP,
} from "../src/game/example";
import { verifyPuzzle } from "../src/game/generator";

describe("home page example", () => {
  it("is a real, solvable puzzle", () => {
    expect(verifyPuzzle({ map: EXAMPLE_MAP, habitatId: EXAMPLE_HABITAT, clues: EXAMPLE_CLUES, seed: 0 })).toBeNull();
  });

  it("shows a position the rules allow", () => {
    const cubed = new Set<number>();
    for (const [, hexId] of EXAMPLE_ANSWERS) {
      expect(cubed.has(hexId), `space ${hexId} already has a cube`).toBe(false);
      if (EXAMPLE_CUBES[hexId]) cubed.add(hexId);
    }
    expect(cubed.size).toBeGreaterThan(5);
    expect(Object.keys(EXAMPLE_DISCS).length).toBeGreaterThan(5);
    expect(EXAMPLE_CUBES[EXAMPLE_HABITAT]).toBeUndefined();
  });
});
