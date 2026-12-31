"use client";

import { useRef, useState, type ReactNode } from "react";

const HEX = "12,2 22,8 22,18 12,24 2,18 2,8";

function HexIcon({
  fill,
  children,
}: {
  fill: string;
  children?: ReactNode;
}) {
  return (
    <svg className="guide-icon" viewBox="0 0 24 26" aria-hidden="true">
      <polygon points={HEX} fill={fill} stroke="#1c2822" strokeWidth="1.2" />
      {children}
    </svg>
  );
}

const TERRAINS = [
  { fill: "#3f6d52", label: "Green hex", meaning: "Forest" },
  { fill: "#d7b56d", label: "Tan hex", meaning: "Desert" },
  { fill: "#3d7ea6", label: "Blue hex", meaning: "Water" },
  { fill: "#8d8982", label: "Gray hex", meaning: "Mountain" },
  { fill: "#6d5d78", label: "Dark purple hex", meaning: "Swamp" },
];

export function MapGuide({ share }: { share?: boolean }) {
  return (
    <div className="guide">
      <p className="muted">These pictures match the signs on the map.</p>
      <p>Distance counts the space itself as zero, so “within one space” includes the named spaces and every space touching them.</p>
      <h3>Ground</h3>
      <ul className="guide-list">
        {TERRAINS.map((item) => (
          <li key={item.meaning}>
            <HexIcon fill={item.fill} />
            <span>
              <strong>{item.meaning}</strong>
              <em>{item.label}</em>
            </span>
          </li>
        ))}
      </ul>
      <h3>Territory</h3>
      <ul className="guide-list">
        <li>
          <HexIcon fill="#3f6d52">
            <polygon points="12,5 19,9 19,17 12,21 5,17 5,9" fill="none" stroke="#1a120c" strokeWidth="1.4" strokeDasharray="2.5 1.6" />
          </HexIcon>
          <span>
            <strong>Bear territory</strong>
            <em>Dashed dark outline</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#3f6d52">
            <polygon points="12,5 19,9 19,17 12,21 5,17 5,9" fill="none" stroke="#8d3b2a" strokeWidth="1.6" />
          </HexIcon>
          <span>
            <strong>Cougar territory</strong>
            <em>Solid red-brown outline</em>
          </span>
        </li>
      </ul>
      <h3>Structures</h3>
      <ul className="guide-list">
        <li>
          <HexIcon fill="#d7b56d">
            <rect x="9" y="6" width="6" height="12" rx="1.5" fill="#f7f4ec" stroke="#1c2822" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Standing stone</strong>
            <em>Upright block</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#d7b56d">
            <polygon points="12,6 18,18 6,18" fill="#f7f4ec" stroke="#1c2822" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Abandoned shack</strong>
            <em>Triangle</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#3d7ea6">
            <rect x="9" y="6" width="6" height="12" rx="1.5" fill="#f7f4ec" stroke="#1c2822" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>White structure</strong>
            <em>Pale stone or shack</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#3d7ea6">
            <rect x="9" y="6" width="6" height="12" rx="1.5" fill="#3f9a45" stroke="#1c2822" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Green structure</strong>
            <em>Green stone or shack</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#d7b56d">
            <polygon points="12,6 18,18 6,18" fill="#2f7fbf" stroke="#1c2822" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Blue structure</strong>
            <em>Blue stone or shack</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#d7b56d">
            <rect x="9" y="6" width="6" height="12" rx="1.5" fill="#141414" stroke="#f3ead7" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Black structure</strong>
            <em>Advanced mode only</em>
          </span>
        </li>
      </ul>
      <h3>Marks</h3>
      <ul className="guide-list">
        <li>
          <HexIcon fill="#3f6d52">
            <circle cx="12" cy="16" r="3.2" fill="#c44536" stroke="#f6f1e6" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Disc</strong>
            <em>That seeker’s clue still allows the space</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#3f6d52">
            <rect x="8.5" y="9" width="7" height="7" rx="1" fill="#c44536" stroke="#f6f1e6" strokeWidth="0.7" />
          </HexIcon>
          <span>
            <strong>Cube</strong>
            <em>That seeker’s clue rules the space out</em>
          </span>
        </li>
        <li>
          <HexIcon fill="#6d5d78">
            <polygon points={HEX} fill="#000" opacity="0.45" />
          </HexIcon>
          <span>
            <strong>Shaded space</strong>
            <em>Your clue rules this space out</em>
          </span>
        </li>
      </ul>
      {share && <GuideShare />}
    </div>
  );
}

function GuideShare() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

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
      document.body.appendChild(area);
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
    <div className="row wrap">
      <button type="button" className={copied ? "copied" : undefined} onClick={() => void copyGuide()}>
        {copied ? "Copied" : "Copy guide link"}
      </button>
      <a className="guide-home" href="/guide">
        Open shareable guide
      </a>
    </div>
  );
}

export function GuideDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="guide-title" onClick={onClose}>
      <div className="card" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="guide-title">Map guide</h2>
          <button type="button" className="modal-x" aria-label="Close map guide" onClick={onClose}>
            ×
          </button>
        </div>
        <MapGuide share />
        <button type="button" className="primary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
