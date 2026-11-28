// Uploads the sample with paused offers included and checks the Live / Paused filter. Run reset-local afterwards.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
const p = await (await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 })).newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
p.on("pageerror", (e) => ok(false, "pageerror", e.message));
await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.getByRole("button", { name: /upload offer list/i }).click();
await p.getByRole("button", { name: /select or add advertiser/i }).click();
await p.getByPlaceholder("Search or add new").fill("Think Mobile");
await p.getByRole("button", { name: /Add .Think Mobile/ }).click();
await p.locator("#adv-by").selectOption("Himanshu");
await p.getByLabel(/Include paused/).check();
await p.locator("aside[role=dialog] input[type=file]").setInputFiles("/Users/himanshucr14/Downloads/Offers _ InApp _ Novermber 2026.xlsx");
await p.getByText("Columns found:").waitFor();
await p.getByRole("button", { name: /read & preview/i }).click();
await p.getByText("Review the offer list").waitFor({ timeout: 60000 });
await p.getByRole("button", { name: /^Save 70 offers$/ }).click();
await p.getByText("Offer list saved").waitFor({ timeout: 60000 });
const count = async () => Number((await p.locator("main section p .num").first().innerText()).replace(/,/g, ""));
await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.waitForTimeout(800);
ok((await count()) === 70, "all 70 shown", String(await count()));
for (const [label, n] of [["Live 20", 20], ["Paused 50", 50], ["All 70", 70]]) {
  await p.getByRole("radio", { name: label }).click();
  await p.waitForTimeout(900);
  ok((await count()) === n, `${label.split(" ")[0]} filter`, String(await count()));
  if (label.startsWith("Paused")) {
    ok((await p.locator("main tbody").getByText("Paused", { exact: true }).count()) > 0, "paused rows carry a Paused tag");
    await p.screenshot({ path: out + "adv-status.png" });
  }
}
// attribution and MMP filters
const pick = async (filter, values) => {
  await p.goto(BASE + "/advertisers", { waitUntil: "load" });
  await p.waitForTimeout(700);
  await p.locator("main").getByRole("button", { name: new RegExp("^" + filter) }).first().click();
  for (const v of values) await p.locator("[data-popover]").getByRole("option", { name: new RegExp("^" + v) }).click();
  await p.keyboard.press("Escape");
  await p.waitForTimeout(1000);
  return count();
};
const opts = async (filter) => {
  await p.goto(BASE + "/advertisers", { waitUntil: "load" });
  await p.waitForTimeout(600);
  await p.locator("main").getByRole("button", { name: new RegExp("^" + filter) }).first().click();
  const t = (await p.locator("[data-popover]").innerText()).replace(/\s+/g, " ");
  await p.keyboard.press("Escape");
  return t;
};
console.log("     Attribution options:", await opts("Attribution"));
console.log("     MMP options:", await opts("MMP"));
const cta = await pick("Attribution", ["CTA"]);
const vta = await pick("Attribution", ["VTA"]);
const both = await pick("Attribution", ["CTA", "VTA"]);
ok(cta === 15 && vta === 2 && both === 15, "attribution filter (CTA 15, VTA 2, either 15)", `${cta} / ${vta} / ${both}`);
await p.screenshot({ path: out + "adv-attribution.png" });
const af = await pick("MMP", ["AppsFlyer"]);
const afAdj = await pick("MMP", ["AppsFlyer", "Adjust"]);
ok(af > 0 && afAdj > af, "MMP filter, one and several", `${af} / ${afAdj}`);
await p.locator("main").getByRole("button", { name: /^MMP/ }).first().click();
await p.waitForTimeout(300);
await p.screenshot({ path: out + "adv-mmp.png" });
await p.keyboard.press("Escape");
await p.goto(BASE + "/matches?status=live", { waitUntil: "load" });
await p.waitForTimeout(800);
const live = await p.locator("main tbody tr").count();
await p.goto(BASE + "/matches?status=all", { waitUntil: "load" });
await p.waitForTimeout(800);
const all = await p.locator("main tbody tr").count();
await p.goto(BASE + "/matches", { waitUntil: "load" });
await p.waitForTimeout(800);
ok((await p.locator("main tbody tr").count()) === live, "Match Offers shows live offers by default", String(await p.locator("main tbody tr").count()));
ok(live === 8 && all > live, "matches can be narrowed to live offers", `${live} live of ${all}`);
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
