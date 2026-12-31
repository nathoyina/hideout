import { clueHolds, clueYes } from "../src/game/clues";
import type { ClientAction, PlayerView } from "../src/game/types";

const base = process.env.HIDEOUT_URL ?? "http://127.0.0.1:43123";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(base + path, init);
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(`${path}: ${body.error ?? response.status}`);
  return body;
}

function post(path: string, body: unknown) {
  return api<{ token: string; view: PlayerView }>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function act(code: string, token: string, action: ClientAction) {
  const data = await api<{ view: PlayerView }>(`/api/rooms/${code}/action`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, action }),
  });
  return data.view;
}

async function read(code: string, token: string) {
  const data = await api<{ view: PlayerView }>(`/api/rooms/${code}?token=${encodeURIComponent(token)}`);
  return data.view;
}

function legalCube(view: PlayerView, playerId: string): number {
  if (!view.map || !view.you.clue) throw new Error("missing clue");
  for (const hex of view.map.hexes) {
    if (view.cubes[hex.id]) continue;
    if ((view.discs[hex.id] ?? []).includes(playerId)) continue;
    if (!clueHolds(view.map, view.you.clue, hex.id)) return hex.id;
  }
  throw new Error("no cube");
}

async function main() {
const host = await post("/api/rooms", { nickname: "Ada", mode: "normal" });
const code = host.view.code;
const guest = await post(`/api/rooms/${code}`, { nickname: "Bea" });
const third = await post(`/api/rooms/${code}`, { nickname: "Cy" });
const tokens = [host.token, guest.token, third.token];

for (const token of tokens) {
  await act(code, token, { type: "ready", ready: true });
}
await act(code, host.token, { type: "start" });

let view = await read(code, host.token);
if (view.reveal) throw new Error("reveal leaked at start");
if (JSON.stringify(view).includes("habitatId")) throw new Error("habitat leaked");

while (view.phase === "setup") {
  const actorToken = tokens.find((_, i) => view.players.filter((p) => !p.spectator)[i]?.id === view.turnPlayerId);
  // turnPlayerId is authoritative; find that player's token by reading each view.
  let placed = false;
  for (const token of tokens) {
    const mine = await read(code, token);
    if (mine.turnPlayerId === mine.you.id && mine.phase === "setup") {
      view = await act(code, token, { type: "setupCube", hexId: legalCube(mine, mine.you.id) });
      placed = true;
      break;
    }
  }
  if (!placed) throw new Error("setup stalled");
  void actorToken;
}

// Refresh reconnect: same token still sees the private clue and the board.
const refreshed = await read(code, guest.token);
if (!refreshed.you.clueText || refreshed.phase !== "play") throw new Error("reconnect failed");

const views = await Promise.all(tokens.map((token) => read(code, token)));
const sets = views.map((item) => {
  if (!item.map || !item.you.clue) throw new Error("clue missing");
  return clueYes(item.map, item.you.clue);
});
const habitat = [...sets[0]].find((id) => sets.every((set) => set.has(id)));
if (habitat === undefined) throw new Error("no shared hideout");

view = await read(code, host.token);
let guard = 0;
while (view.phase !== "finished" && guard < 12) {
  guard++;
  let acted = false;
  for (const token of tokens) {
    const mine = await read(code, token);
    if (mine.phase === "play" && mine.turnPlayerId === mine.you.id) {
      view = await act(code, token, { type: "search", hexId: habitat });
      acted = true;
      break;
    }
    if (mine.phase === "penalty" && mine.penaltyPlayerId === mine.you.id) {
      view = await act(code, token, { type: "penaltyCube", hexId: legalCube(mine, mine.you.id) });
      acted = true;
      break;
    }
  }
  if (!acted) throw new Error(`nobody could act in phase ${view.phase}`);
}

if (view.phase !== "finished" || view.reveal?.habitatId !== habitat) {
  throw new Error(`game did not finish cleanly: ${view.phase}`);
}
const winner = view.winnerId;
const clues = view.reveal.clues.length;

const spectator = await post(`/api/rooms/${code}`, { nickname: "Dee", spectator: true });
if (spectator.view.you.clue) throw new Error("spectator received a clue");
if (!spectator.view.reveal) throw new Error("spectator should see the reveal after the win");

view = await act(code, guest.token, { type: "rematch" });
if (view.phase !== "lobby" || view.reveal || view.map || view.you.clue) {
  throw new Error("rematch did not return the room to the lobby");
}
if (view.players.filter((player) => !player.spectator).some((player) => player.ready)) {
  throw new Error("seekers should ready up again after a rematch");
}

console.log(JSON.stringify({ code, habitat, winner, clues }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
