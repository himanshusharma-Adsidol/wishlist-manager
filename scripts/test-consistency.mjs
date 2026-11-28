// A filtered view must be the same whether it was reached by clicking (even very fast) or by a hard refresh.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const H = { origin: BASE };
let fails = 0;
const ok = (c, m, d = "") => {
  console.log((c ? "ok   " : "FAIL ") + m + " " + d);
  if (!c) fails++;
};
const mk = (id, name, geo, status, hidden) => ({ id, offerId: null, name, appName: name, geos: [geo], platform: "android", androidPackage: null, iosAppId: null, previewUrl: null, payout: "$5", model: "CPA", cap: null, kpi: null, status, category: "Finance", ...(hidden ? { hidden: true } : {}) });
const sets = {
  "Cons Alpha": [["A1", "IN", "Active"], ["A2", "IN", "Paused"], ["A3", "US", "Active"], ["A4", "US", "Active", true], ["A5", "BR", "Upcoming"]],
  "Cons Beta": [["B1", "IN", "Active"], ["B2", "MX", "Active"], ["B3", "MX", "Paused", true], ["B4", "BR", "Active"]],
  "Cons Gamma": [["C1", "US", "Active"], ["C2", "IN", "Active", true]],
};
const ids = [];
for (const [adv, rows] of Object.entries(sets)) {
  const offers = rows.map(([n, g, s, h], i) => mk("o" + i, n + " " + adv, g, s, h));
  const r = await ctx.request.post(BASE + "/api/advertisers/lists", { headers: H, data: { advertiser: adv, postedBy: "Himanshu", source: "excel", offers } });
  ids.push((await r.json()).id);
}
const p = await ctx.newPage();
const snap = async () => ({
  url: new URL(p.url()).search,
  count: (await p.locator("main section").filter({ hasText: "Export CSV" }).first().locator("p").first().innerText().catch(() => "")).replace(/\s+/g, " "),
  rows: (await p.locator("main tbody tr").allInnerTexts()).map((t) => t.split("\n")[0]).sort(),
});
const hard = async (search) => {
  await p.goto(BASE + "/advertisers" + search, { waitUntil: "load" });
  await p.waitForTimeout(700);
  return snap();
};
const settle = async () => {
  await p.waitForFunction(() => !document.documentElement.hasAttribute("data-filtering"), null, { timeout: 15000 });
  await p.waitForTimeout(600);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 1. Two filters clicked one right after the other, with no waiting in between.
await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.waitForTimeout(800);
await p.locator("[data-filterbar]").getByRole("button", { name: /^Advertiser/ }).click();
await p.getByRole("option", { name: /Cons Alpha/ }).first().click();
await p.keyboard.press("Escape");
await p.locator("main").getByText(/^Hidden \d/).first().click();
await settle();
const clicked = await snap();
ok(/advertiser=Cons(\+|%20)Alpha/.test(clicked.url) && /status=hidden/.test(clicked.url), "quick clicks keep both filters in the address", clicked.url);
const fresh = await hard(clicked.url);
ok(same(clicked.rows, fresh.rows) && same(clicked.count, fresh.count), "clicked view equals the same address after a hard refresh", JSON.stringify(clicked.rows) + " vs " + JSON.stringify(fresh.rows));
ok(clicked.rows.length === 1 && /A4/.test(clicked.rows[0]), "Alpha + Hidden shows only Alpha's hidden offer", JSON.stringify(clicked.rows));

// 2. No offer of another advertiser ever shows under an advertiser filter, with any status.
for (const adv of ["Cons Alpha", "Cons Beta", "Cons Gamma"]) {
  for (const st of ["", "&status=all", "&status=paused", "&status=hidden", "&status=upcoming"]) {
    const r = await hard("?advertiser=" + encodeURIComponent(adv) + st);
    const other = r.rows.filter((t) => !t.includes(adv.split(" ")[1]));
    ok(other.length === 0, `${adv} ${st || "(live)"}: only its own offers`, other.join("; "));
  }
}

// 3. Counts: live + paused + upcoming + hidden = all, for each advertiser.
for (const adv of ["Cons Alpha", "Cons Beta", "Cons Gamma"]) {
  const n = async (st) => (await hard("?advertiser=" + encodeURIComponent(adv) + st)).rows.length;
  const [all, live, paused, up, hid] = [await n("&status=all"), await n(""), await n("&status=paused"), await n("&status=upcoming"), await n("&status=hidden")];
  ok(all === live + paused + up + hid, `${adv}: all ${all} = live ${live} + paused ${paused} + upcoming ${up} + hidden ${hid}`);
}

// 4. A slow server shows the loading state instead of old rows looking final.
await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.waitForTimeout(800);
await p.route("**/advertisers?**", async (route) => {
  await new Promise((r) => setTimeout(r, 1500));
  await route.continue();
});
await p.locator("main").getByText(/^Paused \d/).first().click();
await p.waitForTimeout(600);
ok(await p.evaluate(() => document.documentElement.hasAttribute("data-filtering")), "loading state is on while results update");
await p.screenshot({ path: "screenshots/loading-state.png" });
await settle();
ok(!(await p.evaluate(() => document.documentElement.hasAttribute("data-filtering"))), "loading state clears when results arrive");
await p.unroute("**/advertisers?**");

for (const id of ids) await ctx.request.delete(BASE + "/api/advertisers/lists/" + id, { headers: H });
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
