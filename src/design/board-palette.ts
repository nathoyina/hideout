import type { StructureColor, Terrain } from "@/game/types";

/** Colors of things on the map. The 3D board, the flat board and the map guide all read these. */
export const TERRAIN_COLOR: Record<Terrain, string> = {
  forest: "#3f6d52",
  desert: "#d7b56d",
  water: "#3d7ea6",
  mountain: "#8d8982",
  swamp: "#6d5d78",
};

export const STRUCTURE_COLOR: Record<StructureColor, string> = {
  ivory: "#f7f4ec",
  moss: "#3f9a45",
  tide: "#2f7fbf",
  charcoal: "#141414",
};

export const BOARD_COLOR = {
  bear: "#1a120c",
  cougar: "#b5402a",
  outline: "#1c2822",
  pieceRim: "#f6f1e6",
  selected: "#f6f1e6",
  glow: "#ffd75e",
  ruledOut: "#151d19",
  tray: "#3a2c20",
};
