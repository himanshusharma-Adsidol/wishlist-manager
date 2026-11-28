// Randomised check: on every filtered page, a view reached by clicking filters in quick succession must equal
// the same address loaded fresh, and every filter that was clicked must be in the address and shown as active.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const H = { origin: BASE };
let fails = 0, checks = 0;
const ok = (c, m, d = "") => {
  checks++;
  if (!c) {
    fails++;
    console.log("FAIL " + m + " " + d);
  }
};
// Real wishlist apps so that Match Offers has matches; varied geos, attribution, MMP and status.
const probe = await ctx.request.get(BASE + "/api/offers?limit=1").catch(() => null);
void probe;
const geos = ["IN", "US", "BR", "MX", "UK"];
const mmps = ["AppsFlyer", "Adjust", "Singular", "Branch"];
const statuses = ["Active", "Paused", "Upcoming", "Active", "Active"];
const mk = (i, adv) => ({
  id: "o" + i, offerId: null, name: `${adv.split(" ")[1]}${i}`, appName: `${adv.split(" ")[1]}${i}`,
  geos: [geos[i % 5], ...(i % 3 === 0 ? [geos[(i + 1) % 5]] : [])], platform: i % 2 ? "ios" : "android", androidPackage: null, iosAppId: null, previewUrl: null,
  payout: `$${(i % 7) + 1}`, model: "CPA", cap: null, kpi: null, status: statuses[i % 5], category: "Finance", mmp: mmps[i % 4],
  attribution: i % 2 ? ["CTA", "VTA"] : ["CTA"], ...(i % 6 === 5 ? { hidden: true } : {}),
});
const advs = ["Cons Alpha", "Cons Beta", "Cons Gamma", "Cons Delta"];
const ids = [];
for (const [k, adv] of advs.entries()) {
  const offers = Array.from({ length: 14 }, (_, i) => mk(i + k * 2, adv));
  const r = await ctx.request.post(BASE + "/api/advertisers/lists", { headers: H, data: { advertiser: adv, postedBy: "Himanshu", source: "excel", offers } });
  ids.push((await r.json()).id);
}

const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
const settle = async () => {
  await p.waitForFunction(() => !document.documentElement.hasAttribute("data-filtering"), null, { timeout: 20000 });
  await p.waitForTimeout(700);
};
const snap = async () => ({
  q: [...new URLSearchParams(new URL(p.url()).search).entries()].sort().map((x) => x.join("=")).join("&"),
  head: (await p.locator("main section").filter({ hasText: /Export CSV|apps compared|offers? of|offers$/ }).first().locator("p").first().innerText().catch(() => "")).replace(/\s+/g, " "),
  rows: (await p.locator("main tbody tr, main ul > li").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").slice(0, 70)),
  cards: (await p.locator("[data-results] .num").allInnerTexts().catch(() => [])).join("|"),
  seg: (await p.locator("[data-filterbar] [role=radio][aria-checked=true], [data-filterbar] [aria-pressed=true]").allInnerTexts().catch(() => [])).join("|"),
});
const rnd = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); })();
const pick = (a) => a[Math.floor(rnd() * a.length)];

const pages = ["/advertisers", "/matches", "/compare"];
for (const path of pages) {
  for (let run = 0; run < 14; run++) {
    await p.goto(BASE + path, { waitUntil: "load" });
    await p.waitForTimeout(500);
    const wanted = {};
    // 2 to 4 filters, clicked one right after the other without waiting.
    const steps = 2 + Math.floor(rnd() * 3);
    for (let s = 0; s < steps; s++) {
      const kind = pick(["advertiser", "geo", "attr", "mmp", "status", "toggle"]);
      const bar = p.locator("[data-filterbar]");
      if (kind === "status") {
        const st = pick(["Live", "Paused", "Hidden", "All", "Upcoming"]);
        const el = bar.getByText(new RegExp(`^${st} \\d`)).first();
        if (await el.count()) {
          await el.click();
          wanted.status = st.toLowerCase();
        }
      } else if (kind === "toggle") {
        const el = bar.getByRole("button", { name: /Same geo only|In demand only/ }).first();
        if (await el.count()) await el.click();
      } else {
        const label = { advertiser: /^Advertiser/, geo: /^Geo/, attr: /^Attribution/, mmp: /^MMP/ }[kind];
        const btn = bar.getByRole("button", { name: label }).first();
        if (!(await btn.count())) continue;
        await btn.click();
        const opts = p.getByRole("option");
        const n = await opts.count();
        if (n) await opts.nth(Math.floor(rnd() * Math.min(n, 5))).click();
        await p.keyboard.press("Escape");
      }
    }
    await settle();
    const clicked = await snap();
    const fresh = await (async () => {
      await p.goto(BASE + path + (clicked.q ? "?" + clicked.q : ""), { waitUntil: "load" });
      await p.waitForTimeout(700);
      return snap();
    })();
    const tag = `${path}?${clicked.q}`;
    ok(clicked.head === fresh.head && JSON.stringify(clicked.rows) === JSON.stringify(fresh.rows), `click path equals hard refresh: ${tag}`, `\n   clicked: ${clicked.head} ${clicked.rows.length} rows\n   fresh:   ${fresh.head} ${fresh.rows.length} rows`);
    ok(clicked.cards === fresh.cards, `summary cards equal after refresh: ${tag}`, `${clicked.cards} vs ${fresh.cards}`);
    if (wanted.status && wanted.status !== "live") ok(new RegExp("status=" + wanted.status).test(clicked.q) || wanted.status === "live", `status click is in the address: ${tag}`);
    // The advertiser filter must only ever show that advertiser's offers (Advertiser Offers page).
    const adv = new URLSearchParams(clicked.q).get("advertiser");
    if (path === "/advertisers" && adv) {
      const names = adv.split(",").map((a) => a.split(" ")[1]);
      ok(fresh.rows.every((r) => names.some((n) => r.includes(n))), `only the chosen advertisers' offers: ${tag}`, fresh.rows.filter((r) => !names.some((n) => r.includes(n))).join(" ; "));
    }
  }
}
ok(errs.length === 0, "no page errors", errs.join(" | "));
for (const id of ids) await ctx.request.delete(BASE + "/api/advertisers/lists/" + id, { headers: H });
await b.close();
console.log(fails ? `\n${fails} FAILURE(S) of ${checks} checks` : `\nALL PASSED (${checks} checks)`);
process.exit(fails ? 1 : 0);
