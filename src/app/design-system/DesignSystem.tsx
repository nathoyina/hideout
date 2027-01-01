"use client";

import { useState } from "react";
import { BOARD_COLOR, STRUCTURE_COLOR, TERRAIN_COLOR } from "@/design/board-palette";
import { Button, ButtonGroup, ButtonStack, Choice, CloseButton, Dialog, SwatchButton } from "@/design/ui";
import { PLAYER_COLORS } from "@/game/types";

const COLORS = [
  ["bg", "Page"],
  ["well", "Inputs, map backdrop"],
  ["surface", "Cards"],
  ["surface-raised", "Buttons, notes"],
  ["border", "Edges"],
  ["text", "Main text"],
  ["text-muted", "Supporting text"],
  ["accent", "Main action, selected"],
  ["on-accent", "Text on accent"],
  ["danger", "Errors"],
  ["focus", "Keyboard focus"],
];

const SPACES = [
  ["1", 4, "Between lines that belong together"],
  ["2", 8, "Between buttons, and label to field"],
  ["3", 12, "Between items in a card; sides of a small button"],
  ["4", 16, "Card padding; sides of a button"],
  ["5", 20, "Between loose items"],
  ["6", 24, "Between sections; sides of a large button"],
  ["8", 32, "Top of a page"],
  ["12", 48, "Between page chapters"],
] as const;

const TYPE = ["display", "xl", "lg", "md", "sm", "xs"];

const SIZES = [
  { size: "sm", name: "Small", height: 36, sides: 12, use: "Map tools, top bar" },
  { size: "md", name: "Medium", height: 44, sides: 16, use: "Default" },
  { size: "lg", name: "Large", height: 52, sides: 24, use: "One main action on a page" },
] as const;

function Swatches({ colors }: { colors: [string, string][] }) {
  return (
    <div className="spec-grid">
      {colors.map(([name, color]) => (
        <div className="spec-item" key={name}>
          <div className="spec-color" style={{ background: color }} />
          <strong>{name}</strong>
          <span className="muted">{color}</span>
        </div>
      ))}
    </div>
  );
}

export function DesignSystem() {
  const [mode, setMode] = useState<"ask" | "search">("ask");
  const [player, setPlayer] = useState<string>(PLAYER_COLORS[0].id);
  const [open, setOpen] = useState(false);

  return (
    <main className="page page-wide">
      <header className="hero">
        <p className="eyebrow">Hideout</p>
        <h1>Design system</h1>
        <p className="muted">The sizes, colors and parts every screen is built from. This page uses the real ones.</p>
      </header>

      <section className="card">
        <h2>Buttons</h2>
        <ButtonGroup>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button pressed>Selected</Button>
          <Button done>Copied</Button>
          <Button disabled>Disabled</Button>
          <CloseButton label="Close example" />
        </ButtonGroup>
        <p className="muted">Use one primary button per section. Selected and done states use the same gold.</p>
        <div className="spec-scroll">
          <table className="spec-table">
            <thead>
              <tr>
                <th>Size</th>
                <th>Height</th>
                <th>Side padding</th>
                <th>Use for</th>
              </tr>
            </thead>
            <tbody>
              {SIZES.map((row) => (
                <tr key={row.size}>
                  <td>
                    <Button size={row.size}>{row.name}</Button>
                  </td>
                  <td>{row.height}px</td>
                  <td>{row.sides}px</td>
                  <td>{row.use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Side by side: 8px apart</h3>
        <ButtonGroup>
          <Button>Copy guide link</Button>
          <Button variant="ghost">Open guide</Button>
        </ButtonGroup>
        <h3>Equal widths: 8px apart</h3>
        <Choice
          label="Example choice"
          value={mode}
          options={[
            { value: "ask", label: "Ask" },
            { value: "search", label: "Search" },
          ]}
          onChange={setMode}
        />
        <h3>Stacked: 8px apart</h3>
        <ButtonStack>
          <Button block>Not ready</Button>
          <Button block variant="primary">
            Start search
          </Button>
        </ButtonStack>
      </section>

      <section className="card">
        <h2>Spacing</h2>
        <p className="muted">Every gap and padding is one of these steps. All are multiples of 4px.</p>
        {SPACES.map(([step, px, use]) => (
          <div className="spec-row" key={step}>
            <strong>--space-{step}</strong>
            <span>{px}px</span>
            <span className="stack">
              <span className="spec-bar" style={{ width: `var(--space-${step})` }} />
              <span className="muted">{use}</span>
            </span>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Color</h2>
        <div className="spec-grid">
          {COLORS.map(([name, use]) => (
            <div className="spec-item" key={name}>
              <div className="spec-color" style={{ background: `var(--color-${name})` }} />
              <strong>--color-{name}</strong>
              <span className="muted">{use}</span>
            </div>
          ))}
        </div>
        <h3>Map</h3>
        <Swatches
          colors={[
            ...Object.entries(TERRAIN_COLOR),
            ["otter outline", BOARD_COLOR.otter],
            ["macaque outline", BOARD_COLOR.macaque],
            ["playable space", BOARD_COLOR.glow],
            ["white building", STRUCTURE_COLOR.ivory],
            ["green building", STRUCTURE_COLOR.moss],
            ["blue building", STRUCTURE_COLOR.tide],
            ["black building", STRUCTURE_COLOR.charcoal],
            ["sea", BOARD_COLOR.sea],
          ]}
        />
      </section>

      <section className="card">
        <h2>Type</h2>
        {TYPE.map((step) => (
          <p key={step} style={{ fontSize: `var(--text-${step})`, lineHeight: `var(--leading-${step})` }}>
            Hideout <span className="muted">{step}</span>
          </p>
        ))}
      </section>

      <section className="card">
        <h2>Fields, colors and dialogs</h2>
        <label className="field">
          Nickname
          <input className="input" placeholder="Your name" />
        </label>
        <ButtonGroup label="Player color">
          {PLAYER_COLORS.map((color) => (
            <SwatchButton
              key={color.id}
              color={color.hex}
              label={color.label}
              pressed={player === color.id}
              onClick={() => setPlayer(color.id)}
            />
          ))}
        </ButtonGroup>
        <p className="hint">A note that tells the player what to do next.</p>
        <p className="error">Something the player needs to fix.</p>
        <ButtonGroup>
          <Button onClick={() => setOpen(true)}>Open a dialog</Button>
        </ButtonGroup>
        {open && (
          <Dialog title="Example dialog" closeLabel="Close example dialog" onClose={() => setOpen(false)}>
            <p>Close it with the X, the button below, the Esc key, or a click outside.</p>
          </Dialog>
        )}
      </section>
    </main>
  );
}
