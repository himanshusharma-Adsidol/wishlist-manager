// Runs the LinkedIn finder on offers whose LinkedIn page is already known and reports how often it agrees.
import fs from "node:fs";
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const offers = JSON.parse(fs.readFileSync(new URL("../seed/offers.json", import.meta.url), "utf8"));
const all = offers.filter((o) => o.linkedin && (o.iosAppId || o.androidPackage));
const step = Number(process.env.SAMPLE_EVERY ?? 1);
const known = all.filter((_, i) => i % step === 0);
const slug = (u) => decodeURIComponent(u.replace(/\/$/, "").split("/").pop()).toLowerCase();
const b = await chromium.launch();
const ctx = await signedIn(b);
let right = 0, wrong = 0, miss = 0, noSite = 0; const bySource = {};
const wrongs = [], misses = [];
for (let i = 0; i < known.length; i += 4) {
  const part = known.slice(i, i + 4);
  const res = await ctx.request.post(BASE + "/api/linkedin/find", { data: { ids: part.map((o) => o.id), dryRun: true }, headers: { origin: BASE }, timeout: 300000 });
  const { results } = await res.json();
  for (const r of results) {
    const o = part.find((x) => x.id === r.id);
    if (!r.url) { miss++; if (!r.website) noSite++; misses.push(`${o.appName} | site=${r.website ?? "none"}`); }
    else if (slug(r.url) === slug(o.linkedin)) { right++; bySource[r.source] = (bySource[r.source] ?? 0) + 1; }
    else { wrong++; wrongs.push(`[${r.source}] ${o.appName}: found ${slug(r.url)} | sheet has ${slug(o.linkedin)} | ${r.website}`); }
  }
  
}
await b.close();
console.log(`\n\nchecked ${known.length}: same as sheet ${right}, different ${wrong}, nothing found ${miss} (of which no developer website: ${noSite})`);
console.log("identical, by source:", JSON.stringify(bySource));
console.log("\nDIFFERENT:\n" + wrongs.join("\n"));
console.log("\nNOT FOUND (first 25):\n" + misses.slice(0, 25).join("\n"));
