// Sends the names from the screenshot through the wishlist parser and prints what each became.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b);
const text = process.env.TEXT ?? process.argv.slice(2).join("\n");
const r = await ctx.request.post(BASE + "/api/parse", { headers: { origin: BASE }, data: { text }, timeout: 120000 });
const j = await r.json();
for (const i of j.items ?? []) console.log(`${i.match.padEnd(9)} ${String(i.appName).padEnd(40)} icon=${i.iconUrl ? "yes" : "no "} ${i.androidPackage ?? i.iosAppId ?? ""}  <- "${i.raw}"`);
if (j.error) console.log(j.error);
await b.close();
