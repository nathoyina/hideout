import type { Terrain, Territory } from "./types";

/**
 * Six original 6×3 survey tiles of Singapore island. Each string is one row of terrain:
 * R rainforest, C coast, W reservoir, H hill, M mangrove.
 * Territory masks use the same layout: O otter, K macaque, . none.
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
    name: "Woodlands",
    terrain: ["RRWHHC", "RMWHHC", "CMMWWC"],
    territory: ["OO....", "OO.KK.", "..KK.."],
  },
  {
    id: 2,
    name: "Sungei Buloh",
    terrain: ["WWWCCR", "MWWCCR", "MMHHRR"],
    territory: ["....OO", ".K..OO", ".KK..."],
  },
  {
    id: 3,
    name: "Bukit Timah",
    terrain: ["HHCCRM", "HHCCMM", "WWCRRM"],
    territory: ["OO....", ".OKK..", "..KK.."],
  },
  {
    id: 4,
    name: "East Coast",
    terrain: ["CCRRMW", "CCRRHW", "MMRHHW"],
    territory: ["..OO..", "KKOO..", "KK...."],
  },
  {
    id: 5,
    name: "MacRitchie",
    terrain: ["MMWRRH", "MMWCCH", "RRWCCH"],
    territory: ["OO.KK.", "OO.K..", "....K."],
  },
  {
    id: 6,
    name: "Changi",
    terrain: ["WHHRCM", "WHHRCM", "WWRRMM"],
    territory: ["....OO", ".KK.OO", ".KK..."],
  },
];

const TERRAIN_FROM: Record<string, Terrain> = {
  R: "rainforest",
  C: "coast",
  W: "reservoir",
  H: "hill",
  M: "mangrove",
};

export function parseTerrain(ch: string): Terrain {
  const terrain = TERRAIN_FROM[ch];
  if (!terrain) throw new Error(`Unknown terrain ${ch}`);
  return terrain;
}

export function parseTerritory(ch: string): Territory {
  if (ch === "O") return "otter";
  if (ch === "K") return "macaque";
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
        if (t !== "O" && t !== "K" && t !== ".") throw new Error(`Bad territory on tile ${tile.id}`);
      }
    }
  }
}
