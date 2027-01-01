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
      { name: "Rainforest", look: "Deep green hex with rain trees", hex: { ...plain, terrain: "rainforest" } },
      { name: "Coast", look: "Sand hex with a pale shore", hex: { ...plain, terrain: "coast" } },
      { name: "Reservoir", look: "Blue hex with ripples", hex: { ...plain, terrain: "reservoir" } },
      { name: "Hill", look: "Olive hex with rounded green slopes", hex: { ...plain, terrain: "hill" } },
      { name: "Mangrove", look: "Muted green hex with stilt roots", hex: { ...plain, terrain: "mangrove" } },
    ],
  },
  {
    title: "Territory",
    signs: [
      { name: "Otter territory", look: "Dashed dark outline", hex: { ...plain, terrain: "coast", territory: "otter" } },
      { name: "Macaque territory", look: "Solid orange outline", hex: { ...plain, terrain: "coast", territory: "macaque" } },
    ],
  },
  {
    title: "Buildings",
    signs: [
      {
        name: "HDB block",
        look: "Tall housing block with stacked floors",
        hex: { ...plain, terrain: "coast", structure: { kind: "hdb", color: "ivory" } },
      },
      {
        name: "Shophouse",
        look: "Two-storey shophouse with a pitched roof",
        hex: { ...plain, terrain: "coast", structure: { kind: "shophouse", color: "ivory" } },
      },
      {
        name: "White building",
        look: "White HDB block, or shophouse with a white roof",
        hex: { ...plain, terrain: "reservoir", structure: { kind: "hdb", color: "ivory" } },
      },
      {
        name: "Green building",
        look: "Green HDB block, or shophouse with a green roof",
        hex: { ...plain, terrain: "reservoir", structure: { kind: "hdb", color: "moss" } },
      },
      {
        name: "Blue building",
        look: "Blue HDB block, or shophouse with a blue roof",
        hex: { ...plain, terrain: "coast", structure: { kind: "shophouse", color: "tide" } },
      },
      {
        name: "Black building",
        look: "Advanced mode only",
        hex: { ...plain, terrain: "coast", structure: { kind: "hdb", color: "charcoal" } },
      },
    ],
  },
  {
    title: "Marks",
    signs: [
      {
        name: "Disc",
        look: "That seeker’s clue still allows the space",
        hex: { ...plain, terrain: "coast" },
        piece: "disc",
      },
      {
        name: "Cube",
        look: "That seeker’s clue rules the space out",
        hex: { ...plain, terrain: "coast" },
        piece: "cube",
      },
      {
        name: "Shaded space",
        look: "Your clue rules this space out",
        hex: { ...plain, terrain: "coast" },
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
          strokeDasharray={hex.territory === "otter" ? "2.5 1.6" : undefined}
        />
      )}
      {structure && hex.structure?.kind === "hdb" && (
        <g>
          <rect x="8.5" y="4.5" width="7" height="15" rx="0.6" fill={structure} stroke={BOARD_COLOR.outline} strokeWidth="0.7" />
          <path d="M9.2 8h5.6M9.2 11h5.6M9.2 14h5.6M9.2 17h5.6" stroke={BOARD_COLOR.outline} strokeWidth="0.45" />
        </g>
      )}
      {structure && hex.structure?.kind === "shophouse" && (
        <polygon
          points="12,5.5 19,11 17.2,11 17.2,18.5 6.8,18.5 6.8,11 5,11"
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
      <p className="muted">These pictures match the signs on the Singapore island map.</p>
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
