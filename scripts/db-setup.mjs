// Creates the tables in the production database and loads the imported
// wishlist history from ./seed. Safe to run again: existing rows are kept.
//   node --env-file=.env.local scripts/db-setup.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run with --env-file=.env.local.");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);
const schema = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
// Comments come out first: they may contain semicolons.
for (const stmt of schema.replace(/--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean)) await sql.query(stmt);
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, "seed", f), "utf8"));
const batch = async (rows, make) => {
  for (let i = 0; i < rows.length; i += 50) await sql.transaction(rows.slice(i, i + 50).map((r, k) => make(r, i + k)));
};
await batch(read("offers.json"), (o, i) => sql.query("insert into seed_offers (id, pos, data) values ($1, $2, $3::jsonb) on conflict (id) do nothing", [o.id, i, JSON.stringify(o)]));
await batch(read("uploads.json"), (u, i) => sql.query("insert into seed_uploads (pos, data) values ($1, $2::jsonb) on conflict (pos) do nothing", [i, JSON.stringify(u)]));
await batch(read("review.json"), (r, i) => sql.query("insert into seed_review (id, pos, data) values ($1, $2, $3::jsonb) on conflict (id) do nothing", [`imp_${i}`, i, JSON.stringify(r)]));
const [c] = await sql.query("select (select count(*) from seed_offers)::int as offers, (select count(*) from seed_uploads)::int as uploads, (select count(*) from users)::int as users");
console.log(`Database ready: ${c.offers} offers, ${c.uploads} uploads, ${c.users} login(s).`);
