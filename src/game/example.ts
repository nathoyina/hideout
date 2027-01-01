import { clueHolds } from "./clues";
import { assembleMap } from "./map";
import type { Clue, PlayerColorId } from "./types";

export const EXAMPLE_HABITAT = 63;

export const EXAMPLE_CLUES: Clue[] = [
  { id: "pair-reservoir-hill", negated: false, kind: "terrainPair", terrains: ["reservoir", "hill"] },
  { id: "near3-tide", negated: false, kind: "nearStructureColor", structureColor: "tide" },
  { id: "near2-hdb", negated: false, kind: "nearStructureKind", structureKind: "hdb" },
];

export const EXAMPLE_PLAYERS: { id: string; color: PlayerColorId }[] = [
  { id: "example-1", color: "crimson" },
  { id: "example-2", color: "teal" },
  { id: "example-3", color: "gold" },
];

/** A fixed, solvable puzzle. Generating one takes too long for the home page. */
export const EXAMPLE_MAP = assembleMap(
  [2, 1, 5, 0, 4, 3],
  [180, 0, 180, 180, 0, 180],
  [
    { hexId: 7, structure: { kind: "hdb", color: "tide" } },
    { hexId: 45, structure: { kind: "shophouse", color: "ivory" } },
    { hexId: 54, structure: { kind: "shophouse", color: "tide" } },
    { hexId: 59, structure: { kind: "hdb", color: "ivory" } },
    { hexId: 65, structure: { kind: "hdb", color: "moss" } },
    { hexId: 77, structure: { kind: "shophouse", color: "moss" } },
  ],
  "normal",
);

/** Seeker number and space, in the order played. The clue decides whether each one is a disc or a cube. */
export const EXAMPLE_ANSWERS: [seeker: number, hexId: number][] = [
  [0, 36],
  [1, 72],
  [2, 91],
  [0, 82],
  [1, 94],
  [2, 20],
  [1, 2],
  [0, 40],
  [2, 51],
  [1, 28],
  [0, 46],
  [1, 46],
  [1, 8],
  [2, 8],
  [0, 89],
  [2, 70],
  [0, 32],
  [0, 68],
  [1, 68],
];

export const EXAMPLE_CUBES: Record<number, string> = {};
export const EXAMPLE_DISCS: Record<number, string[]> = {};
for (const [seeker, hexId] of EXAMPLE_ANSWERS) {
  const { id } = EXAMPLE_PLAYERS[seeker];
  if (clueHolds(EXAMPLE_MAP, EXAMPLE_CLUES[seeker], hexId)) (EXAMPLE_DISCS[hexId] ??= []).push(id);
  else EXAMPLE_CUBES[hexId] = id;
}
