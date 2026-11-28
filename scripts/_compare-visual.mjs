// Loads two sample agency lists locally, screenshots Compare Payouts, then removes the lists.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const H = { origin: BASE };
const mk = (id, name, geos, payout, model, extra = {}) => ({ id, offerId: null, name, appName: name, geos, platform: "android", androidPackage: null, iosAppId: null, previewUrl: null, payout, model, cap: null, kpi: null, status: "Live", category: "Finance", ...extra });
const longA = "Event: FTD - MB_First_Deposit (Unique users only)\nAntifraud: P360\nCTV: No\nVTA: Yes\nNo bot, no incent traffic, no re-brokering.\nFraud events will not be paid.";
const longB = "Event: lms_loan_application_submit & lms_loan_application_approved\nFraud tool P360\nCTV: Yes\nMin deposit 10 EUR\nKPI soft: ftd rate above 2%";
const A = [mk("a1", "Banco Azteca", ["MX"], "$7,00", "CPA", { androidPackage: "mx.com.bancoazteca.bazdigitalmovil" }), mk("a2", "Rupee112", ["IN"], "$5", "CPA", { kpi: "Event Name - lms_loan_application_submit & lms_loan_application_approved", extra: { Conditions: longA } }), mk("a3", "Paribu", ["TR"], "UA - 3$\nRT - 1$", "CPA")];
const B = [mk("b1", "Banco Azteca", ["MX"], "$9", "CPA", { androidPackage: "mx.com.bancoazteca.bazdigitalmovil" }), mk("b2", "Rupee112", ["IN"], "0.33$", "CPA", { mmp: "AppsFlyer", extra: { Conditions: longB, "Traffic sources": "Social, display" } }), mk("b3", "Paribu", ["TR"], "$1", "CPA")];
const ids = [];
for (const [adv, offers] of [["Cmp Alpha", A], ["Cmp Beta", B]]) {
  const r = await ctx.request.post(BASE + "/api/advertisers/lists", { headers: H, data: { advertiser: adv, postedBy: "Himanshu", source: "excel", offers } });
  const j = await r.json();
  console.log(adv, r.status(), JSON.stringify(j));
  if (j.id) ids.push(j.id);
}
const p = await ctx.newPage();
await p.goto(BASE + "/compare", { waitUntil: "load" });
await p.waitForTimeout(1200);

await p.locator("main ul > li button").filter({ hasText: "Rupee112" }).first().click();
await p.waitForTimeout(500);
await p.screenshot({ path: "screenshots/compare.png", fullPage: true });
console.log("selects:", await p.locator("select").count());
for (const id of ids) console.log("delete", (await ctx.request.delete(BASE + "/api/advertisers/lists/" + id, { headers: H })).status());
await b.close();
