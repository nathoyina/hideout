import type { Terrain, Territory } from "./types";

/**
 * Six original 6×3 survey tiles. Each string is one row of terrain:
 * F forest, D desert, W water, M mountain, S swamp.
 * Territory masks use the same layout: B bear, C cougar, . none.
 */
export interface TileDef {
  id: number;
  name: string;
  terrain: [string, string, string];
  territory: [string, string, string];
}

export const TILES: TileDef[] = [
  {
    id: 1,
    name: "Northfold",
    terrain: ["FFWMMD", "FSWMMD", "DSSWWD"],
    territory: ["BB....", "BB.CC.", "..CC.."],
  },
  {
    id: 2,
    name: "Reedwater",
    terrain: ["WWWDDF", "SWWDDF", "SSMMFF"],
    territory: ["....BB", ".C..BB", ".CC..."],
  },
  {
    id: 3,
    name: "Highcairn",
    terrain: ["MMDDFS", "MMDDSS", "WWDFFS"],
    territory: ["BB....", ".BCC..", "..CC.."],
  },
  {
    id: 4,
    name: "Dunemeadow",
    terrain: ["DDFFSW", "DDFFMW", "SSFMMW"],
    territory: ["..BB..", "CCBB..", "CC...."],
  },
  {
    id: 5,
    name: "Mosswell",
    terrain: ["SSWFFM", "SSWDDM", "FFWDDM"],
    territory: ["BB.CC.", "BB.C..", "....C."],
  },
  {
    id: 6,
    name: "Glassridge",
    terrain: ["WMMFDS", "WMMFDS", "WWFFSS"],
    territory: ["....BB", ".CC.BB", ".CC..."],
  },
];

const TERRAIN_FROM: Record<string, Terrain> = {
  F: "forest",
  D: "desert",
  W: "water",
  M: "mountain",
  S: "swamp",
};

export function parseTerrain(ch: string): Terrain {
  const terrain = TERRAIN_FROM[ch];
  if (!terrain) throw new Error(`Unknown terrain ${ch}`);
  return terrain;
}

export function parseTerritory(ch: string): Territory {
  if (ch === "B") return "bear";
  if (ch === "C") return "cougar";
  return null;
}

export function assertTiles(): void {
  for (const tile of TILES) {
    if (tile.terrain.length !== 3 || tile.territory.length !== 3) {
      throw new Error(`Tile ${tile.id} must have 3 rows`);
    }
    for (let r = 0; r < 3; r++) {
      if (tile.terrain[r].length !== 6 || tile.territory[r].length !== 6) {
        throw new Error(`Tile ${tile.id} row ${r} must have 6 hexes`);
      }
      for (let c = 0; c < 6; c++) {
        parseTerrain(tile.terrain[r][c]);
        const t = tile.territory[r][c];
        if (t !== "B" && t !== "C" && t !== ".") throw new Error(`Bad territory on tile ${tile.id}`);
      }
    }
  }
}
