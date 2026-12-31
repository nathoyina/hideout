import { describe, expect, it } from "vitest";
import { clueCatalog, clueGroups, describeClue } from "../src/game/clues";
import type { GameMode } from "../src/game/types";

describe("clue list", () => {
  it.each(["normal", "advanced"] as GameMode[])("lists every %s clue exactly once", (mode) => {
    const listed = clueGroups(mode).flatMap(({ lead, targets }) => targets.map((t) => `The hideout is ${lead} ${t}.`));
    const dealt = clueCatalog(mode).filter((clue) => !clue.negated).map(describeClue);
    expect([...listed].sort()).toEqual([...dealt].sort());
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("groups clues by type", () => {
    const groups = Object.fromEntries(clueGroups("normal").map(({ lead, targets }) => [lead, targets]));
    expect(groups.on).toHaveLength(10);
    expect(groups.on).toContain("mountain or swamp");
    expect(groups["within one space of"]).toEqual([
      "forest",
      "desert",
      "water",
      "mountain",
      "swamp",
      "a bear or cougar territory",
    ]);
    expect(groups["within two spaces of"]).toEqual([
      "a standing stone",
      "an abandoned shack",
      "bear territory",
      "cougar territory",
    ]);
    expect(groups["within three spaces of"]).toEqual(["a white structure", "a green structure", "a blue structure"]);
  });

  it("offers black structures and “not” clues only in advanced mode", () => {
    const three = (mode: GameMode) => clueGroups(mode).find((g) => g.lead === "within three spaces of")!.targets;
    expect(three("normal")).not.toContain("a black structure");
    expect(three("advanced")).toContain("a black structure");
    const advanced = clueCatalog("advanced");
    expect(advanced.filter((c) => c.negated)).toHaveLength(advanced.length / 2);
    expect(advanced.map(describeClue)).toContain("The hideout is not within one space of swamp.");
  });
});
