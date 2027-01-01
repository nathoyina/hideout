import { PerspectiveCamera, Vector3 } from "three";
import type { Hex, Terrain } from "@/game/types";

/** Corner radius of one hex. Every other size in the scene is relative to it. */
export const HEX_RADIUS = 1;
export const FIELD_OF_VIEW = 32;
export const TOP_TILT = 0.01;

export const TERRAIN_HEIGHT: Record<Terrain, number> = {
  reservoir: 0.2,
  mangrove: 0.28,
  coast: 0.34,
  rainforest: 0.42,
  hill: 0.5,
};

type Cell = Pick<Hex, "col" | "row">;

function cell(hex: Cell) {
  return { x: Math.sqrt(3) * (hex.col + 0.5 * (hex.row & 1)), z: 1.5 * hex.row };
}

/** Maps each hex to its spot on the table, with the whole board centered on the origin. */
export function layoutHexes(hexes: Cell[]): { x: number; z: number }[] {
  const cells = hexes.map(cell);
  const xs = cells.map((c) => c.x);
  const zs = cells.map((c) => c.z);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const midZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  return cells.map((c) => ({ x: c.x - midX, z: c.z - midZ }));
}

/** Tall, narrow boards read better from higher up. */
export function defaultTilt(aspect: number): number {
  return aspect < 1.2 ? 0.45 : aspect < 1.7 ? 0.62 : 0.78;
}

/** Finds the closest camera spot, at this tilt from vertical, that shows every hex. */
export function frameBoard(spots: { x: number; z: number }[], aspect: number, tilt: number) {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, aspect, 0.1, 500);
  const target = new Vector3();
  const points: Vector3[] = [];
  for (const spot of spots) {
    for (const dx of [-0.9, 0.9]) {
      for (const dz of [-1, 1]) {
        points.push(new Vector3(spot.x + dx, 0, spot.z + dz), new Vector3(spot.x + dx, 1.1, spot.z + dz));
      }
    }
  }
  const halfTan = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  let distance = 40;
  const projected = new Vector3();
  for (let pass = 0; pass < 30; pass++) {
    camera.position.set(target.x, distance * Math.cos(tilt), target.z + distance * Math.sin(tilt));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    let left = Infinity;
    let right = -Infinity;
    let bottom = Infinity;
    let top = -Infinity;
    for (const point of points) {
      projected.copy(point).project(camera);
      left = Math.min(left, projected.x);
      right = Math.max(right, projected.x);
      bottom = Math.min(bottom, projected.y);
      top = Math.max(top, projected.y);
    }
    target.z -= (((top + bottom) / 2) * distance * halfTan) / Math.cos(tilt);
    distance *= Math.max((right - left) / 2, (top - bottom) / 2) / 0.95;
  }
  return {
    target,
    distance,
    position: new Vector3(target.x, distance * Math.cos(tilt), target.z + distance * Math.sin(tilt)),
  };
}
