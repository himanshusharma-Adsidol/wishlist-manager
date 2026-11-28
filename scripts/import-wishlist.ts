// Adds a historical wishlist workbook to the live panel without duplicates.
// An app–publisher pair the panel already has is skipped; only new pairs are added.
// Dry run by default; pass --apply to write. A backup is written before any change.
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { OfferIndex } from "../src/lib/data";
import { rawFromRow } from "../src/lib/parse";
import { enrichItems } from "../src/lib/server/enrich";
import { cleanItem } from "../src/lib/server/sanitize";
import type { Offer, StoredRequest } from "../src/lib/types";

const APPLY = process.argv.includes("--apply");
const FILE = process.argv.find((a) => a.endsWith(".json"))!;
const SOURCE_LABEL = "Aug–Oct sheet import";
type Row = { name: string; geos: string; platform: string; android: string; ios: string; publishers: string; first: string; last: string };

function splitNames(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";") && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
const placeholder = (x: string) =>
  !x.startsWith("(") ? x : /^\(screenshot/i.test(x) ? "Unnamed (screenshot)" : /^\((publisher )?not named\)$/i.test(x) ? "Unnamed (publisher not named)" : `Unnamed ${x}`;

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const rows: Row[] = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const [seed, reqs, aliasRows, ups] = await Promise.all([
    sql.query("select data from seed_offers order by pos") as unknown as Promise<{ data: Offer }[]>,
    sql.query("select data from requests order by seq") as unknown as Promise<{ data: StoredRequest }[]>,
    sql.query("select from_name, to_name from publisher_aliases") as unknown as Promise<{ from_name: string; to_name: string }[]>,
    sql.query("select id, data from uploads") as unknown as Promise<{ id: string; data: unknown }[]>,
  ]);
  const aliases = new Map(aliasRows.map((a) => [a.from_name.toLowerCase(), a.to_name]));
  const pub = (n: string) => aliases.get(n.toLowerCase()) ?? n;

  // The panel's current wishlist: imported history plus everything uploaded since, renames applied.
  const offers: Offer[] = seed.map(({ data: o }) => ({ ...o, publishers: [...new Set(o.publishers.map(pub))] }));
  const index = new OfferIndex(offers);
  for (const { data: r } of reqs) {
    let o = index.find(r);
    if (!o) {
      o = { ...(r as unknown as Offer), id: `new_${r.androidPackage ?? r.iosAppId ?? r.appName}`, publishers: [], geos: [...r.geos], countries: [], publisherCount: 0, linkedin: null, firstRequested: r.date, lastRequested: r.date };
      offers.push(o);
      index.add(o);
    }
    if (!o.publishers.some((p) => p.toLowerCase() === pub(r.publisher).toLowerCase())) o.publishers.push(pub(r.publisher));
  }

  // Read every row the same way the panel's Excel upload does, store lookups included.
  const raws = rows.map((r) => rawFromRow({ name: r.name, geos: r.geos, platform: r.platform, android: r.android, ios: r.ios }));
  const kept = raws.map((r, i) => ({ r, i })).filter((x) => !!x.r) as { r: NonNullable<(typeof raws)[number]>; i: number }[];
  const items = await enrichItems(kept.map((x) => x.r), offers, false);

  let dupPairs = 0, newPairs = 0, existingApps = 0, newApps = 0, byNameCount = 0, repeatPairs = 0;
  const seenPairs = new Set<string>();
  const byPub = new Map<string, StoredRequest[]>();
  const newAppNames: string[] = [];
  items.forEach((it, k) => {
    const row = rows[kept[k].i];
    const c = cleanItem(it);
    // Same app by store id; failing that, by name (the panel may know it under the other store's link).
    let known = index.find({ androidPackage: c.androidPackage, iosAppId: c.iosAppId, appName: c.appName });
    if (!known) {
      const byName = index.find({ appName: c.appName }) ?? index.find({ appName: row.name });
      const conflict = byName && ((c.androidPackage && byName.androidPackage && c.androidPackage !== byName.androidPackage) || (c.iosAppId && byName.iosAppId && c.iosAppId !== byName.iosAppId));
      if (byName && !conflict) {
        known = byName;
        byNameCount++;
        // Carry the panel's own ids so the request attaches to that offer, plus any id it lacked.
        c.androidPackage = byName.androidPackage ?? c.androidPackage;
        c.iosAppId = byName.iosAppId ?? c.iosAppId;
      }
    }
    if (known) existingApps++;
    else {
      newApps++;
      newAppNames.push(c.appName);
    }
    for (const p0 of splitNames(row.publishers)) {
      const p = pub(placeholder(p0));
      if (known?.publishers.some((x) => x.toLowerCase() === p.toLowerCase())) {
        dupPairs++;
        continue;
      }
      // The same app and publisher twice in the workbook: once is enough.
      const pairKey = `${known?.id ?? c.androidPackage ?? c.iosAppId ?? c.appName}|${p.toLowerCase()}`;
      if (seenPairs.has(pairKey)) {
        repeatPairs++;
        continue;
      }
      seenPairs.add(pairKey);
      newPairs++;
      const req: StoredRequest = {
        ...c,
        id: `rq_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
        uploadId: "",
        publisher: p,
        date: row.last || row.first,
        ...(row.first && row.first < row.last ? { firstDate: row.first } : {}),
      };
      byPub.set(p, [...(byPub.get(p) ?? []), req]);
    }
  });

  // Duplicate check across the whole wishlist as the panel builds it.
  const seen = new Map<string, number>();
  for (const o of offers) {
    const k = o.androidPackage ? `a:${o.androidPackage.toLowerCase()}` : o.iosAppId ? `i:${o.iosAppId}` : `n:${o.appName.toLowerCase()}`;
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  const dups = [...seen].filter(([, n]) => n > 1);
  console.log(`offers in the panel: ${offers.length} · duplicated store ids: ${dups.length}${dups.length ? " -> " + dups.slice(0, 8).map(([k]) => k).join(", ") : ""}`);
  console.log(`rows ${rows.length} · apps already in the panel ${existingApps} · new apps ${newApps}`);
  console.log(`matched by name (panel had the other store's link): ${byNameCount}`);
  console.log(`app–publisher pairs: ${dupPairs} already in the panel (skipped) · ${repeatPairs} repeated in the workbook (skipped) · ${newPairs} new`);
  console.log(`publishers receiving new requests: ${byPub.size}`);
  console.log([...byPub].sort((a, b) => b[1].length - a[1].length).map(([p, r]) => `${p} ${r.length}`).join(" | "));
  console.log(`first new apps: ${newAppNames.slice(0, 15).join(", ")}`);
  if (newPairs <= 5) for (const [p, list] of byPub) for (const r of list) console.log(`  new pair: ${p} -> ${r.appName} (${r.androidPackage ?? ""} ${r.iosAppId ?? ""})`);
  if (!APPLY) return console.log("\nDry run: nothing written. Run again with --apply.");

  const backup = `data/backup-wishlist-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  fs.writeFileSync(backup, JSON.stringify({ uploads: ups, requests: reqs }));
  console.log(`backup: ${backup}`);
  const now = new Date().toISOString();
  for (const [p, list] of byPub) {
    const uploadId = `up_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const date = list.reduce((d, r) => (r.date > d ? r.date : d), "0000-00-00");
    const upload = { id: uploadId, date, publisher: p, postedBy: SOURCE_LABEL, lines: list.length, reviewLines: 0, source: "excel", createdAt: now };
    await sql.transaction([
      sql.query("insert into uploads (id, data) values ($1, $2::jsonb)", [uploadId, JSON.stringify(upload)]),
      ...list.map((r) => sql.query("insert into requests (id, upload_id, data) values ($1, $2, $3::jsonb)", [r.id, uploadId, JSON.stringify({ ...r, uploadId })])),
    ]);
  }
  console.log(`written: ${byPub.size} uploads, ${newPairs} requests`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
