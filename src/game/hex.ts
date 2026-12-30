import type { Hex } from "./types";

/** Odd-r offset neighbors: even rows and odd rows. */
const EVEN_NEIGHBORS: [number, number][] = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];
const ODD_NEIGHBORS: [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1],
];

export function offsetToAxial(col: number, row: number): { q: number; r: number } {
  const q = col - (row - (row & 1)) / 2;
  return { q, r: row };
}

export function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function neighborsOf(hex: Hex, byKey: Map<string, Hex>): Hex[] {
  const deltas = hex.row % 2 === 0 ? EVEN_NEIGHBORS : ODD_NEIGHBORS;
  const out: Hex[] = [];
  for (const [dc, dr] of deltas) {
    const found = byKey.get(`${hex.col + dc},${hex.row + dr}`);
    if (found) out.push(found);
  }
  return out;
}

export function indexByKey(hexes: Hex[]): Map<string, Hex> {
  const map = new Map<string, Hex>();
  for (const hex of hexes) map.set(`${hex.col},${hex.row}`, hex);
  return map;
}

/** Hexes within `range` steps of any hex matching `predicate`, including the matches themselves. */
export function withinRange(hexes: Hex[], range: number, predicate: (hex: Hex) => boolean): Set<number> {
  const byKey = indexByKey(hexes);
  const sources = hexes.filter(predicate);
  const seen = new Set<number>();
  let frontier = sources;
  for (const hex of sources) seen.add(hex.id);
  for (let step = 0; step < range; step++) {
    const next: Hex[] = [];
    for (const hex of frontier) {
      for (const n of neighborsOf(hex, byKey)) {
        if (!seen.has(n.id)) {
          seen.add(n.id);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return seen;
}

export function rotate180(col: number, row: number, cols: number, rows: number): { col: number; row: number } {
  return { col: cols - 1 - col, row: rows - 1 - row };
}
