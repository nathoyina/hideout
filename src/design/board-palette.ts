import type { StructureColor, Terrain } from "@/game/types";

/** Colors of things on the map. The 3D board, the flat map and the map guide all read these. */
export const TERRAIN_COLOR: Record<Terrain, string> = {
  rainforest: "#2f6a45",
  coast: "#e0c48a",
  reservoir: "#2f7ea8",
  hill: "#6f8a4e",
  mangrove: "#4d6b52",
};

export const STRUCTURE_COLOR: Record<StructureColor, string> = {
  ivory: "#f7f4ec",
  moss: "#3f9a45",
  tide: "#2f7fbf",
  charcoal: "#141414",
};

export const BOARD_COLOR = {
  otter: "#3a2416",
  macaque: "#c45c26",
  outline: "#1c2822",
  pieceRim: "#f6f1e6",
  selected: "#f6f1e6",
  glow: "#ffd75e",
  ruledOut: "#151d19",
  tray: "#c2a36a",
  sea: "#1f6f93",
};
