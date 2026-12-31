import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { RuleError } from "@/game/engine";
import type { GameState } from "@/game/types";
import { matchEtag } from "@/lib/blob-etag";

export type StoredRoom = { state: GameState; etag: string };

function roomPath(code: string): string {
  return `rooms/${code}.json`;
}

export function blobRoomsEnabled(): boolean {
  const databaseUrl =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    "";
  return databaseUrl === "" && (process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "") !== "";
}

async function readJson(stream: ReadableStream<Uint8Array>): Promise<GameState> {
  const text = await new Response(stream).text();
  return JSON.parse(text) as GameState;
}

export async function readBlobRoom(code: string): Promise<StoredRoom | null> {
  const result = await get(roomPath(code), { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return { state: await readJson(result.stream), etag: result.blob.etag };
}

export async function insertBlobRoom(state: GameState): Promise<void> {
  try {
    await put(roomPath(state.code), JSON.stringify(state), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/json",
      cacheControlMaxAge: 0,
      ttlDays: 2,
    });
  } catch (error) {
    if (error instanceof Error && /already exists/i.test(error.message)) {
      throw new RuleError("The room changed. Try again.");
    }
    throw error;
  }
}

export async function updateBlobRoom(state: GameState, etag: string): Promise<void> {
  try {
    await put(roomPath(state.code), JSON.stringify(state), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 0,
      ttlDays: 2,
      ifMatch: matchEtag(etag),
    });
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) {
      throw new RuleError("The room changed. Try again.");
    }
    throw error;
  }
}
