import { withinRange } from "./hex";
import {
  TERRAINS,
  type BoardMap,
  type Clue,
  type GameMode,
  type Hex,
  type StructureColor,
  type Terrain,
} from "./types";
import { colorsFor } from "./map";

const TERRAIN_LABEL: Record<Terrain, string> = {
  forest: "forest",
  desert: "desert",
  water: "water",
  mountain: "mountain",
  swamp: "swamp",
};

const COLOR_LABEL: Record<StructureColor, string> = {
  ivory: "white",
  moss: "green",
  tide: "blue",
  charcoal: "black",
};

export function structureColorName(color: StructureColor): string {
  return COLOR_LABEL[color];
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
  clues.push({ id: "near2-stone", negated: false, kind: "nearStructureKind", structureKind: "stone" });
  clues.push({ id: "near2-shack", negated: false, kind: "nearStructureKind", structureKind: "shack" });
  clues.push({ id: "near2-bear", negated: false, kind: "nearTerritory", territory: "bear" });
  clues.push({ id: "near2-cougar", negated: false, kind: "nearTerritory", territory: "cougar" });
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

export function describeClue(clue: Clue): string {
  const body = describePositive(clue);
  if (!clue.negated) return `The hideout is ${body}.`;
  return `The hideout is not ${body}.`;
}

function describePositive(clue: Clue): string {
  switch (clue.kind) {
    case "terrainPair":
      return `on ${TERRAIN_LABEL[clue.terrains![0]]} or ${TERRAIN_LABEL[clue.terrains![1]]}`;
    case "nearTerrain":
      return `within one space of ${TERRAIN_LABEL[clue.terrain!]}`;
    case "nearEitherTerritory":
      return "within one space of a bear or cougar territory";
    case "nearStructureKind":
      return clue.structureKind === "stone"
        ? "within two spaces of a standing stone"
        : "within two spaces of an abandoned shack";
    case "nearTerritory":
      return `within two spaces of ${clue.territory} territory`;
    case "nearStructureColor":
      return `within three spaces of a ${COLOR_LABEL[clue.structureColor!]} structure`;
  }
}

export function explainClue(clue: Clue): string {
  const yes = clue.negated
    ? "A disc means the space is outside that area. A cube means the space falls inside it, so the hideout cannot be there."
    : "A disc means the space is inside that area. A cube means it is outside, so the hideout cannot be there.";
  const distance =
    "Distance counts the space itself as zero, so “within one space” includes the named spaces and every space touching them.";
  return `${describeClue(clue)} ${yes} ${distance}`;
}

export function terrainName(terrain: Terrain): string {
  return TERRAIN_LABEL[terrain];
}

export function hexSummary(hex: Hex): string {
  const bits = [terrainName(hex.terrain)];
  if (hex.territory) bits.push(`${hex.territory} territory`);
  if (hex.structure) {
    const kind = hex.structure.kind === "stone" ? "standing stone" : "abandoned shack";
    bits.push(`${COLOR_LABEL[hex.structure.color]} ${kind}`);
  }
  return bits.join(" · ");
}
