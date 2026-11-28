// End-to-end check of the whole panel at 80% zoom. Leaves the data store as it found it.
import { chromium } from "playwright";
import { signedIn } from "./_login.mjs";
import fs from "node:fs";
const root = decodeURIComponent(new URL("../", import.meta.url).pathname);
const out = root + "screenshots/e2e/";
const B = "http://localhost:3210";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8, acceptDownloads: true });
const p = await ctx.newPage();
let fails = 0;
const errs = [];
p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
p.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()) && errs.push("console: " + m.text().slice(0, 200)));
p.on("response", (r) => r.status() >= 500 && errs.push(`HTTP ${r.status()} ${r.url()}`));
const ok = (cond, name, extra = "") => { if (!cond) fails++; console.log(cond ? "ok  " : "FAIL", name, extra); };
const shot = (n) => p.screenshot({ path: `${out}${n}.png` });
const text = (sel) => p.locator(sel).first().innerText();
const offerCount = async () => { await p.goto(B + "/offers", { waitUntil: "networkidle" }); return Number((await text("section p .num")).replace(/,/g, "")); };

// 1. every page renders, no overflow
for (const [path, must] of [["/", "Wishlist demand"], ["/offers", "Wishlist offers"], ["/advertisers", "Advertiser offers"], ["/advertisers/lists", "Offer lists"], ["/matches", "Match offers"], ["/compare", "Compare payouts"], ["/geos", "By geo"], ["/verticals", "By vertical"], ["/publishers", "By publisher"], ["/top-demand", "Top demand"], ["/uploads", "Uploads"], ["/review", "Needs review"]]) {
  const res = await p.goto(B + path, { waitUntil: "networkidle" });
  await p.waitForTimeout(700);
  const h = await p.locator("main h2").first().innerText();
  const ovf = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(res.status() === 200 && h === must && ovf <= 1, "page " + path, `status=${res.status()} h2="${h}" overflow=${ovf}`);
  await p.screenshot({ path: `${out}page${path.replace(/\//g, "-") || "-overview"}.png`, fullPage: path !== "/offers" });
}
const before = await offerCount();
ok(before === 488, "baseline offers", String(before));

// 2. offers: search, sort, expand, filter by link, export
await p.getByLabel("Search this list").fill("banco");
await p.waitForTimeout(300);
ok((await p.locator("tbody tr").count()) > 0 && (await text("tbody tr")).toLowerCase().includes("banco"), "offers search");
await p.getByLabel("Search this list").fill("");
await p.getByRole("button", { name: "Publishers", exact: true }).click();
await p.waitForTimeout(200);
ok((await text("tbody tr")).includes("16"), "offers sort by publishers", (await text("tbody tr td:nth-child(1)")).split("\n")[0]);
await p.locator("tbody tr td").first().click();
await p.waitForTimeout(300);
ok(await p.getByText(/Requested by 16 publishers/i).isVisible(), "offer row expands");
await shot("offers-expanded");
const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /export csv/i }).click()]);
const csv = fs.readFileSync(await dl.path(), "utf8");
ok(csv.split("\n").length === 489 && csv.includes("Banco Azteca"), "csv export", `${csv.split("\n").length} lines`);
await p.goto(B + "/offers?geo=MX&vertical=Finance", { waitUntil: "networkidle" });
const mx = Number(await text("section p .num"));
ok(mx > 0 && mx < 60, "offers filtered by URL", String(mx));
await p.goto(B + "/geos", { waitUntil: "networkidle" });
await p.locator("main a[href='/offers?geo=US']").click();
await p.waitForURL(/geo=US/);
ok(Number(await text("section p .num")) === 98, "geo card opens its offers");

// 3. global search
await p.goto(B + "/", { waitUntil: "networkidle" });
await p.getByLabel("Search offers").fill("sportybet");
await p.keyboard.press("Enter");
await p.waitForURL(/\/offers\?q=sportybet/);
await p.waitForTimeout(400);
ok((await text("tbody tr")).includes("SportyBet"), "global search");

// 4. text upload, backdated, new publisher
await p.getByRole("button", { name: /new upload/i }).first().click();
await p.getByLabel("Wishlist text").fill(`Hi team, need these
1. TikTok — US, UK, IN
Banco Azteca MX
https://play.google.com/store/apps/details?id=mx.com.bancoazteca.bazdigitalmovil
Brazil:
- Magalu
- PicPay android
com.shopee.id Indonesia
ZZQX Unknown App 9 (IN)
Thanks`);
await p.getByRole("button", { name: /select publisher/i }).click();
await p.getByPlaceholder("Search or add new").fill("QA Test Publisher");
await p.getByRole("button", { name: /Add .QA Test Publisher/ }).click();
await p.locator("#date").fill("2026-11-05");
await p.locator("#by").selectOption("Himanshu");
await p.getByRole("button", { name: /parse & preview/i }).click();
await p.getByText("Review before saving").waitFor({ timeout: 60000 });
await p.waitForTimeout(500);
const n = await p.locator("aside tbody tr").count();
ok(n === 6, "preview rows", String(n));
await shot("upload-preview");
const sheet = await p.locator("aside[role=dialog]").boundingBox();
ok(sheet.x >= 0 && sheet.x + sheet.width <= 1800, "preview sheet on screen");
await p.getByRole("button", { name: /^Save 5 offers$/ }).click();
await p.getByText("Upload saved").waitFor({ timeout: 20000 });
await shot("upload-done");
ok(await p.getByText(/1 line was sent to Needs Review/).isVisible(), "upload saved, 1 to review");
await p.getByRole("button", { name: /view uploads/i }).click();
await p.waitForURL(/\/uploads/);
await p.waitForTimeout(500);
const row = await text("tbody tr");
ok(row.includes("QA Test Publisher") && row.includes("Nov 5, 2026") && row.includes("Pasted text"), "upload listed with backdate", row.replace(/\s+/g, " ").slice(0, 110));
await shot("uploads-after");
const after = await offerCount();
ok(after === before + 3, "3 new offers, 2 merged into existing", `${before} -> ${after}`);
await p.goto(B + "/offers?publisher=" + encodeURIComponent("QA Test Publisher"), { waitUntil: "networkidle" });
ok(Number(await text("section p .num")) === 5, "publisher filter shows the 5 uploaded offers");
await shot("offers-new-publisher");
await p.goto(B + "/review", { waitUntil: "networkidle" });
ok((await p.locator("main ul > li").count()) === 6 && (await p.getByText("ZZQX Unknown App 9").count()) > 0, "unmatched line is in Needs Review");
ok((await text("aside nav .sb-badge-full")) === "6", "sidebar badge updated");

