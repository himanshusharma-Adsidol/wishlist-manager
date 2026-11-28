// Read-only: offer states per advertiser in the live database, using the panel's own rule.
import { neon } from "@neondatabase/serverless";
import { offerState } from "../src/lib/offer-status";
import type { AdvOffer } from "../src/lib/types";
async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const lists = (await sql.query("select advertiser, offers from advertiser_lists where active order by advertiser")) as { advertiser: string; offers: AdvOffer[] }[];
  const tot = { live: 0, paused: 0, upcoming: 0, hidden: 0 };
  for (const l of lists) {
    const c = { live: 0, paused: 0, upcoming: 0, hidden: 0 };
    l.offers.forEach((o) => c[offerState(o)]++);
    (Object.keys(c) as (keyof typeof c)[]).forEach((k) => (tot[k] += c[k]));
    console.log(`${l.advertiser.padEnd(14)} live ${String(c.live).padStart(4)}  paused ${String(c.paused).padStart(4)}  upcoming ${String(c.upcoming).padStart(3)}`);
  }
  console.log(`${"ALL".padEnd(14)} live ${String(tot.live).padStart(4)}  paused ${String(tot.paused).padStart(4)}  upcoming ${String(tot.upcoming).padStart(3)}`);
  const vb = lists.find((l) => l.advertiser === "Reliz")?.offers.find((o) => /vision bank/i.test(o.name));
  console.log(`\nReliz "Vision Bank": status "${vb?.status}" -> ${vb ? offerState(vb) : "?"}`);
}
main();
