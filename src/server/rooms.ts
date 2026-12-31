import { createHash, randomBytes, randomUUID } from "node:crypto";
import { addRobot, applyAction, createLobby, freeColor, robotUp, RuleError } from "@/game/engine";
import { robotMove } from "@/game/robot";
import { viewFor } from "@/game/view";
import type { ClientAction, GameMode, GameState, PlayerView, Seat } from "@/game/types";
import { blobRoomsEnabled, insertBlobRoom, readBlobRoom, updateBlobRoom } from "@/lib/blob-rooms";
import { sql } from "@/lib/db";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Long enough to see each robot move land before the next one. */
const ROBOT_PAUSE_MS = 1500;
const STARTING_ROBOTS = 2;

const cache = globalThis as unknown as { roomLock?: Promise<void> };

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const previous = cache.roomLock ?? Promise.resolve();
  let release: () => void = () => undefined;
  cache.roomLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  return previous.then(fn).finally(release);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function cleanNickname(raw: unknown): string {
  const nickname = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 18);
  if (nickname.length < 1) throw new RuleError("Enter a nickname");
  return nickname;
}

function cleanCode(raw: string): string {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) throw new RuleError("Room codes are 4 characters");
  return code;
}

function newCode(): string {
  const bytes = randomBytes(4);
  let code = "";
  for (let i = 0; i < 4; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

function newToken(): string {
  return randomBytes(18).toString("base64url");
}

async function load(code: string): Promise<{ state: GameState; etag?: string }> {
  if (blobRoomsEnabled()) {
    const stored = await readBlobRoom(code);
    if (!stored) throw new RuleError("No room with that code");
    return stored;
  }
  const rows = await sql<{ state: GameState }>("select state from rooms where code = $1", [code]);
  if (!rows[0]) throw new RuleError("No room with that code");
  const state = rows[0].state;
  if (typeof state === "string") return { state: JSON.parse(state) as GameState };
  return { state };
}

async function roomTaken(code: string): Promise<boolean> {
  if (blobRoomsEnabled()) return (await readBlobRoom(code)) !== null;
  const existing = await sql("select code from rooms where code = $1", [code]);
  return Boolean(existing[0]);
}

async function save(state: GameState, expectedVersion: number | null, etag?: string) {
  state.version = (expectedVersion ?? 0) + 1;
  if (blobRoomsEnabled()) {
    if (expectedVersion === null) {
      await insertBlobRoom(state);
      return;
    }
    if (!etag) throw new RuleError("The room changed. Try again.");
    await updateBlobRoom(state, etag);
    return;
  }
  if (expectedVersion === null) {
    await sql("insert into rooms (code, state, version) values ($1, $2::jsonb, $3)", [
      state.code,
      JSON.stringify(state),
      state.version,
    ]);
    return;
  }
  const rows = await sql<{ code: string }>(
    "update rooms set state = $2::jsonb, version = $3, updated_at = now() where code = $1 and version = $4 returning code",
    [state.code, JSON.stringify(state), state.version, expectedVersion],
  );
  if (!rows[0]) throw new RuleError("The room changed. Try again.");
}

/** Someone else saved the room first. */
function isConflict(error: unknown): boolean {
  return error instanceof RuleError && error.message === "The room changed. Try again.";
}

function seatForToken(state: GameState, token: string): Seat {
  const hash = hashToken(token);
  const seat = state.seats.find((s) => s.tokenHash === hash);
  if (!seat) throw new RuleError("Reconnect with the same browser, or join again");
  return seat;
}

export async function createRoom(
  nicknameRaw: unknown,
  modeRaw: unknown,
  withRobots: boolean,
): Promise<{ token: string; view: PlayerView }> {
  return withLock(async () => {
    const nickname = cleanNickname(nicknameRaw);
    const mode: GameMode = modeRaw === "advanced" ? "advanced" : "normal";
    if (!blobRoomsEnabled()) {
      await sql("delete from rooms where updated_at < now() - interval '2 days'");
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = newCode();
      if (await roomTaken(code)) continue;
      const token = newToken();
      const host: Seat = {
        id: randomUUID(),
        tokenHash: hashToken(token),
        nickname,
        color: "crimson",
        ready: false,
        connected: true,
        spectator: false,
        clue: null,
      };
      const state = createLobby(code, host, mode);
      if (withRobots) {
        host.ready = true;
        for (let i = 0; i < STARTING_ROBOTS; i++) addRobot(state);
      }
      await save(state, null);
      return { token, view: viewFor(state, host.id) };
    }
    throw new RuleError("Could not open a room");
  });
}

export async function joinRoom(
  codeRaw: string,
  nicknameRaw: unknown,
  spectator: boolean,
): Promise<{ token: string; view: PlayerView }> {
  return withLock(async () => {
    const code = cleanCode(codeRaw);
    const nickname = cleanNickname(nicknameRaw);
    for (let attempt = 0; attempt < 4; attempt++) {
      const loaded = await load(code);
      const state = loaded.state;
      const expected = state.version;
      const players = state.seats.filter((s) => !s.spectator);
      const asSpectator = spectator || state.phase !== "lobby" || players.length >= 5;
      if (!asSpectator && state.phase !== "lobby") throw new RuleError("That search has already started");
      const token = newToken();
      const seat: Seat = {
        id: randomUUID(),
        tokenHash: hashToken(token),
        nickname,
        color: freeColor(state),
        ready: false,
        connected: true,
        spectator: asSpectator,
        clue: null,
      };
      state.seats.push(seat);
      try {
        await save(state, expected, loaded.etag);
        return { token, view: viewFor(state, seat.id) };
      } catch (error) {
        if (!isConflict(error) || attempt === 3) throw error;
      }
    }
    throw new RuleError("The room changed. Try again.");
  });
}

export async function readRoom(codeRaw: string, token: string): Promise<PlayerView> {
  const code = cleanCode(codeRaw);
  let { state } = await load(code);
  const seat = seatForToken(state, token);
  if (robotDue(state)) state = await playRobot(code);
  return viewFor(state, seat.id);
}

function robotDue(state: GameState): boolean {
  return robotUp(state) !== null && Date.now() - (state.movedAt ?? 0) >= ROBOT_PAUSE_MS;
}

/** Plays one robot move. Nothing runs between requests here, so whoever is polling the room drives the robots. */
async function playRobot(code: string): Promise<GameState> {
  return withLock(async () => {
    const { state, etag } = await load(code);
    const robot = robotUp(state);
    if (!robot || !robotDue(state)) return state;
    const move = robotMove(viewFor(state, robot.id));
    if (!move) return state;
    const next = applyAction(state, robot.id, move);
    next.movedAt = Date.now();
    try {
      await save(next, state.version, etag);
      return next;
    } catch (error) {
      if (isConflict(error)) return (await load(code)).state;
      throw error;
    }
  });
}

export async function actRoom(codeRaw: string, token: string, action: ClientAction): Promise<PlayerView> {
  return withLock(async () => {
    const code = cleanCode(codeRaw);
    for (let attempt = 0; attempt < 4; attempt++) {
      const loaded = await load(code);
      const state = loaded.state;
      const expected = state.version;
      const seat = seatForToken(state, token);
      const next = applyAction(state, seat.id, action);
      next.movedAt = Date.now();
      try {
        await save(next, expected, loaded.etag);
        return viewFor(next, seat.id);
      } catch (error) {
        if (!isConflict(error) || attempt === 3) throw error;
      }
    }
    throw new RuleError("The room changed. Try again.");
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof RuleError) return error.message;
  if (error instanceof Error && error.message.startsWith("No room")) return error.message;
  return "Something went wrong";
}