// 5. review: resolve one with a store link, dismiss another
const li = p.locator("main ul > li").filter({ hasText: "ZZQX Unknown App 9" });
await li.getByRole("textbox").fill("https://apps.apple.com/us/app/id711923939");
await li.getByRole("button", { name: /find app/i }).click();
await li.getByRole("button", { name: /add to wishlist/i }).waitFor({ timeout: 30000 });
await shot("review-found");
ok((await li.innerText()).includes("Cash App"), "review lookup found the app");
await li.getByRole("button", { name: /add to wishlist/i }).click();
await p.waitForFunction(() => document.querySelectorAll("main ul > li").length === 5, null, { timeout: 15000 });
await p.locator("main ul > li").first().getByRole("button", { name: "Dismiss" }).click();
await p.waitForFunction(() => document.querySelectorAll("main ul > li").length === 4, null, { timeout: 15000 });
ok(true, "review resolve and dismiss");

// 6. change a vertical by hand
await p.goto(B + "/offers?q=shopee+indonesia", { waitUntil: "networkidle" });
await p.locator("tbody tr td").first().click();
await p.getByLabel(/Vertical for/).selectOption("Other");
await p.waitForTimeout(1200);
await p.reload({ waitUntil: "networkidle" });
ok((await text("tbody tr")).includes("Other"), "manual vertical saved");

// 7. image upload (on-device reading)
const img = await ctx.newPage();
await img.setViewportSize({ width: 900, height: 420 });
await img.setContent(`<body style="font:28px/1.6 Arial;padding:30px;background:#fff;color:#111">Revolut - UK, DE<br>Spotify - US<br>Duolingo - BR, MX<br>Uber - IN</body>`);
await img.screenshot({ path: out + "sample-wishlist.png" });
await img.close();
await p.goto(B + "/", { waitUntil: "networkidle" });
await p.getByRole("button", { name: /new upload/i }).first().click();
await p.getByText("Upload image", { exact: true }).click();
await p.locator("input[type=file]").setInputFiles(out + "sample-wishlist.png");
await p.getByRole("button", { name: /select publisher/i }).click();
await p.getByPlaceholder("Search or add new").fill("QA Test");
await p.getByRole("button", { name: "QA Test Publisher", exact: true }).click();
await p.locator("#by").selectOption("Maansi");
await p.getByRole("button", { name: /read & preview/i }).click();
try {
  await p.getByText("Review before saving").waitFor({ timeout: 90000 });
  await p.waitForTimeout(500);
  const names = (await p.locator("aside tbody tr input[aria-label='App name']").evaluateAll((els) => els.map((e) => e.value))).join(" | ");
  const geos = (await p.locator("aside tbody tr input[aria-label='Geos']").evaluateAll((els) => els.map((e) => e.value))).join(" | ");
  ok(/revolut/i.test(names) && /spotify/i.test(names) && /duolingo/i.test(names) && /uber/i.test(names), "image read into apps", names);
  ok(/UK, DE/.test(geos) && /BR, MX/.test(geos), "image geos read", geos);
  await shot("image-preview");
  await p.getByRole("button", { name: /^Save \d+ offers?$/ }).click();
  await p.getByText("Upload saved").waitFor({ timeout: 20000 });
  ok(true, "image upload saved");
} catch (e) {
  ok(false, "image upload", String(e).slice(0, 200) + " | footer: " + (await p.locator("aside footer").innerText()).replace(/\s+/g, " "));
  await shot("image-fail");
}

// 8. undo both uploads, everything returns to baseline
await p.goto(B + "/uploads", { waitUntil: "networkidle" });
for (let i = 0; i < 2; i++) {
  await p.getByRole("button", { name: "Undo", exact: true }).first().click();
  await p.getByRole("button", { name: "Remove upload" }).click();
  await p.waitForFunction((k) => document.querySelectorAll("tbody button").length === k, 1 - i, { timeout: 15000 });
}
ok((await p.getByRole("button", { name: "Undo", exact: true }).count()) === 0, "both uploads undone");
const end = await offerCount();
ok(end === before, "offers back to baseline after undo", `${end}`);

ok(errs.length === 0, "no page or console errors", errs.slice(0, 6).join(" || "));
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
