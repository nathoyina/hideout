import { offsetToAxial, rotate180 } from "./hex";
import { mulberry32, shuffle, type Rng } from "./rng";
import { TILES, parseTerrain, parseTerritory } from "./tiles";
import {
  ADVANCED_COLORS,
  NORMAL_COLORS,
  type BoardMap,
  type GameMode,
  type Hex,
  type Structure,
  type StructureColor,
  type StructureKind,
} from "./types";

export const MAP_COLS = 12;
export const MAP_ROWS = 9;
export const TILE_COLS = 6;
export const TILE_ROWS = 3;

function cell(tileIndex: number, col: number, row: number, rotation: 0 | 180) {
  const tile = TILES[tileIndex];
  const src = rotation === 180 ? rotate180(col, row, TILE_COLS, TILE_ROWS) : { col, row };
  return {
    terrain: parseTerrain(tile.terrain[src.row][src.col]),
    territory: parseTerritory(tile.territory[src.row][src.col]),
  };
}

export function assembleMap(
  order: number[],
  rotations: (0 | 180)[],
  structures: { hexId: number; structure: Structure }[],
  mode: GameMode,
): BoardMap {
  const hexes: Hex[] = [];
  let id = 0;
  for (let slot = 0; slot < 6; slot++) {
    const slotCol = slot % 2;
    const slotRow = Math.floor(slot / 2);
    for (let row = 0; row < TILE_ROWS; row++) {
      for (let col = 0; col < TILE_COLS; col++) {
        const globalCol = slotCol * TILE_COLS + col;
        const globalRow = slotRow * TILE_ROWS + row;
        const data = cell(order[slot], col, row, rotations[slot]);
        const axial = offsetToAxial(globalCol, globalRow);
        hexes.push({
          id,
          col: globalCol,
          row: globalRow,
          q: axial.q,
          r: axial.r,
          terrain: data.terrain,
          territory: data.territory,
          structure: null,
          tile: TILES[order[slot]].id,
        });
        id++;
      }
    }
  }
  for (const place of structures) {
    const hex = hexes[place.hexId];
    if (!hex || hex.structure) throw new Error("Invalid structure placement");
    hex.structure = place.structure;
  }
  return {
    hexes,
    mode,
    tiles: order.map((tile, slot) => ({ tile: TILES[tile].id, rotation: rotations[slot], slot })),
  };
}

function structureList(mode: GameMode): Structure[] {
  const colors = mode === "advanced" ? ADVANCED_COLORS : NORMAL_COLORS;
  const kinds: StructureKind[] = ["hdb", "shophouse"];
  const list: Structure[] = [];
  for (const kind of kinds) {
    for (const color of colors) list.push({ kind, color });
  }
  return list;
}

export function randomMap(mode: GameMode, rng: Rng): BoardMap {
  const order = shuffle([0, 1, 2, 3, 4, 5], rng);
  const rotations = order.map(() => (rng() < 0.5 ? 0 : 180)) as (0 | 180)[];
  const blank = assembleMap(order, rotations, [], mode);
  const needed = structureList(mode);
  const open = shuffle(
    blank.hexes.map((h) => h.id),
    rng,
  );
  const structures: { hexId: number; structure: Structure }[] = [];
  const used = new Set<number>();
  for (const structure of needed) {
    const hexId = open.find((id) => !used.has(id));
    if (hexId === undefined) throw new Error("No space for structure");
    used.add(hexId);
    structures.push({ hexId, structure });
  }
  return assembleMap(order, rotations, structures, mode);
}

export function colorsFor(mode: GameMode): StructureColor[] {
  return mode === "advanced" ? ADVANCED_COLORS : NORMAL_COLORS;
}

/** Deterministic map for tests. */
export function seededMap(mode: GameMode, seed: number): BoardMap {
  return randomMap(mode, mulberry32(seed));
}
