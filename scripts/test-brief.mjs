// Every cell of every offer in the sample must reach the panel in full.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const p = await ctx.newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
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

// what the panel stored, read back through the page itself
const expected = JSON.parse(process.env.EXPECT);
let missing = [];
for (const [name, cells] of Object.entries(expected)) {
  await p.goto(BASE + "/advertisers?q=" + encodeURIComponent(name), { waitUntil: "load" });
  await p.waitForTimeout(400);
  // Open the row whose offer is exactly this one (the sheet has near-duplicates such as "Tsum Oulet" and "Tsum Outlet").
  const rows = p.locator("main tbody tr[aria-expanded]");
  const n = await rows.count();
  let text = "";
  for (let i = 0; i < n; i++) {
    const r = rows.nth(i);
    await r.click();
    await p.waitForTimeout(200);
    const detail = (await p.locator("main tbody tr:not([aria-expanded])").first().innerText()).replace(/\s+/g, " ");
    if (detail.toLowerCase().includes(`offer as written ${name}`.toLowerCase())) {
      text = (await p.locator("main tbody").innerText()).replace(/\s+/g, " ");
      break;
    }
    await r.click();
  }
  for (const c of cells) {
    const want = c.replace(/\s+/g, " ").trim();
    if (want && !text.includes(want) && !(want === "RU" && text.includes("Russia"))) missing.push(`${name}: "${want.slice(0, 60)}…" (${want.length} chars)`);
  }
  if (name === "Riot Escape") await p.screenshot({ path: out + "brief-full.png", fullPage: true });
}
ok(!missing.length, `every cell of ${Object.keys(expected).length} offers shown in full`, missing.slice(0, 8).join("\n     "));
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
