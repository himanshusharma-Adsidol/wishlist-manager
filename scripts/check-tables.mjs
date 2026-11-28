// No table may need sideways scrolling at the sizes the panel is used at.
import { chromium } from "playwright";
import { signedIn } from "./_login.mjs";
const b = await chromium.launch();
let bad = 0;
for (const [tag, w, h] of [["80%", 1800, 1125], ["100%", 1440, 900], ["laptop", 1280, 800]]) {
  const p = await (await signedIn(b, { viewport: { width: w, height: h } })).newPage();
  for (const path of ["/", "/offers", "/top-demand", "/publishers", "/uploads", "/geos", "/verticals", "/review", "/advertisers", "/advertisers/lists", "/matches", "/matches?view=publisher", "/compare"]) {
    await p.goto("http://localhost:3210" + path, { waitUntil: "load" }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const clip = [...document.querySelectorAll("main .overflow-x-auto")].map((e) => e.scrollWidth - e.clientWidth).filter((d) => d > 1);
      const cut = [...document.querySelectorAll("main td, main th, main dd, main p, main h2")].filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.right > innerWidth + 1;
      }).length;
      return { clip, cut, page: document.documentElement.scrollWidth - innerWidth };
    });
    const ok = !r.clip.length && !r.cut && r.page <= 1;
    if (!ok) bad++;
    console.log(ok ? "ok  " : "FAIL", tag, path, ok ? "" : JSON.stringify(r));
  }
}
await b.close();
console.log(bad ? `\n${bad} PROBLEM(S)` : "\nALL CLEAR");
