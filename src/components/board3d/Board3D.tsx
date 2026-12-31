"use client";

import { useEffect, useRef, useState } from "react";
import { Button, ButtonGroup } from "@/design/ui";
import type { BoardMap } from "@/game/types";
import type { BoardState } from "./model";
import { BoardScene } from "./scene";

export default function Board3D({
  map,
  state,
  onSelect,
  still,
  onUnsupported,
}: {
  map: BoardMap;
  state: BoardState;
  onSelect?: (hexId: number) => void;
  still?: boolean;
  onUnsupported: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BoardScene | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [topDown, setTopDown] = useState(false);
  const [fitted, setFitted] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    try {
      scene.current = new BoardScene(host.current, map, (hexId) => select.current?.(hexId));
    } catch (error) {
      console.warn("3D board unavailable, showing the flat map", error);
      onUnsupported();
      return;
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [map, onUnsupported]);

  useEffect(() => {
    scene.current?.setState(state);
  });

  useEffect(() => {
    if (!fitted) return;
    const timer = window.setTimeout(() => setFitted(false), 1200);
    return () => window.clearTimeout(timer);
  }, [fitted]);

  return (
    <div className={still ? "board-wrap board-still" : "board-wrap"} ref={host}>
      {!still && (
        <div className="board-tools">
          <ButtonGroup label="Map view">
            <Button
              size="sm"
              pressed={topDown}
              onClick={() => {
                setTopDown(!topDown);
                scene.current?.setTopDown(!topDown);
              }}
            >
              Top view
            </Button>
            <Button
              size="sm"
              done={fitted}
              onClick={() => {
                scene.current?.fit();
                setFitted(true);
              }}
            >
              {fitted ? "Fitted" : "Fit"}
            </Button>
          </ButtonGroup>
        </div>
      )}
    </div>
  );
}
