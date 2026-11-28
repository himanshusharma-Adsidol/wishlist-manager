// Brings every saved offer list up to date with the current reading rules, in whatever database DATABASE_URL points at.
// Lists that kept their sheet are re-read from it; all lists then get store names, icons and link checks.
// A backup of every list is written before anything changes.
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { refreshOffers } from "../src/lib/server/adv-names";
import { rereadSheet, type RawSheet } from "../src/lib/server/adv-reread";
import type { AdvOffer } from "../src/lib/types";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const lists = (await sql.query("select id, advertiser, active, offers, raw from advertiser_lists order by created_at")) as { id: string; advertiser: string; active: boolean; offers: AdvOffer[]; raw: RawSheet | null }[];
  const backup = `data/backup-advertiser-lists-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync(backup, JSON.stringify(lists.map(({ id, advertiser, offers }) => ({ id, advertiser, offers }))));
  console.log(`backup: ${backup}`);
  for (const l of lists) {
    const base = l.raw?.rows?.length ? rereadSheet(l.raw) : l.offers;
    const done = await refreshOffers(base);
    const named = done.filter((o) => o.storeName && !o.linkMismatch).length;
    const changedNames = done.filter((o, i) => base[i] && o.appName !== (l.offers[i]?.appName ?? "")).length;
    await sql.query("update advertiser_lists set offers = $2::jsonb where id = $1", [l.id, JSON.stringify(done)]);
    console.log(
      `${l.advertiser.padEnd(14)} ${l.active ? "current" : "old    "} ${String(done.length).padStart(4)} offers · ${l.raw ? "re-read from sheet" : "no sheet kept"} · ${named} store names · ${changedNames} names changed · ${done.filter((o) => o.linkMismatch).length} link mismatches · ${done.filter((o) => !o.payout).length} without payout`,
    );
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
