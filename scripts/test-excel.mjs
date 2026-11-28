// Uploads real wishlist workbooks through the Upload Excel mode and checks the result. Run reset-local afterwards.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/e2e/", import.meta.url).pathname);
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const p = await ctx.newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
p.on("pageerror", (e) => ok(false, "pageerror", e.message));
const count = async () => { await p.goto(BASE + "/offers", { waitUntil: "load" }); await p.waitForTimeout(600); return Number((await p.locator("section p .num").first().innerText()).replace(/,/g, "")); };
const before = await count();

async function upload(file, { publisher } = {}) {
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.getByRole("button", { name: /new upload/i }).first().click();
  await p.getByText("Upload Excel", { exact: true }).click();
  await p.locator('input[type=file][accept*="xlsx"]').setInputFiles(file);
  await p.getByText("Columns found:").waitFor({ timeout: 30000 });
  const info = (await p.locator("aside .fade.mt-3").innerText()).replace(/\s+/g, " ");
  if (publisher) {
    await p.getByRole("button", { name: /select publisher/i }).click();
    await p.getByPlaceholder("Search or add new").fill(publisher);
    await p.getByRole("button", { name: new RegExp("Add .?" + publisher) }).click();
  }
  await p.locator("#by").selectOption("Dheeraj");
  await p.getByRole("button", { name: /read & preview/i }).click();
  await p.getByText("Review before saving").waitFor({ timeout: 600000 });
  await p.waitForTimeout(500);
  const rows = await p.locator("aside tbody tr").count();
  const summary = (await p.locator("aside .border-b.px-6.py-3").innerText()).replace(/\s+/g, " ");
  return { info, rows, summary };
}

// 1. the combined sheet this panel was seeded from: every app already exists, publishers come from the file
const A = "/Users/himanshucr14/Wishlist data/Wishlist_Offers_Oct1-Nov14_2026_v3.xlsx";
let r = await upload(A);
console.log("   ", r.info.slice(0, 260));
ok(r.rows === 488, "combined sheet: 488 rows read", `${r.rows} | ${r.summary}`);
ok(/Publishers are taken from the file \(\d+ found\)/.test(r.info) && /Dates are taken from the file/.test(r.info), "combined sheet: publishers and dates detected");
await p.screenshot({ path: out + "excel-preview.png" });
const first = await p.locator("aside tbody tr").first().innerText();
ok(/In wishlist/.test(first) && /publishers|Helloads/.test(first), "first row matched an existing offer with its publishers", first.replace(/\s+/g, " ").slice(0, 120));
await p.getByRole("button", { name: /^Save \d+ offers?$/ }).click();
await p.getByText("Upload saved").waitFor({ timeout: 120000 });
const done = (await p.locator("aside[role=dialog]").innerText()).replace(/\s+/g, " ");
ok(/across \d+ publishers/.test(done), "saved across publishers", done.slice(0, 140));
await p.screenshot({ path: out + "excel-done.png" });
const after = await count();
ok(after >= before && after - before <= 30, "re-importing the same sheet merges instead of duplicating", `${before} -> ${after}`);
await p.goto(BASE + "/uploads", { waitUntil: "load" });
const excelRows = await p.locator("tbody tr", { hasText: "Excel" }).count();
ok(excelRows >= 30, "one Excel upload entry per publisher", String(excelRows));

// 2. the older Aug-Oct workbook: new apps appear
const Bf = "/Users/himanshucr14/Wishlist data/Wishlist_Offers_Aug1-Oct31_2026.xlsx";
r = await upload(Bf);
console.log("   ", r.info.slice(0, 260));
ok(r.rows > 100, "Aug-Oct workbook read", `${r.rows} rows | ${r.summary}`);
await p.screenshot({ path: out + "excel-preview-aug.png" });
await p.getByRole("button", { name: /^Save \d+ offers?$/ }).click();
await p.getByText("Upload saved").waitFor({ timeout: 180000 });
const after2 = await count();
ok(after2 > after, "Aug-Oct workbook added new offers", `${after} -> ${after2}`);
await p.goto(BASE + "/", { waitUntil: "load" });
await p.waitForTimeout(1200);
const range = await p.locator("main button:has(svg.lucide-calendar)").innerText();
ok(/Aug|Sep/.test(range), "date range now reaches back before October", range.replace(/\s+/g, " "));
await p.screenshot({ path: out + "overview-after-excel.png" });

// 3. a publisher's own simple CSV (no publisher column)
const fs = await import("node:fs");
fs.writeFileSync(out + "simple.csv", "App Name,Country,Store URL\nDuolingo,\"Brazil, Mexico\",https://apps.apple.com/us/app/id570060128\nSpotify,US,\nZZ Not A Real App 77,IN,\n");
r = await upload(out + "simple.csv", { publisher: "CSV Test Pub" });
ok(r.rows === 3 && /No publisher column/.test(r.info), "simple CSV read, publisher from the form", `${r.rows} | ${r.info.slice(-170)}`);
const geos = (await p.locator("aside tbody tr input[aria-label='Geos']").evaluateAll((e) => e.map((x) => x.value))).join(" | ");
ok(geos.startsWith("BR, MX | US | IN"), "country names became geo codes", geos);
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
