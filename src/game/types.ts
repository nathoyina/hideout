export type Terrain = "rainforest" | "coast" | "reservoir" | "hill" | "mangrove";
export type Territory = "otter" | "macaque" | null;
export type StructureKind = "hdb" | "shophouse";
export type StructureColor = "ivory" | "moss" | "tide" | "charcoal";
export type GameMode = "normal" | "advanced";
export type Phase = "lobby" | "setup" | "play" | "penalty" | "finished";

export const TERRAINS: Terrain[] = ["rainforest", "coast", "reservoir", "hill", "mangrove"];
export const NORMAL_COLORS: StructureColor[] = ["ivory", "moss", "tide"];
export const ADVANCED_COLORS: StructureColor[] = ["ivory", "moss", "tide", "charcoal"];

export const PLAYER_COLORS = [
  { id: "crimson", label: "Crimson", hex: "#c44536" },
  { id: "teal", label: "Teal", hex: "#1f7a72" },
  { id: "gold", label: "Gold", hex: "#c4922a" },
  { id: "violet", label: "Violet", hex: "#6d4c9a" },
  { id: "slate", label: "Slate", hex: "#3d4c63" },
] as const;

export type PlayerColorId = (typeof PLAYER_COLORS)[number]["id"];

export interface Structure {
  kind: StructureKind;
  color: StructureColor;
}

export interface Hex {
  id: number;
  col: number;
  row: number;
  q: number;
  r: number;
  terrain: Terrain;
  territory: Territory;
  structure: Structure | null;
  tile: number;
}

export interface Clue {
  id: string;
  negated: boolean;
  kind:
    | "terrainPair"
    | "nearTerrain"
    | "nearEitherTerritory"
    | "nearStructureKind"
    | "nearTerritory"
    | "nearStructureColor";
  terrains?: [Terrain, Terrain];
  terrain?: Terrain;
  structureKind?: StructureKind;
  territory?: "otter" | "macaque";
  structureColor?: StructureColor;
}

export interface PieceCube {
  playerId: string;
}

export interface BoardMap {
  hexes: Hex[];
  mode: GameMode;
  tiles: { tile: number; rotation: 0 | 180; slot: number }[];
}

export interface LogEntry {
  id: number;
  text: string;
}

export interface Seat {
  id: string;
  tokenHash: string;
  nickname: string;
  color: PlayerColorId;
  ready: boolean;
  connected: boolean;
  spectator: boolean;
  /** Played by the server. Missing on rooms made before robots existed. */
  robot?: boolean;
  clue: Clue | null;
}

export interface GameState {
  code: string;
  version: number;
  hostId: string;
  mode: GameMode;
  phase: Phase;
  seats: Seat[];
  map: BoardMap | null;
  habitatId: number | null;
  startSeat: number;
  /** Whose setup cube or whose play turn, as an index into playing seats. */
  turnIndex: number;
  setupPlaced: number;
  cubes: Record<number, string>;
  discs: Record<number, string[]>;
  penaltyPlayerId: string | null;
  winnerId: string | null;
  log: LogEntry[];
  nextLogId: number;
  createdAt: number;
  /** When the last action landed, so robots can pause before they move. */
  movedAt?: number;
}

export interface PublicPlayer {
  id: string;
  nickname: string;
  color: PlayerColorId;
  ready: boolean;
  connected: boolean;
  spectator: boolean;
  robot: boolean;
  isHost: boolean;
}

export interface PlayerView {
  code: string;
  version: number;
  mode: GameMode;
  phase: Phase;
  you: {
    id: string;
    nickname: string;
    spectator: boolean;
    clueText: string | null;
    clue: Clue | null;
  };
  players: PublicPlayer[];
  map: BoardMap | null;
  startSeat: number;
  turnPlayerId: string | null;
  setupPlaced: number;
  setupNeeded: number;
  cubes: Record<number, string>;
  discs: Record<number, string[]>;
  penaltyPlayerId: string | null;
  winnerId: string | null;
  log: LogEntry[];
  reveal: null | {
    habitatId: number;
    clues: { playerId: string; nickname: string; clueText: string }[];
  };
}

export type ClientAction =
  | { type: "ready"; ready: boolean }
  | { type: "mode"; mode: GameMode }
  | { type: "color"; color: PlayerColorId }
  | { type: "addRobot" }
  | { type: "removeRobot"; playerId: string }
  | { type: "start" }
  | { type: "rematch" }
  | { type: "setupCube"; hexId: number }
  | { type: "question"; hexId: number; targetId: string }
  | { type: "search"; hexId: number; discHexId?: number }
  | { type: "penaltyCube"; hexId: number };
