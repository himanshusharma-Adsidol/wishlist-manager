// Checks every advertiser's Google Sheet: marks hidden rows, adds missing offers, and adds advertisers that are new.
// Dry run unless --apply is passed; a backup of every list is written first. Nothing is ever deleted.
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { loadCsv } from "../src/lib/excel";
import { offersFromGrid } from "../src/lib/offer-sheet";
import { refreshOffers } from "../src/lib/server/adv-names";
import { recheckList } from "../src/lib/server/adv-recheck";
import { stateOf } from "../src/lib/offer-status";
import { readGoogleSheet } from "../src/lib/server/gsheet";
import type { AdvOffer } from "../src/lib/types";

const APPLY = process.argv.includes("--apply");
const LINKS: [string, string][] = JSON.parse(fs.readFileSync(process.env.LINKS_FILE!, "utf8"));

async function tabs(url: string) {
  const id = url.match(/\/d\/([A-Za-z0-9_-]{20,100})/)?.[1];
  if (!id) return [];
  const html = await fetch(`https://docs.google.com/spreadsheets/d/${id}/htmlview`).then((r) => r.text()).catch(() => "");
  return [...html.matchAll(/id="sheet-button-(\d+)"[^>]*>[\s\S]*?<a[^>]*>([^<]{1,60})</g)].map((m) => `${m[2]} (gid ${m[1]})`);
}

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const lists = (await sql.query("select id, advertiser, active, meta, offers from advertiser_lists order by created_at")) as { id: string; advertiser: string; active: boolean; meta: Record<string, unknown>; offers: AdvOffer[] }[];
  if (APPLY) {
    const backup = `data/backup-advertiser-lists-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    fs.mkdirSync("data", { recursive: true });
    fs.writeFileSync(backup, JSON.stringify(lists.map(({ id, advertiser, offers }) => ({ id, advertiser, offers }))));
    console.log(`backup: ${backup}`);
  }
  for (const [advertiser, url] of LINKS) {
    const cur = lists.find((l) => l.active && l.advertiser.toLowerCase() === advertiser.toLowerCase());
    const s = await readGoogleSheet(url);
    const tabNames = await tabs(url);
    if (!s.ok) {
      console.log(`${advertiser.padEnd(14)} NOT READ: ${s.error}`);
      continue;
    }
    const head = `${advertiser.padEnd(14)} tab gid ${s.gid || "?"} · tabs: ${tabNames.join(", ") || "?"}`;
    try {
      if (cur) {
        const r = await recheckList(cur.offers, s.text, s.hidden);
        console.log(`${head}\n${"".padEnd(14)} EXISTING ${String(cur.offers.length).padStart(3)} offers · sheet ${r.rows} offers · hidden ${r.hidden} (known ${s.hidden !== null}) · +${r.newlyHidden} newly hidden · +${r.added} added · ${r.renamed} updated in place · ${r.missingFromSheet.length} not in this sheet${r.missingFromSheet.length ? " (" + r.missingFromSheet.slice(0, 5).join(", ") + ")" : ""}`);
        const mix = (hid: boolean) => { const c: Record<string, number> = {}; r.offers.filter((o) => !!o.hidden === hid).forEach((o) => { const k = stateOf(o.status); c[k] = (c[k] ?? 0) + 1; }); return JSON.stringify(c); };
        console.log(`${"".padEnd(14)} shown by status ${mix(false)} · hidden by status ${mix(true)} · hidden e.g. ${r.offers.filter((o) => o.hidden).slice(0, 3).map((o) => o.name).join(" | ")}`);
        if (APPLY) await sql.query("update advertiser_lists set offers = $2::jsonb, meta = meta || $3::jsonb where id = $1", [cur.id, JSON.stringify(r.offers), JSON.stringify({ fileName: url })]);
      } else {
        const grid = loadCsv(s.text);
        grid.hidden = s.hidden ?? [];
        const sheet = offersFromGrid(grid, "Google Sheet", ["Google Sheet"], true);
        const hidden = sheet.offers.filter((o) => o.hidden).length;
        console.log(`${head}\n${"".padEnd(14)} NEW advertiser · ${sheet.offers.length} offers · ${hidden} hidden · ${sheet.offers.slice(0, 4).map((o) => o.name).join(" | ")}`);
        if (APPLY) {
          const offers = await refreshOffers(sheet.offers);
          const id = "al_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
          await sql.query("insert into advertiser_lists (id, advertiser, active, meta, offers) values ($1, $2, true, $3::jsonb, $4::jsonb)", [id, advertiser, JSON.stringify({ source: "gsheet", fileName: url, postedBy: "Himanshu" }), JSON.stringify(offers)]);
          console.log(`${"".padEnd(14)} saved ${offers.length} offers as ${id}`);
        }
      }
    } catch (e) {
      console.log(`${head}\n${"".padEnd(14)} COULD NOT BE READ AS AN OFFER LIST: ${(e as Error).message}`);
    }
  }
  console.log(APPLY ? "applied" : "dry run: nothing written (add --apply)");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
