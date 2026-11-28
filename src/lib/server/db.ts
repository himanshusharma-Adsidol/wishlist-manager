import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * One small query interface over two Postgres engines:
 *  - production: Neon over HTTPS, from DATABASE_URL
 *  - local development: an embedded Postgres stored in ./data/pg, set up and
 *    seeded automatically so the panel runs with no database to install.
 * All SQL is parameterised; values never get concatenated into a statement.
 */
export interface Query {
  text: string;
  params?: unknown[];
}
interface Engine {
  query<T>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs all statements in one transaction: all succeed or none do. */
  tx(queries: Query[]): Promise<void>;
}

const g = globalThis as unknown as { __wmDb?: Promise<Engine>; __wmMigrated?: Promise<void> };

const MIGRATIONS = `
create table if not exists prts (
  id text primary key,
  prt text not null,
  linkedin text,
  date_added date not null default current_date,
  status text not null default 'Approaching',
  notes text
);
create index if not exists prts_status_idx on prts (status);
`;

async function migrate() {
  if (!g.__wmMigrated) {
    g.__wmMigrated = (async () => {
      const stmts = MIGRATIONS.split(";").map((s) => s.trim()).filter(Boolean);
      for (const stmt of stmts) { await query(stmt); }
    })();
  }
  await g.__wmMigrated;
}

export { migrate };

async function neonEngine(url: string): Promise<Engine> {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
    tx: async (queries) => {
      await sql.transaction(queries.map((x) => sql.query(x.text, x.params ?? [])));
    },
  };
}

async function localEngine(): Promise<Engine> {
  const { PGlite } = await import("@electric-sql/pglite");
  // Kept outside the project folder: the dev server watches the project and would reload on every write.
  // Built from the environment at run time so the dev server's file tracing does not watch it
  // (a watched database folder makes every query look like a code change and reloads the page).
  const dir = process.env.WM_LOCAL_DB || [process.env.HOME || os.tmpdir(), ".wishlist-manager", "pg"].join("/");
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.exec(fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8"));
  const engine: Engine = {
    query: async <T,>(text: string, params: unknown[] = []) => (await db.query(text, params)).rows as T[],
    tx: async (queries) => {
      await db.transaction(async (t) => {
        for (const x of queries) await t.query(x.text, x.params ?? []);
      });
    },
  };
  // First run: load the imported history from /seed.
  const [{ n }] = await engine.query<{ n: number }>("select count(*)::int as n from seed_offers");
  if (n === 0) await engine.tx(seedQueries(path.join(process.cwd(), "seed")));
  return engine;
}

/** Statements that load the imported sheet into the seed tables. Shared with scripts/db-setup.mjs in spirit. */
export function seedQueries(dir: string): Query[] {
  const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Record<string, unknown>[];
  const out: Query[] = [];
  read("offers.json").forEach((o, i) =>
    out.push({ text: "insert into seed_offers (id, pos, data) values ($1, $2, $3::jsonb) on conflict (id) do nothing", params: [o.id, i, JSON.stringify(o)] }),
  );
  read("uploads.json").forEach((u, i) =>
    out.push({ text: "insert into seed_uploads (pos, data) values ($1, $2::jsonb) on conflict (pos) do nothing", params: [i, JSON.stringify(u)] }),
  );
  read("review.json").forEach((r, i) =>
    out.push({ text: "insert into seed_review (id, pos, data) values ($1, $2, $3::jsonb) on conflict (id) do nothing", params: [`imp_${i}`, i, JSON.stringify(r)] }),
  );
  return out;
}

function engine(): Promise<Engine> {
  if (!g.__wmDb) {
    const url = process.env.DATABASE_URL;
    if (url) g.__wmDb = neonEngine(url);
    else if (process.env.VERCEL || (process.env.NODE_ENV === "production" && process.env.WM_ALLOW_LOCAL_DB !== "1")) {
      // Never fall back to local files on a deployed server.
      g.__wmDb = Promise.reject(new Error("DATABASE_URL is not set."));
    } else g.__wmDb = localEngine();
    g.__wmDb.catch(() => {
      g.__wmDb = undefined;
    });
  }
  return g.__wmDb;
}

export const query = async <T,>(text: string, params?: unknown[]) => (await engine()).query<T>(text, params);
export const tx = async (queries: Query[]) => (await engine()).tx(queries);
