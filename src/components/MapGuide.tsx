"use client";

import { useEffect, useRef, useState } from "react";
import { BOARD_COLOR, STRUCTURE_COLOR, TERRAIN_COLOR } from "@/design/board-palette";
import { Button, ButtonGroup, Dialog } from "@/design/ui";
import { PLAYER_COLORS } from "@/game/types";
import type { PictureSample } from "./board3d/pictures";

type Sign = { name: string; look: string } & PictureSample;

const SAMPLE_PIECE = PLAYER_COLORS[0].hex;
const plain = { territory: null, structure: null };

const SECTIONS: { title: string; signs: Sign[] }[] = [
  {
    title: "Ground",
    signs: [
      { name: "Forest", look: "Green hex with trees", hex: { ...plain, terrain: "forest" } },
      { name: "Desert", look: "Tan hex with dunes", hex: { ...plain, terrain: "desert" } },
      { name: "Water", look: "Blue hex with ripples", hex: { ...plain, terrain: "water" } },
      { name: "Mountain", look: "Gray hex with snowy peaks", hex: { ...plain, terrain: "mountain" } },
      { name: "Swamp", look: "Dark purple hex with reeds", hex: { ...plain, terrain: "swamp" } },
    ],
  },
  {
    title: "Territory",
    signs: [
      { name: "Bear territory", look: "Dashed dark outline", hex: { ...plain, terrain: "desert", territory: "bear" } },
      { name: "Cougar territory", look: "Solid red outline", hex: { ...plain, terrain: "desert", territory: "cougar" } },
    ],
  },
  {
    title: "Structures",
    signs: [
      {
        name: "Standing stone",
        look: "Upright block",
        hex: { ...plain, terrain: "desert", structure: { kind: "stone", color: "ivory" } },
      },
      {
        name: "Abandoned shack",
        look: "Small house with a pointed roof",
        hex: { ...plain, terrain: "desert", structure: { kind: "shack", color: "ivory" } },
      },
      {
        name: "White structure",
        look: "White stone, or shack with a white roof",
        hex: { ...plain, terrain: "water", structure: { kind: "stone", color: "ivory" } },
      },
      {
        name: "Green structure",
        look: "Green stone, or shack with a green roof",
        hex: { ...plain, terrain: "water", structure: { kind: "stone", color: "moss" } },
      },
      {
        name: "Blue structure",
        look: "Blue stone, or shack with a blue roof",
        hex: { ...plain, terrain: "desert", structure: { kind: "shack", color: "tide" } },
      },
      {
        name: "Black structure",
        look: "Advanced mode only",
        hex: { ...plain, terrain: "desert", structure: { kind: "stone", color: "charcoal" } },
      },
    ],
  },
  {
    title: "Marks",
    signs: [
      {
        name: "Disc",
        look: "That seeker’s clue still allows the space",
        hex: { ...plain, terrain: "desert" },
        piece: "disc",
      },
      {
        name: "Cube",
        look: "That seeker’s clue rules the space out",
        hex: { ...plain, terrain: "desert" },
        piece: "cube",
      },
      {
        name: "Shaded space",
        look: "Your clue rules this space out",
        hex: { ...plain, terrain: "desert" },
        shaded: true,
      },
    ],
  },
];

const SIGNS = SECTIONS.flatMap((section) => section.signs);

let pictures: Promise<string[]> | null = null;

function loadPictures(): Promise<string[]> {
  pictures ??= import("./board3d/pictures").then(({ takePictures }) => takePictures(SIGNS, SAMPLE_PIECE));
  return pictures;
}

function FlatIcon({ hex, piece, shaded }: PictureSample) {
  const inner = "12,5 19,9 19,17 12,21 5,17 5,9";
  const structure = hex.structure && STRUCTURE_COLOR[hex.structure.color];
  return (
    <svg className="guide-icon" viewBox="0 0 24 26" aria-hidden="true">
      <polygon
        points="12,2 22,8 22,18 12,24 2,18 2,8"
        fill={TERRAIN_COLOR[hex.terrain]}
        stroke={BOARD_COLOR.outline}
        opacity={shaded ? 0.4 : 1}
      />
      {hex.territory && (
        <polygon
          points={inner}
          fill="none"
          stroke={BOARD_COLOR[hex.territory]}
          strokeWidth="1.5"
          strokeDasharray={hex.territory === "bear" ? "2.5 1.6" : undefined}
        />
      )}
      {structure && hex.structure?.kind === "stone" && (
        <rect x="9" y="6" width="6" height="12" rx="1.5" fill={structure} stroke={BOARD_COLOR.outline} strokeWidth="0.7" />
      )}
      {structure && hex.structure?.kind === "shack" && (
        <polygon
          points="12,6 19,12 17,12 17,18 7,18 7,12 5,12"
          fill={structure}
          stroke={BOARD_COLOR.outline}
          strokeWidth="0.7"
        />
      )}
      {piece === "disc" && <circle cx="12" cy="16" r="3.2" fill={SAMPLE_PIECE} stroke={BOARD_COLOR.pieceRim} />}
      {piece === "cube" && (
        <rect x="8.5" y="9" width="7" height="7" rx="1" fill={SAMPLE_PIECE} stroke={BOARD_COLOR.pieceRim} />
      )}
    </svg>
  );
}

export function MapGuide({ share }: { share?: boolean }) {
  const [images, setImages] = useState<string[] | null>(null);

  useEffect(() => {
    let gone = false;
    loadPictures().then(
      (ready) => {
        if (!gone) setImages(ready);
      },
      () => {
        // Without WebGL the flat icons stay, matching the flat map.
      },
    );
    return () => {
      gone = true;
    };
  }, []);

  return (
    <div className="guide">
      <p className="muted">These pictures match the signs on the map.</p>
      <p>Distance counts the space itself as zero, so “within one space” includes the named spaces and every space touching them.</p>
      {SECTIONS.map((section) => (
        <section className="stack" key={section.title}>
          <h3>{section.title}</h3>
          <ul className="guide-list">
            {section.signs.map((sign) => {
              const image = images?.[SIGNS.indexOf(sign)];
              return (
                <li key={sign.name}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser, nothing to optimize */}
                  {image ? <img className="guide-icon" src={image} alt="" /> : <FlatIcon {...sign} />}
                  <span>
                    <strong>{sign.name}</strong>
                    <em>{sign.look}</em>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {share && <GuideShare />}
    </div>
  );
}

function GuideShare() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  async function copyGuide() {
    const url = `${window.location.origin}/guide`;
    let copiedOk = false;
    try {
      await navigator.clipboard.writeText(url);
      copiedOk = true;
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      // Everything outside an open modal dialog is inert, so the field has to be inside it.
      (root.current ?? document.body).appendChild(area);
      area.select();
      copiedOk = document.execCommand("copy");
      area.remove();
    }
    if (!copiedOk) return;
    setCopied(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div ref={root}>
      <ButtonGroup>
        <Button done={copied} onClick={() => void copyGuide()}>
          {copied ? "Copied" : "Copy guide link"}
        </Button>
        <a className="btn btn-ghost" href="/guide" target="_blank" rel="noreferrer">
          Open shareable guide
        </a>
      </ButtonGroup>
    </div>
  );
}

export function GuideDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Map guide" closeLabel="Close map guide" onClose={onClose}>
      <MapGuide share />
    </Dialog>
  );
}
