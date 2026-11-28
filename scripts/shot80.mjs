import { chromium } from "playwright";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
for (const [name, w, h, dsf] of [["zoom80", 1800, 1125, 0.8], ["zoom100", 1440, 900, 1]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.goto("http://localhost:3210/", { waitUntil: "networkidle" });
  await p.waitForTimeout(1600);
  await p.screenshot({ path: `${out}${name}.png` });
  await p.screenshot({ path: `${out}${name}-full.png`, fullPage: true });
  if (name === "zoom80") {
    await p.getByRole("button", { name: /new upload/i }).first().click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}${name}-upload.png` });
  }
}
await b.close();
