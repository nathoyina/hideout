# Hideout

Hideout is an online deduction game for 3 to 5 friends. Each player holds one private clue about where a creature dens. Together the clues name a single space on a shared hex map. Ask, mark, and search until someone finds it.

This game is referenced from Cryptid. It uses hidden-clue deduction on a modular hex map.

## Play

```bash
npm install
npm test
npm run dev
```

Open http://127.0.0.1:43123. Create a room, share the link, and have each friend join with a nickname. The map guide at `/guide` shows which picture is which: a dark purple hex is swamp, a dashed outline is bear territory, and so on.

## Rules in brief

- Normal mode uses positive clues. Structures are white, green, or blue. Advanced mode also uses “the hideout is not…” clues and black structures.
- A disc means a clue still allows that space. A cube means a clue rules it out.
- On a turn, ask another player about a space, or search a space your own clue allows.
- **Clues** in the game menu lists every clue the current mode can deal, grouped by type.
- **Play with robots** starts a room with two robots. The host can add or remove robots before the search starts.
- After a search ends, any seeker can tap **Play again**. The same room returns to the lobby for another game.
- The server marks every answer from the private clues, so nobody can mis-mark a space.

## Design system

Open `/design-system` to see every button, spacing step, color and text size the game uses.

- `src/design/tokens.css` holds the sizes and colors. Spacing and button heights are multiples of 4px, and buttons sit 8px apart.
- `src/design/ui.tsx` holds the buttons, choices, color pickers and dialogs. Screens use these instead of a raw `<button>`.
- `src/design/board-palette.ts` holds the map colors shared by the 3D map, the flat map and the guide.
- `tests/design-system.test.ts` fails when a margin, padding or gap skips the tokens.

## 3D map

The map is drawn with three.js in `src/components/board3d`. The home page shows a fixed example game from `src/game/example.ts` with the same board. Browsers without WebGL get the flat map in `src/components/FlatBoard.tsx`.
