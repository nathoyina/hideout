import { withinRange } from "./hex";
import {
  TERRAINS,
  type BoardMap,
  type Clue,
  type GameMode,
  type Hex,
  type StructureColor,
  type StructureKind,
  type Terrain,
} from "./types";
import { colorsFor } from "./map";

const TERRAIN_LABEL: Record<Terrain, string> = {
  rainforest: "rainforest",
  coast: "coast",
  reservoir: "reservoir",
  hill: "hill",
  mangrove: "mangrove",
};

const COLOR_LABEL: Record<StructureColor, string> = {
  ivory: "white",
  moss: "green",
  tide: "blue",
  charcoal: "black",
};

const KIND_LABEL: Record<StructureKind, string> = {
  hdb: "HDB block",
  shophouse: "shophouse",
};

export function structureColorName(color: StructureColor): string {
  return COLOR_LABEL[color];
}

export function structureKindName(kind: StructureKind): string {
  return KIND_LABEL[kind];
}

export function clueCatalog(mode: GameMode): Clue[] {
  const clues: Clue[] = [];
  for (let i = 0; i < TERRAINS.length; i++) {
    for (let j = i + 1; j < TERRAINS.length; j++) {
      clues.push({
        id: `pair-${TERRAINS[i]}-${TERRAINS[j]}`,
        negated: false,
        kind: "terrainPair",
        terrains: [TERRAINS[i], TERRAINS[j]],
      });
    }
  }
  for (const terrain of TERRAINS) {
    clues.push({ id: `near1-${terrain}`, negated: false, kind: "nearTerrain", terrain });
  }
  clues.push({ id: "near1-either-territory", negated: false, kind: "nearEitherTerritory" });
  clues.push({ id: "near2-hdb", negated: false, kind: "nearStructureKind", structureKind: "hdb" });
  clues.push({ id: "near2-shophouse", negated: false, kind: "nearStructureKind", structureKind: "shophouse" });
  clues.push({ id: "near2-otter", negated: false, kind: "nearTerritory", territory: "otter" });
  clues.push({ id: "near2-macaque", negated: false, kind: "nearTerritory", territory: "macaque" });
  for (const color of colorsFor(mode)) {
    clues.push({ id: `near3-${color}`, negated: false, kind: "nearStructureColor", structureColor: color });
  }
  if (mode === "normal") return clues;
  const inverted = clues.map((clue) => ({ ...clue, id: `not-${clue.id}`, negated: true }));
  return [...clues, ...inverted];
}

function positiveSet(map: BoardMap, clue: Clue): Set<number> {
  const hexes = map.hexes;
  switch (clue.kind) {
    case "terrainPair": {
      const [a, b] = clue.terrains!;
      return new Set(hexes.filter((h) => h.terrain === a || h.terrain === b).map((h) => h.id));
    }
    case "nearTerrain":
      return withinRange(hexes, 1, (h) => h.terrain === clue.terrain);
    case "nearEitherTerritory":
      return withinRange(hexes, 1, (h) => h.territory !== null);
    case "nearStructureKind":
      return withinRange(hexes, 2, (h) => h.structure?.kind === clue.structureKind);
    case "nearTerritory":
      return withinRange(hexes, 2, (h) => h.territory === clue.territory);
    case "nearStructureColor":
      return withinRange(hexes, 3, (h) => h.structure?.color === clue.structureColor);
  }
}

/** Hex ids where this clue says the hideout could be. */
export function clueYes(map: BoardMap, clue: Clue): Set<number> {
  const positive = positiveSet(map, { ...clue, negated: false });
  if (!clue.negated) return positive;
  const no = new Set<number>();
  for (const hex of map.hexes) {
    if (!positive.has(hex.id)) no.add(hex.id);
  }
  return no;
}

export function clueHolds(map: BoardMap, clue: Clue, hexId: number): boolean {
  return clueYes(map, clue).has(hexId);
}

const CLUE_LEADS = ["on", "within one space of", "within two spaces of", "within three spaces of"] as const;
type ClueLead = (typeof CLUE_LEADS)[number];

const LEAD_BY_KIND: Record<Clue["kind"], ClueLead> = {
  terrainPair: "on",
  nearTerrain: "within one space of",
  nearEitherTerritory: "within one space of",
  nearStructureKind: "within two spaces of",
  nearTerritory: "within two spaces of",
  nearStructureColor: "within three spaces of",
};

export function describeClue(clue: Clue): string {
  return `The hideout is ${clue.negated ? "not " : ""}${LEAD_BY_KIND[clue.kind]} ${clueTarget(clue)}.`;
}

function clueTarget(clue: Clue): string {
  switch (clue.kind) {
    case "terrainPair":
      return `${TERRAIN_LABEL[clue.terrains![0]]} or ${TERRAIN_LABEL[clue.terrains![1]]}`;
    case "nearTerrain":
      return TERRAIN_LABEL[clue.terrain!];
    case "nearEitherTerritory":
      return "an otter or macaque territory";
    case "nearStructureKind":
      return clue.structureKind === "hdb" ? "an HDB block" : "a shophouse";
    case "nearTerritory":
      return `${clue.territory} territory`;
    case "nearStructureColor":
      return `a ${COLOR_LABEL[clue.structureColor!]} building`;
  }
}

/** Every clue the mode can deal, grouped by how it is worded. "Not" versions are left out. */
export function clueGroups(mode: GameMode): { lead: ClueLead; targets: string[] }[] {
  const positive = clueCatalog(mode).filter((clue) => !clue.negated);
  return CLUE_LEADS.map((lead) => ({
    lead,
    targets: positive.filter((clue) => LEAD_BY_KIND[clue.kind] === lead).map(clueTarget),
  }));
}

export function terrainName(terrain: Terrain): string {
  return TERRAIN_LABEL[terrain];
}

export function hexSummary(hex: Hex): string {
  const bits = [terrainName(hex.terrain)];
  if (hex.territory) bits.push(`${hex.territory} territory`);
  if (hex.structure) {
    bits.push(`${COLOR_LABEL[hex.structure.color]} ${KIND_LABEL[hex.structure.kind]}`);
  }
  return bits.join(" · ");
}
