// Every count shown in a filter dropdown must equal the number of results you get by picking that option.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const p = await (await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 })).newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
const total = async () => Number(((await p.locator("main section p .num").first().innerText()) || "0").replace(/,/g, ""));
const read = async (filter) => {
  await p.locator("main").getByRole("button", { name: new RegExp("^" + filter) }).first().click();
  await p.waitForTimeout(250);
  const rows = await p.locator("[data-popover] [role=option]").evaluateAll((els) => els.map((e) => [e.querySelector(".flex-1")?.textContent?.trim(), Number(e.querySelector(".num")?.textContent ?? "0"), e.getAttribute("aria-selected") === "true"]));
  await p.keyboard.press("Escape");
  return rows;
};
async function checkPage(path, filters, countMode) {
  await p.goto(BASE + path, { waitUntil: "load" });
  await p.waitForTimeout(700);
  for (const filter of filters) {
    const opts = (await read(filter)).filter(([, , sel]) => !sel).slice(0, 3);
    for (const [label, count] of opts) {
      const url = new URL(p.url());
      await p.locator("main").getByRole("button", { name: new RegExp("^" + filter) }).first().click();
      await p.locator("[data-popover] [role=option]").filter({ has: p.locator(".flex-1", { hasText: new RegExp("^" + label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }) }).first().click();
      await p.keyboard.press("Escape");
      await p.waitForTimeout(900);
      const got = countMode === "matches" ? await p.locator("main tbody tr[aria-expanded]").count() : await total();
      ok(got === count, `${path} ${filter}: "${label}" says ${count}`, `results ${got}`);
      await p.goto(url.href, { waitUntil: "load" });
      await p.waitForTimeout(600);
    }
  }
}
// with another filter active, so counts must react to it
await checkPage("/advertisers?status=live", ["MMP", "Attribution", "Geo", "Advertiser"], "offers");
await checkPage("/advertisers?mmp=AppsFlyer", ["Attribution", "Geo"], "offers");
await checkPage("/offers?vertical=Finance", ["Geo", "Publisher"], "offers");
await checkPage("/offers?geo=IN&range=30d", ["Vertical", "Publisher"], "offers");
await checkPage("/matches?status=live", ["Publisher", "MMP", "Geo"], "matches");
// the Live / Paused counts follow MMP
await p.goto(BASE + "/advertisers?mmp=AppMetrica", { waitUntil: "load" });
await p.waitForTimeout(600);
const seg = await p.getByRole("radiogroup", { name: "Offer status" }).innerText();
ok(/All 17/.test(seg.replace(/\s+/g, " ")), "Live / Paused counts follow the MMP filter", seg.replace(/\s+/g, " "));
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
