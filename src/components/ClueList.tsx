import { useState } from "react";
import { Dialog } from "@/design/ui";
import { clueGroups } from "@/game/clues";
import type { GameMode } from "@/game/types";

const OPEN_KEY = "hideout-clue-list";

function ClueList({ mode }: { mode: GameMode }) {
  return (
    <>
      <p className="muted">
        Every clue in {mode === "advanced" ? "Advanced" : "Normal"} mode. Each seeker holds a different one.
      </p>
      {mode === "advanced" && (
        <p className="hint">
          Any clue here can also be a “not” clue, such as “The hideout is not within one space of swamp.”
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
    </>
  );
}

export function ClueListDialog({ mode, onClose }: { mode: GameMode; onClose: () => void }) {
  return (
    <Dialog title="Possible clues" closeLabel="Close possible clues" onClose={onClose}>
      <ClueList mode={mode} />
      {mode === "normal" && (
        <p className="muted">Advanced mode adds black structures and a “not” version of every clue.</p>
      )}
    </Dialog>
  );
}

/** The same list inside the play panel, so it can stay open beside the map. */
export function ClueListPanel({ mode }: { mode: GameMode }) {
  const [open, setOpen] = useState(() => sessionStorage.getItem(OPEN_KEY) === "1");
  return (
    <details
      className="clue-panel"
      open={open}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        setOpen(next);
        sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
      }}
    >
      <summary>Possible clues</summary>
      <div className="clue-panel-body">
        <ClueList mode={mode} />
      </div>
    </details>
  );
}
