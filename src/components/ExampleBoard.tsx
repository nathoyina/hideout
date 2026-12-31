import { EXAMPLE_CUBES, EXAMPLE_DISCS, EXAMPLE_MAP, EXAMPLE_PLAYERS } from "@/game/example";
import { HexBoard } from "./HexBoard";

/** A picture of a game in progress, drawn by the real board. Scrolling and taps pass through it. */
export function ExampleBoard() {
  return (
    <figure className="example-board">
      <HexBoard
        still
        map={EXAMPLE_MAP}
        cubes={EXAMPLE_CUBES}
        discs={EXAMPLE_DISCS}
        players={EXAMPLE_PLAYERS}
        selected={null}
        shade={null}
        highlight={null}
        habitatId={null}
      />
      <figcaption className="muted">
        An example game, partway through. Each color is one seeker. A disc means their clue allows the space, and a cube
        means it rules the space out.
      </figcaption>
    </figure>
  );
}
