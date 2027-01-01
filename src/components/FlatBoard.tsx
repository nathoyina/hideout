"use client";

import { useEffect, useRef, useState } from "react";
import type { BoardMap, PlayerColorId } from "@/game/types";
import { PLAYER_COLORS } from "@/game/types";
import { BOARD_COLOR, STRUCTURE_COLOR, TERRAIN_COLOR } from "@/design/board-palette";
import { Button } from "@/design/ui";

const COLOR_HEX: Record<PlayerColorId, string> = Object.fromEntries(
  PLAYER_COLORS.map((c) => [c.id, c.hex]),
) as Record<PlayerColorId, string>;

const SIZE = 22;

function hexPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return pts.join(" ");
}

function center(col: number, row: number) {
  const w = Math.sqrt(3) * SIZE;
  return {
    x: w * (col + 0.5 * (row & 1)) + w,
    y: SIZE * 1.5 * row + SIZE * 1.4,
  };
}

const BOARD_W = Math.sqrt(3) * SIZE * 13.2;
const BOARD_H = SIZE * 1.5 * 9 + SIZE * 2.2;

/** The SVG map, for browsers without WebGL. */
export function FlatBoard({
  map,
  cubes,
  discs,
  players,
  selected,
  shade,
  highlight,
  habitatId,
  onSelect,
  still,
}: {
  map: BoardMap;
  cubes: Record<number, string>;
  discs: Record<number, string[]>;
  players: { id: string; color: PlayerColorId }[];
  selected: number | null;
  shade: Set<number> | null;
  highlight: Set<number> | null;
  habitatId: number | null;
  onSelect?: (hexId: number) => void;
  still?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [fitted, setFitted] = useState(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    x: number;
    y: number;
    scale: number;
    dist: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  function fit() {
    const el = wrapRef.current;
    if (!el) return;
    const scale = Math.min(el.clientWidth / BOARD_W, el.clientHeight / BOARD_H) * 0.98;
    setView({
      x: (el.clientWidth - BOARD_W * scale) / 2,
      y: (el.clientHeight - BOARD_H * scale) / 2,
      scale,
    });
  }

  useEffect(() => {
    fit();
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(el);
    return () => observer.disconnect();
    // Fit when the board first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  function colorOf(playerId: string): string {
    const player = players.find((p) => p.id === playerId);
    return player ? COLOR_HEX[player.color] : "#222";
  }

  function hitHex(clientX: number, clientY: number): number | null {
    const el = wrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const current = viewRef.current;
    const x = (clientX - rect.left - current.x) / current.scale;
    const y = (clientY - rect.top - current.y) / current.scale;
    let best: number | null = null;
    let bestDist = SIZE * 0.95;
    for (const hex of map.hexes) {
      const c = center(hex.col, hex.row);
      const dist = Math.hypot(c.x - x, c.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = hex.id;
      }
    }
    return best;
  }

  return (
    <div className={still ? "board-wrap board-still" : "board-wrap"} ref={wrapRef}>
      <svg
        className="board"
        width="100%"
        height="100%"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          const pts = [...pointers.current.values()];
          const current = viewRef.current;
          gesture.current = {
            x: current.x,
            y: current.y,
            scale: current.scale,
            dist: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0,
            startX: event.clientX,
            startY: event.clientY,
            moved: false,
          };
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId) || !gesture.current) return;
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          const pts = [...pointers.current.values()];
          if (pts.length >= 2) {
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const base = gesture.current.dist || dist;
            const nextScale = Math.min(3.4, Math.max(0.4, gesture.current.scale * (dist / base)));
            gesture.current.moved = true;
            setView((prev) => ({ ...prev, scale: nextScale }));
            return;
          }
          const dx = event.clientX - gesture.current.startX;
          const dy = event.clientY - gesture.current.startY;
          if (Math.hypot(dx, dy) > 8) gesture.current.moved = true;
          if (!gesture.current.moved) return;
          setView({
            x: gesture.current.x + dx,
            y: gesture.current.y + dy,
            scale: gesture.current.scale,
          });
        }}
        onPointerUp={(event) => {
          const moved = gesture.current?.moved ?? false;
          pointers.current.delete(event.pointerId);
          if (pointers.current.size === 0) gesture.current = null;
          if (moved) return;
          const hexId = hitHex(event.clientX, event.clientY);
          if (hexId !== null) onSelect?.(hexId);
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size === 0) gesture.current = null;
        }}
        onWheel={(event) => {
          event.preventDefault();
          const factor = event.deltaY > 0 ? 0.92 : 1.08;
          setView((prev) => ({ ...prev, scale: Math.min(3.4, Math.max(0.4, prev.scale * factor)) }));
        }}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <rect x={-48} y={-48} width={BOARD_W + 96} height={BOARD_H + 96} fill={BOARD_COLOR.sea} />
          {map.hexes.map((hex) => {
            const { x, y } = center(hex.col, hex.row);
            const dim = Boolean(shade?.has(hex.id));
            const lit = Boolean(highlight?.has(hex.id));
            return (
              <g key={hex.id} className="hex">
                <polygon
                  points={hexPoints(x, y, SIZE - 1.1)}
                  fill={TERRAIN_COLOR[hex.terrain]}
                  opacity={dim ? 0.38 : 1}
                  stroke={hex.id === selected ? "#f6f1e6" : lit ? "#ffe08a" : "#1c2822"}
                  strokeWidth={hex.id === selected ? 2.6 : lit ? 4 : 1}
                />
                {lit && (
                  <polygon
                    points={hexPoints(x, y, SIZE - 1.1)}
                    fill="#ffe08a"
                    opacity="0.42"
                    stroke="none"
                  />
                )}
                {hex.territory === "otter" && (
                  <polygon
                    points={hexPoints(x, y, SIZE - 4.2)}
                    fill="none"
                    stroke={BOARD_COLOR.otter}
                    strokeWidth="1.6"
                    strokeDasharray="3 2"
                  />
                )}
                {hex.territory === "macaque" && (
                  <polygon points={hexPoints(x, y, SIZE - 4.2)} fill="none" stroke={BOARD_COLOR.macaque} strokeWidth="1.8" />
                )}
                {hex.structure?.kind === "hdb" && (
                  <g>
                    <rect
                      x={x - 4.2}
                      y={y - 10}
                      width="8.4"
                      height="16"
                      rx="0.8"
                      fill={STRUCTURE_COLOR[hex.structure.color]}
                      stroke="#1c2822"
                      strokeWidth="0.8"
                    />
                    <path
                      d={`M${x - 3.2} ${y - 6}h6.4M${x - 3.2} ${y - 2.5}h6.4M${x - 3.2} ${y + 1}h6.4`}
                      stroke="#1c2822"
                      strokeWidth="0.6"
                    />
                  </g>
                )}
                {hex.structure?.kind === "shophouse" && (
                  <polygon
                    points={`${x},${y - 9} ${x + 8},${y - 1} ${x + 5.4},${y - 1} ${x + 5.4},${y + 6} ${x - 5.4},${y + 6} ${x - 5.4},${y - 1} ${x - 8},${y - 1}`}
                    fill={STRUCTURE_COLOR[hex.structure.color]}
                    stroke="#1c2822"
                    strokeWidth="0.8"
                  />
                )}
                {(discs[hex.id] ?? []).map((playerId, index) => (
                  <circle
                    key={`${playerId}-${index}`}
                    cx={x - 8 + (index % 4) * 5}
                    cy={y + 8}
                    r="4.2"
                    fill={colorOf(playerId)}
                    stroke="#f6f1e6"
                    strokeWidth="0.8"
                  />
                ))}
                {cubes[hex.id] && (
                  <rect
                    x={x - 5}
                    y={y - 5}
                    width="10"
                    height="10"
                    rx="1.5"
                    fill={colorOf(cubes[hex.id])}
                    stroke="#f6f1e6"
                    strokeWidth="1"
                  />
                )}
                {habitatId === hex.id && <circle cx={x} cy={y} r="7" fill="none" stroke="#f6f1e6" strokeWidth="2" />}
              </g>
            );
          })}
        </g>
      </svg>
      {!still && (
        <div className="board-tools">
          <Button
            size="sm"
            done={fitted}
            onClick={() => {
              fit();
              setFitted(true);
              window.setTimeout(() => setFitted(false), 1200);
            }}
          >
            {fitted ? "Fitted" : "Fit"}
          </Button>
        </div>
      )}
    </div>
  );
}
