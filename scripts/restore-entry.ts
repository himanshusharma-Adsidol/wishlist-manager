// Rebuilds the panel's data in an empty database from the local backups.
// Works against whatever DATABASE_URL points at (or the local test database when it is not set).
//   advertiser lists: the newest data/backup-advertiser-lists-*.json (every offer, hidden marks included)
//   wishlist uploads made in the panel: the newest data/backup-wishlist-*.json
// The seed history comes from `scripts/db-setup.mjs`; the Aug-Oct workbook is re-imported by `import-wishlist`.
// Safe to run twice: rows that already exist are left alone. Dry run unless --apply.
import fs from "node:fs";
import { query, tx, type Query } from "../src/lib/server/db";

const APPLY = process.argv.includes("--apply");
const SHEETS = {
  adgrowth: "https://docs.google.com/spreadsheets/d/1lP1kG7Yl16AeTgUoA7Xm560xSw31IaxqAiXjVGkA8n8/edit?usp=sharing",
  iconpeak: "https://docs.google.com/spreadsheets/d/1na7nPK85hAeUXdWznQuElWKS6BS5CYsUVW-4dR80fHM/edit?gid=0#gid=0",
  adzplug: "https://docs.google.com/spreadsheets/d/1RIZ4A0gwsH1HFXSfaiNsOM0blfp8dIXIgsltsxzn2FE/edit?gid=0#gid=0",
  appadmedia: "https://docs.google.com/spreadsheets/d/1sIgcqyALBqOTr-N6Z2l0t71qE3_NLhV0c5Cn41hCD9s/edit?gid=0#gid=0",
  newage: "https://docs.google.com/spreadsheets/u/1/d/19yZm5q1UqDOqKAhBiZ5iSDcu802-CMwd7LwgXke5IJ4/edit?gid=0#gid=0",
  "x-partners": "https://docs.google.com/spreadsheets/d/14T-V5iKPhYBcWXJT2iTfbVuDFYezW2x13HHr4jkEbls/edit?gid=1221033415#gid=1221033415",
  scalio: "https://docs.google.com/spreadsheets/d/1lfpbi7no4RzsM_ijSbko-TCYAPnTFBYY9NPXaO0UNqU/edit?gid=1300045709#gid=1300045709",
  vytomi: "https://docs.google.com/spreadsheets/d/1dmPCg641-gUrqtupOPCZRYau4Da3UfeJGP6_JU4TbYU/edit?gid=1908606945#gid=1908606945",
  helios: "https://docs.google.com/spreadsheets/d/1dVxVmF3rLd-COpQtwO6GMukFENh3eDBROnxOOst2qKo/edit?usp=drivesdk",
  "mini digital": "https://docs.google.com/spreadsheets/d/1_5iEePXEWaUr8LVbvmHbWzoFXk1wAPTjX4Dr_4cYF7Q/edit?gid=0#gid=0",
  vserv: "https://docs.google.com/spreadsheets/d/184eI2ccFcKrtrLsZJNrXttK7q0a2frgKPJdtcfLkZ5k/edit?gid=0#gid=0",
  appssociate: "https://docs.google.com/spreadsheets/d/1OtD9Yt3iAFqWJ82YHEVY5KxnIui1QC3MV3O3n1XZWqs/edit?gid=523718034#gid=523718034",
  apptmedia: "https://docs.google.com/spreadsheets/d/1qXUMtm2Dd2tMrDIRGj5CYDlgva4czK-L6r8295xsm0I/edit?usp=sharing",
  rentracks: "https://docs.google.com/spreadsheets/d/1x3IkxqFMx5C8BZFa1CrVALSFnJCexeIk/edit?gid=1919400193#gid=1919400193",
  inapp: "https://docs.google.com/spreadsheets/d/1TwjZPoTY4hS_A5okrkOaGMMcUuXQWwll_Kxgh6-OJzM/edit?gid=0#gid=0",
  adslync: "https://docs.google.com/spreadsheets/d/1pKsN1-R3yHzTno1DrMLifrbp8ZJQUfpKY5Ff_oAxESc/edit?gid=0#gid=0",
  adneo: "https://docs.google.com/spreadsheets/d/1kJcpkZknKJAvjS_ryoAyQXJMgB7aDKVAezen_WzilWI/edit?gid=0#gid=0",
} as Record<string, string>;
const POSTED_BY: Record<string, string> = {
  "think mobile": "Himanshu", rentracks: "Gayathri", newage: "Gayathri", vserv: "Himanshu", adneo: "Gayathri", appadmedia: "Gayathri", adgrowth: "Gayathri",
  iconpeak: "Gayathri", vytomi: "Gayathri", scalio: "Himanshu", helios: "Maansi", adslync: "Maansi", "mini digital": "Maansi", inapp: "Gayathri",
  apptmedia: "Himanshu", appssociate: "Himanshu", vyadd: "Gayathri", reliz: "Himanshu", adzplug: "Himanshu", "x-partners": "Himanshu",
};
const OLD_ADNEO = "al_mwi3a3ioe4ca2d7754"; // the earlier AdNeo list, replaced by the newer one

