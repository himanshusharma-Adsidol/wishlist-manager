import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const p = await ctx.newPage();
await p.goto(BASE + "/offers", { waitUntil: "load" });
await p.waitForTimeout(800);
await p.getByRole("button", { name: /^No LinkedIn/ }).click();
const before = await p.getByRole("button", { name: /^No LinkedIn/ }).innerText();
// look up the first 24 missing offers through the same endpoint the bulk button uses
const ids = await p.evaluate(async () => {
  const names = [...document.querySelectorAll("tbody tr")].slice(0, 24).map((r) => r.querySelector("button[aria-label^='Add a LinkedIn']")?.getAttribute("aria-label"));
  return names.length;
});
await p.getByRole("button", { name: /^Find LinkedIn/ }).click();
await p.waitForFunction(() => /found/.test(document.body.innerText) && /Looking up (2[4-9]|[3-9]\d|\d{3})/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
const prog = await p.locator("button", { hasText: "Looking up" }).innerText().catch(() => "finished");
await p.reload({ waitUntil: "load" });
await p.waitForTimeout(1000);
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
await p.locator("thead button", { hasText: "LinkedIn" }).click();
await p.waitForTimeout(500);
await p.screenshot({ path: out + "linkedin-column.png" });
console.log("rows on screen:", ids, "| before:", before.replace(/\s+/g, " "), "| progress seen:", prog, "| suggested now:", await p.locator("tbody span", { hasText: /^check$/ }).count());
await b.close();
