// Create a login, or change its password. The password is typed here, hidden,
// and only its salted hash is stored. It never appears on screen, in a file,
// or in any chat.
//
//   node --env-file=.env.local scripts/set-user.mjs            (production database)
//   node scripts/set-user.mjs --local                            (local development database)
import { randomBytes, scrypt } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const local = process.argv.includes("--local");
const ask = (q, hidden = false) =>
  new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (s) => rl.output.write(s.includes(q) ? s : "");
    rl.question(q, (a) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      res(a);
    });
  });
const hash = (pw) =>
  new Promise((res, rej) => {
    const salt = randomBytes(16);
    scrypt(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 32768 * 8 * 2 }, (e, k) =>
      e ? rej(e) : res(`scrypt$32768$8$1$${salt.toString("base64")}$${k.toString("base64")}`),
    );
  });

let run;
if (local) {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.WM_LOCAL_DB ?? path.join(os.homedir(), ".wishlist-manager", "pg"));
  await db.exec(fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8"));
  run = async (t, p) => (await db.query(t, p)).rows;
} else {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set. Run with --env-file=.env.local, or use --local.");
    process.exit(1);
  }
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);
  run = (t, p) => sql.query(t, p);
}

const username = (process.env.WM_USERNAME ?? (await ask("Username: "))).trim().toLowerCase();
if (!/^[a-z0-9._@-]{3,60}$/.test(username)) {
  console.error("Username must be 3-60 characters: letters, numbers, dot, dash, underscore or @.");
  process.exit(1);
}
const pw = process.env.WM_PASSWORD ?? (await ask("Password (hidden): ", true));
if (!process.env.WM_PASSWORD) {
  if (pw.length < 12) {
    console.error("Use at least 12 characters.");
    process.exit(1);
  }
  if (pw !== (await ask("Repeat password: ", true))) {
    console.error("The two passwords did not match. Nothing was changed.");
    process.exit(1);
  }
}
await run(
  "insert into users (username, password_hash) values ($1, $2) on conflict (username) do update set password_hash = excluded.password_hash",
  [username, await hash(pw)],
);
// Changing a password signs that user out everywhere.
await run("delete from sessions where username = $1", [username]);
await run("delete from login_attempts where key = $1", [`u:${username}`]);
console.log(`Saved login "${username}" in the ${local ? "local" : "production"} database.`);
process.exit(0);
