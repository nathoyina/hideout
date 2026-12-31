import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { FIELD_OF_VIEW, TOP_TILT, defaultTilt, frameBoard, layoutHexes } from "../src/components/board3d/layout";

const hexes = Array.from({ length: 108 }, (_, i) => ({ col: i % 12, row: Math.floor(i / 12) }));
const spots = layoutHexes(hexes);

describe("3D board layout", () => {
  it("puts touching hexes the same distance apart", () => {
    const gap = (a: number, b: number) => Math.hypot(spots[a].x - spots[b].x, spots[a].z - spots[b].z);
    expect(gap(0, 1)).toBeCloseTo(Math.sqrt(3));
    expect(gap(0, 12)).toBeCloseTo(Math.sqrt(3));
    expect(gap(12, 25)).toBeCloseTo(Math.sqrt(3));
  });

  it.each([0.6, 0.9, 1.3, 1.8, 2.6])("shows the whole board, filling the view, at aspect %s", (aspect) => {
    for (const tilt of [TOP_TILT, defaultTilt(aspect)]) {
      const view = frameBoard(spots, aspect, tilt);
      const camera = new PerspectiveCamera(FIELD_OF_VIEW, aspect, 0.1, 500);
      camera.position.copy(view.position);
      camera.lookAt(view.target);
      camera.updateMatrixWorld();
      let widest = 0;
      for (const spot of spots) {
        for (const [dx, dz] of [[-0.86, -0.5], [0.86, -0.5], [-0.86, 0.5], [0.86, 0.5], [0, 1], [0, -1]]) {
          const p = new Vector3(spot.x + dx, 0.3, spot.z + dz).project(camera);
          widest = Math.max(widest, Math.abs(p.x), Math.abs(p.y));
        }
      }
      expect(widest).toBeLessThan(1);
      expect(widest).toBeGreaterThan(0.85);
    }
  });
});
