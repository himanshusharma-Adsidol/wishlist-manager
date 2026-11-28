// Marks, in the live database, which offers the agencies hide or filter out in their own sheets.
// Lists with a Google Sheet link are checked against the sheet (offers it lacks are added, nothing is deleted).
// A backup of every list is written first. Run as a dry run unless --apply is passed.
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { recheckList } from "../src/lib/server/adv-recheck";
import { readGoogleSheet } from "../src/lib/server/gsheet";
import type { AdvOffer } from "../src/lib/types";

const APPLY = process.argv.includes("--apply");
// Links known from earlier in the project; every other list has no saved link yet.
const KNOWN: Record<string, string> = {
  AdNeo: "https://docs.google.com/spreadsheets/d/1kJcpkZknKJAvjS_ryoAyQXJMgB7aDKVAezen_WzilWI/edit?gid=0#gid=0",
};
// Offers hidden in an Excel upload (row hidden in the .xlsx), found by reading the file: advertiser -> offer names.
const EXCEL_HIDDEN: Record<string, string[]> = { "Think Mobile": ["Yandex Rent"] };

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const lists = (await sql.query("select id, advertiser, active, meta, offers from advertiser_lists order by created_at")) as { id: string; advertiser: string; active: boolean; meta: { fileName?: string }; offers: AdvOffer[] }[];
  if (APPLY) {
    const backup = `data/backup-advertiser-lists-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    fs.mkdirSync("data", { recursive: true });
    fs.writeFileSync(backup, JSON.stringify(lists.map(({ id, advertiser, offers }) => ({ id, advertiser, offers }))));
    console.log(`backup: ${backup}`);
  }
  for (const l of lists.filter((x) => x.active)) {
    const saved = /^https:\/\/docs\.google\.com\//.test(l.meta?.fileName ?? "") ? l.meta.fileName! : "";
    const url = saved || KNOWN[l.advertiser] || "";
    if (url) {
      const s = await readGoogleSheet(url);
      if (!s.ok) {
        console.log(`${l.advertiser.padEnd(13)} sheet could not be read: ${s.error}`);
        continue;
      }
      const r = await recheckList(l.offers, s.text, s.hidden);
      console.log(`${l.advertiser.padEnd(13)} sheet ${String(r.rows).padStart(3)} rows · hidden known: ${s.hidden !== null} · ${String(r.hidden).padStart(3)} hidden · +${r.newlyHidden} newly hidden · ${r.unhidden} unhidden · ${r.statusChanged} status changes · +${r.added} added · ${r.missingFromSheet.length} no longer in sheet (${r.newlyRemoved} newly marked removed)${r.missingFromSheet.length ? " (" + r.missingFromSheet.slice(0, 4).join(", ") + ")" : ""}`);
      if (APPLY) await sql.query("update advertiser_lists set offers = $2::jsonb, meta = meta || $3::jsonb where id = $1", [l.id, JSON.stringify(r.offers), JSON.stringify({ fileName: url })]);
    } else if (EXCEL_HIDDEN[l.advertiser]) {
      const names = new Set(EXCEL_HIDDEN[l.advertiser].map((n) => n.toLowerCase()));
      const offers = l.offers.map((o) => (names.has(o.name.trim().toLowerCase()) ? { ...o, hidden: true } : o));
      console.log(`${l.advertiser.padEnd(13)} Excel: ${offers.filter((o) => o.hidden).length} hidden row(s) found in the file`);
      if (APPLY) await sql.query("update advertiser_lists set offers = $2::jsonb where id = $1", [l.id, JSON.stringify(offers)]);
    } else {
      console.log(`${l.advertiser.padEnd(13)} no sheet link saved: cannot be checked yet (${l.offers.length} offers)`);
    }
  }
  console.log(APPLY ? "applied" : "dry run: nothing written (add --apply)");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
