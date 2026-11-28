// The filter bar must stay on one line at 80% zoom with any date preset applied.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const p = await (await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 })).newPage();
let bad = 0;
for (const q of ["", "?from=2026-05-15&to=2026-11-15", "?from=2026-10-20&to=2026-10-25", "?range=7d"]) {
  for (const path of ["/", "/offers", "/geos", "/publishers"]) {
    await p.goto(BASE + path + q, { waitUntil: "load" });
    await p.waitForTimeout(400);
    const h = await p.evaluate(() => document.querySelector("main .fade.relative.z-10")?.getBoundingClientRect().height ?? 0);
    if (h > 100) { bad++; console.log("FAIL wraps", path + q, Math.round(h)); }
  }
}
await b.close();
console.log(bad ? `${bad} PROBLEM(S)` : "ALL CLEAR: filter bar on one line");
