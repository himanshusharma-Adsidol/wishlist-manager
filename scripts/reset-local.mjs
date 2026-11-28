// Clears everything the team added in the LOCAL development database (uploads, review changes, sessions, attempts).
// The imported history and logins are kept. Never touches production.
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite(process.env.WM_LOCAL_DB ?? path.join(os.homedir(), ".wishlist-manager", "pg"));
await db.exec("delete from requests; delete from review; delete from uploads; delete from review_closed; delete from vertical_overrides; delete from sessions; delete from login_attempts; delete from linkedin_links; delete from advertiser_lists; delete from publisher_aliases;");
const r = await db.query("select (select count(*) from seed_offers)::int as offers, (select count(*) from users)::int as users");
console.log("local database reset:", JSON.stringify(r.rows[0]));
await db.close();
