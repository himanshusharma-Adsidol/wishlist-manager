import { chromium } from "playwright";
const base = "http://localhost:3210";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const shots = process.argv.slice(2);
const b = await chromium.launch();
async function page(theme, w = 1440, h = 900) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 300)));
  return p;
}
for (const theme of ["light"]) {
  const p = await page(theme);
  await p.goto(base + "/", { waitUntil: "networkidle" });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `${out}overview-${theme}.png` });
  await p.screenshot({ path: `${out}overview-${theme}-full.png`, fullPage: true });
  if (shots.includes("sheet")) {
    await p.getByRole("button", { name: /new upload/i }).first().click();
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}upload-${theme}.png` });
  }
}
await b.close();
