"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useRef, useState } from "react";
import type { BoardMap, PlayerColorId } from "@/game/types";
import { PLAYER_COLORS } from "@/game/types";
import { FlatBoard } from "./FlatBoard";

const Board3D = dynamic(() => import("./board3d/Board3D"), {
  ssr: false,
  loading: () => (
    <div className="board-wrap board-loading" role="status">
      Setting up the map…
    </div>
  ),
});

/** Polling hands us an equal but new map every time. Keep the first one so the board is not rebuilt. */
function useSameMap(map: BoardMap): BoardMap {
  const kept = useRef(map);
  if (kept.current !== map && JSON.stringify(kept.current) !== JSON.stringify(map)) kept.current = map;
  return kept.current;
}

export function HexBoard(props: {
  map: BoardMap;
  cubes: Record<number, string>;
  discs: Record<number, string[]>;
  players: { id: string; color: PlayerColorId }[];
  selected: number | null;
  shade: Set<number> | null;
  highlight: Set<number> | null;
  habitatId: number | null;
  onSelect?: (hexId: number) => void;
  /** Just a picture: no map tools, and the page scrolls normally over it. */
  still?: boolean;
}) {
  const [flat, setFlat] = useState(false);
  const showFlat = useCallback(() => setFlat(true), []);
  const map = useSameMap(props.map);
  const playerColor = useMemo(
    () =>
      Object.fromEntries(
        props.players.map((player) => [player.id, PLAYER_COLORS.find((c) => c.id === player.color)?.hex ?? "#222222"]),
      ),
    [props.players],
  );

  if (flat) return <FlatBoard {...props} map={map} />;
  const { cubes, discs, selected, shade, highlight, habitatId } = props;
  return (
    <Board3D
      map={map}
      state={{ cubes, discs, playerColor, selected, shade, highlight, habitatId }}
      onSelect={props.onSelect}
      still={props.still}
      onUnsupported={showFlat}
    />
  );
}
