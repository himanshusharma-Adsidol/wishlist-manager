// Read-only: for every active list, compares each stored offer's state (live/paused/upcoming/hidden) with the sheet as it is now.
// Build: npx esbuild scripts/audit-live.ts --bundle --platform=node --format=cjs --alias:server-only=./scripts/empty-module.js --outfile=data/audit-live.cjs
// Run:   node --env-file=.env.vercel-prod data/audit-live.cjs
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { loadCsv } from "../src/lib/excel";
import { normName } from "../src/lib/keys";
import { offersFromGrid } from "../src/lib/offer-sheet";
import { offerState, stateOf } from "../src/lib/offer-status";
import { readGoogleSheet } from "../src/lib/server/gsheet";
import type { AdvOffer } from "../src/lib/types";

const keyOf = (o: AdvOffer) => (o.offerId ? `id:${o.offerId}` : `n:${o.name}|${o.geos.join(",")}|${(o.payout ?? "").replace(/\s+/g, " ").trim()}`).toLowerCase();
const overlap = (a: string[], b: string[]) => !a.length || !b.length || a.some((g) => b.includes(g));

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const lists = (await sql.query("select id, advertiser, meta, offers from advertiser_lists where active order by advertiser")) as { id: string; advertiser: string; meta: { fileName?: string }; offers: AdvOffer[] }[];
  const statuses = new Map<string, number>();
  const report: Record<string, unknown> = {};
  let totalWrongLive = 0;
  for (const l of lists) {
    for (const o of l.offers) statuses.set(`${o.status ?? "(empty)"} -> ${stateOf(o.status)}`, (statuses.get(`${o.status ?? "(empty)"} -> ${stateOf(o.status)}`) ?? 0) + 1);
    const url = l.meta?.fileName ?? "";
    if (!/^https:\/\/docs\.google\.com\//.test(url)) { console.log(`${l.advertiser.padEnd(13)} no sheet link (${l.offers.length} offers, ${l.offers.filter((o) => offerState(o) === "live").length} live)`); continue; }
    const s = await readGoogleSheet(url);
    if (!s.ok) { console.log(`${l.advertiser.padEnd(13)} UNREADABLE: ${s.error}`); continue; }
    const grid = loadCsv(s.text); grid.hidden = s.hidden ?? [];
    const fresh = offersFromGrid(grid, "Google Sheet", ["Google Sheet"], true).offers;
    const pool = [...fresh];
    const take = (o: AdvOffer) => {
      let i = pool.findIndex((f) => keyOf(f) === keyOf(o));
      if (i < 0) i = pool.findIndex((f) => normName(f.name) === normName(o.name) && overlap(o.geos, f.geos));
      return i < 0 ? null : pool.splice(i, 1)[0];
    };
    const wrongLive: string[] = [], otherDiff: string[] = [], gone: string[] = [];
    for (const o of l.offers) {
      const f = take(o);
      const was = offerState(o);
      if (!f) { if (was === "live") gone.push(o.name); continue; }
      const now = offerState(f);
      if (was === now) continue;
      if (was === "live") wrongLive.push(`${o.name} [${o.status ?? ""} -> sheet: ${f.hidden ? "hidden row, " : ""}${f.status ?? ""}]`);
      else otherDiff.push(`${o.name} [${was} -> ${now}]`);
    }
    const newInSheet = pool.length, newLive = pool.filter((f) => offerState(f) === "live").length;
    totalWrongLive += wrongLive.length + gone.length;
    console.log(`${l.advertiser.padEnd(13)} stored ${String(l.offers.length).padStart(3)} · sheet ${String(fresh.length).padStart(3)} (hidden known ${s.hidden !== null}) · WRONGLY LIVE ${wrongLive.length} · live but gone from sheet ${gone.length} · other state diffs ${otherDiff.length} · new in sheet ${newInSheet} (${newLive} live)`);
    for (const w of wrongLive.slice(0, 8)) console.log("     wrongly live:", w);
    for (const g of gone.slice(0, 8)) console.log("     gone:", g);
    for (const d of otherDiff.slice(0, 4)) console.log("     diff:", d);
    report[l.advertiser] = { wrongLive, gone, otherDiff, newInSheet };
  }
  console.log("\nTOTAL offers shown live that should not be:", totalWrongLive);
  console.log("\nSTATUS WORDINGS (all lists):");
  for (const [k, n] of [...statuses].sort()) console.log("  ", n, k);
  fs.writeFileSync("data/_audit-live.json", JSON.stringify(report, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
