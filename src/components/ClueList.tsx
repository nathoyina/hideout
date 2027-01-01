import { Dialog } from "@/design/ui";
import { clueGroups } from "@/game/clues";
import type { GameMode } from "@/game/types";

export function ClueListDialog({ mode, onClose }: { mode: GameMode; onClose: () => void }) {
  return (
    <Dialog title="Possible clues" closeLabel="Close possible clues" onClose={onClose}>
      <p className="muted">
        Every clue in {mode === "advanced" ? "Advanced" : "Normal"} mode. Each seeker holds a different one.
      </p>
      {mode === "advanced" && (
        <p className="hint">
          Any clue here can also be a “not” clue, such as “The hideout is not within one space of mangrove.”
        </p>
      )}
      <p>The hideout is…</p>
      {clueGroups(mode).map(({ lead, targets }) => (
        <section className="clue-group" key={lead}>
          <h3>{lead === "on" ? "On one of two types of ground" : `${lead[0].toUpperCase()}${lead.slice(1)}…`}</h3>
          <ul>
            {targets.map((target) => (
              <li key={target}>{target}</li>
            ))}
          </ul>
        </section>
      ))}
      {mode === "normal" && (
        <p className="muted">Advanced mode adds black buildings and a “not” version of every clue.</p>
      )}
    </Dialog>
  );
}
