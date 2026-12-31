import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const EMBEDDED_MIGRATIONS = [
  {
    name: "001_rooms.sql",
    sql: `create table if not exists rooms (
  code text primary key,
  state jsonb not null,
  version integer not null,
  updated_at timestamptz not null default now()
);`,
  },
];

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  dbReady?: Promise<void>;
};

function connectionString(): string {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    ""
  );
}

function localDataDir(): string | undefined {
  if (process.env.VERCEL) return "/tmp/hideout-pglite";
  if (process.env.NODE_ENV === "production") return undefined;
  return ".pglite";
}

async function migrationList(): Promise<{ name: string; sql: string }[]> {
  const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
  if (files.length === 0) return EMBEDDED_MIGRATIONS;
  const loaded = [];
  for (const file of files) {
    loaded.push({ name: file, sql: await readFile(`migrations/${file}`, "utf8") });
  }
  return loaded;
}

async function applyMigrations(run: (sql: string, params?: unknown[]) => Promise<{ rows: { name: string }[] }>, exec: (sql: string) => Promise<unknown>) {
  await exec("create table if not exists schema_migrations (name text primary key)");
  const done = new Set((await run("select name from schema_migrations")).rows.map((r) => r.name));
  for (const migration of await migrationList()) {
    if (done.has(migration.name)) continue;
    await exec(migration.sql);
    await run("insert into schema_migrations (name) values ($1)", [migration.name]);
  }
}

async function ensurePostgres(): Promise<pg.Pool> {
  const databaseUrl = connectionString();
  cache.dbPool ??= new pg.Pool({
    connectionString: databaseUrl,
    max: 5,
    ssl: databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1") ? undefined : { rejectUnauthorized: false },
  });
  cache.dbReady ??= applyMigrations(
    (text, params = []) => cache.dbPool!.query(text, params),
    (text) => cache.dbPool!.query(text),
  ).catch((error: unknown) => {
    cache.dbReady = undefined;
    throw error;
  });
  await cache.dbReady;
  return cache.dbPool;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (connectionString() !== "") {
    const pool = await ensurePostgres();
    return (await pool.query(text, params)).rows as T[];
  }
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(localDataDir());
  try {
    await applyMigrations(
      (text, params = []) => db.query<{ name: string }>(text, params),
      (text) => db.exec(text),
    );
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
