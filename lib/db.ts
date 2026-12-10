// Database access. In production DATABASE_URL points at a hosted Postgres
// database (Neon, Supabase, etc.). On a developer machine with no DATABASE_URL,
// an embedded Postgres (PGlite) stores data in ./.localdb instead.

type Row = Record<string, unknown>;

export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS invitees (
  email       TEXT PRIMARY KEY,
  name        TEXT,
  serial      INTEGER UNIQUE CHECK (serial > 0),
  chosen_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reserved_serials (
  serial      INTEGER PRIMARY KEY CHECK (serial > 0),
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_codes (
  email       TEXT PRIMARY KEY,
  code_hash   TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT
);

CREATE TABLE IF NOT EXISTS serial_history (
  id          SERIAL PRIMARY KEY,
  email       TEXT NOT NULL,
  old_serial  INTEGER,
  new_serial  INTEGER,
  actor       TEXT NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

const globalForDb = globalThis as unknown as { __serialPickerDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!globalForDb.__serialPickerDb) {
    globalForDb.__serialPickerDb = connect().catch((err) => {
      globalForDb.__serialPickerDb = undefined;
      throw err;
    });
  }
  return globalForDb.__serialPickerDb;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL || "";

  if (!url || url.startsWith("pglite:")) {
    if (process.env.VERCEL) {
      throw new Error("DATABASE_URL must point to a hosted Postgres database in production.");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = url ? url.slice("pglite:".length) : "./.localdb";
    const pg = new PGlite(dir);
    await pg.waitReady;
    await pg.exec(SCHEMA);
    return {
      query: ((sql: string, params?: unknown[]) => pg.query(sql, params as unknown[])) as Db["query"],
    };
  }

  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 5 });
  await pool.query(SCHEMA);
  return {
    query: ((sql: string, params?: unknown[]) => pool.query(sql, params as unknown[])) as Db["query"],
  };
}

/** Postgres error code for a unique-constraint violation (e.g. serial already taken). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23505";
}