const newest = (prefix: string) => fs.readdirSync("data").filter((f) => f.startsWith(prefix) && f.endsWith(".json")).sort().pop();
// List ids carry their creation time (base36, 8 characters after "al_"), which keeps the original order.
const createdAt = (id: string) => new Date(parseInt(id.slice(3, 11), 36)).toISOString();

async function main() {
  const listFile = newest("backup-advertiser-lists-");
  const wishFile = newest("backup-wishlist-");
  if (!listFile || !wishFile) throw new Error("No backups found in ./data");
  const lists = JSON.parse(fs.readFileSync(`data/${listFile}`, "utf8")) as { id: string; advertiser: string; offers: unknown[] }[];
  const wish = JSON.parse(fs.readFileSync(`data/${wishFile}`, "utf8")) as { uploads: { id: string; data?: Record<string, unknown> }[]; requests: { id?: string; upload_id?: string; data?: Record<string, unknown> }[] };
  console.log(`backups: ${listFile} (${lists.length} lists, ${lists.reduce((n, l) => n + l.offers.length, 0)} offers) · ${wishFile} (${wish.uploads.length} upload, ${wish.requests.length} requests)`);

  const q: Query[] = [];
  for (const l of lists) {
    const key = l.advertiser.toLowerCase();
    const url = SHEETS[key];
    const isExcel = !url && ["think mobile", "vyadd"].includes(key);
    const meta = {
      postedBy: POSTED_BY[key] ?? "Himanshu",
      source: isExcel ? "excel" : "gsheet",
      fileName: url ?? (key === "think mobile" ? "Offers _ InApp _ Novermber 2026.xlsx" : key === "vyadd" ? "VYADD MMP 1.xlsx" : "Google Sheet"),
    };
    q.push({
      text: "insert into advertiser_lists (id, advertiser, created_at, active, meta, offers) values ($1, $2, $3, $4, $5::jsonb, $6::jsonb) on conflict (id) do nothing",
      params: [l.id, l.advertiser, createdAt(l.id), l.id !== OLD_ADNEO, JSON.stringify(meta), JSON.stringify(l.offers)],
    });
  }
  for (const u of wish.uploads) {
    const data = u.data ?? (u as unknown as Record<string, unknown>);
    q.push({ text: "insert into uploads (id, created_at, data) values ($1, $2, $3::jsonb) on conflict (id) do nothing", params: [u.id, (data.createdAt as string) ?? new Date().toISOString(), JSON.stringify(data)] });
  }
  for (const r of wish.requests) {
    const data = (r.data ?? r) as Record<string, unknown>;
    q.push({ text: "insert into requests (id, upload_id, data) values ($1, $2, $3::jsonb) on conflict (id) do nothing", params: [r.id ?? (data.id as string), r.upload_id ?? (data.uploadId as string), JSON.stringify(data)] });
  }
  console.log(`${q.length} rows to write${APPLY ? "" : " (dry run, add --apply)"}`);
  if (!APPLY) return;
  for (let i = 0; i < q.length; i += 5) await tx(q.slice(i, i + 5));
  const [c] = await query<{ lists: number; offers: number; uploads: number; requests: number; seed: number }>(
    "select (select count(*) from advertiser_lists)::int lists, (select coalesce(sum(jsonb_array_length(offers)),0) from advertiser_lists where active)::int offers, (select count(*) from uploads)::int uploads, (select count(*) from requests)::int requests, (select count(*) from seed_offers)::int seed",
  );
  console.log("now in the database:", JSON.stringify(c));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
