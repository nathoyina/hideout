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
- The server marks every answer from the private clues, so nobody can mis-mark a space.
