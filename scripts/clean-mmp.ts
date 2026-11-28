// Tidies the MMP of stored offers ("Appslyer" -> AppsFlyer, "MMP" / "being clarified" -> none). Dry run unless --apply.
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { cleanMmp } from "../src/lib/offer-status";
import type { AdvOffer } from "../src/lib/types";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const apply = process.argv.includes("--apply");
  const lists = (await sql.query("select id, advertiser, offers from advertiser_lists")) as { id: string; advertiser: string; offers: AdvOffer[] }[];
  const HEAD = /^(name|offer|offer name|campaign|campaign name|app|app name|geo|geos|payout|po|status|mmp|model|kpi|cap|platform|os|id|category|vertical|event|tracker)$/i;
  const isHeader = (o: AdvOffer) => HEAD.test(o.name.trim()) && [o.payout, o.mmp, o.status, o.model, o.kpi].filter((v) => v && HEAD.test(v.trim().replace(/\s*\(.*\)$/, ""))).length >= 1;
  let changed = 0;
  const out: { id: string; offers: AdvOffer[] }[] = [];
  for (const l of lists) {
    const dropped = l.offers.filter(isHeader);
    dropped.forEach((o) => console.log(`${l.advertiser}: header row read as an offer, removed: "${o.name}"`));
    changed += dropped.length;
    const kept = l.offers.filter((o) => !isHeader(o));
    const offers = kept.map((o) => {
      const clean = cleanMmp(o.mmp);
      if ((o.mmp ?? null) === clean) return o;
      changed++;
      console.log(`${l.advertiser}: "${o.name}" mmp ${JSON.stringify(o.mmp)} -> ${JSON.stringify(clean)}`);
      return { ...o, mmp: clean };
    });
    if (dropped.length || offers.some((o, i) => o !== kept[i])) out.push({ id: l.id, offers });
  }
  console.log(`${changed} offers to change in ${out.length} lists`);
  if (apply && out.length) {
    fs.mkdirSync("data", { recursive: true });
    fs.writeFileSync(`data/backup-advertiser-lists-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, JSON.stringify(lists));
    for (const l of out) await sql.query("update advertiser_lists set offers = $2::jsonb where id = $1", [l.id, JSON.stringify(l.offers)]);
    console.log("applied");
  }
}
main();
