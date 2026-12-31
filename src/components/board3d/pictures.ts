import { PerspectiveCamera, PCFShadowMap, Scene, WebGLRenderer } from "three";
import type { Hex } from "@/game/types";
import { BoardModel, type BoardState } from "./model";
import { addLights } from "./scene";

export interface PictureSample {
  hex: Pick<Hex, "terrain" | "territory" | "structure">;
  piece?: "cube" | "disc";
  shaded?: boolean;
}

const WIDTH = 216;
const HEIGHT = 192;
const EMPTY: BoardState = {
  cubes: {},
  discs: {},
  playerColor: {},
  shade: null,
  highlight: null,
  selected: null,
  habitatId: null,
};

/** Photographs single spaces with the same model the board uses, so the guide always matches the map. */
export function takePictures(samples: PictureSample[], pieceColor: string): string[] {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    const camera = new PerspectiveCamera(23, WIDTH / HEIGHT, 0.1, 50);
    camera.position.set(0, 3.9, 4.1);
    camera.lookAt(0, 0.28, 0);

    return samples.map((sample, i) => {
      const scene = new Scene();
      addLights(scene, 3);
      const id = i + 1;
      const model = new BoardModel([{ ...sample.hex, id, col: 0, row: 0 } as Hex]);
      model.update(
        {
          ...EMPTY,
          playerColor: { sample: pieceColor },
          cubes: sample.piece === "cube" ? { [id]: "sample" } : {},
          discs: sample.piece === "disc" ? { [id]: ["sample"] } : {},
          shade: sample.shaded ? new Set([id]) : null,
        },
        0,
        false,
      );
      scene.add(model.group);
      renderer.render(scene, camera);
      const picture = renderer.domElement.toDataURL("image/png");
      model.dispose();
      return picture;
    });
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
