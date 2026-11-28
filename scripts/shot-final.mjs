import { chromium } from "playwright";
import { signedIn } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
for (const [tag, w, h, dsf] of [["80", 1800, 1125, 0.8], ["100", 1440, 900, 1]]) {
  const p = await (await signedIn(b, { viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
  for (const [name, path] of [["offers", "/offers"], ["publishers", "/publishers"], ["verticals", "/verticals"], ["overview", "/"]]) {
    await p.goto("http://localhost:3210" + path, { waitUntil: "load" });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}final-${name}-${tag}.png` });
  }
}
await b.close();
