// Uploads the sample agency offer list and checks offers, matches, publisher dates, replace, and removal.
import fs from "node:fs";
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const FILE = "/Users/himanshucr14/Downloads/Offers _ InApp _ Novermber 2026.xlsx";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const p = await ctx.newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
p.on("pageerror", (e) => ok(false, "pageerror", e.message));

await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.waitForTimeout(800);
ok(await p.getByText("No offer lists yet").isVisible(), "empty state before any upload");
await p.screenshot({ path: out + "adv-sidebar.png" });
await p.getByRole("button", { name: /upload offer list/i }).click();
await p.getByRole("button", { name: /select or add advertiser/i }).click();
await p.getByPlaceholder("Search or add new").fill("Think Mobile");
await p.getByRole("button", { name: /Add .Think Mobile/ }).click();
await p.locator("#adv-by").selectOption("Himanshu");
await p.locator('aside[role=dialog] input[type=file]').setInputFiles(FILE);
await p.getByText("Columns found:").waitFor({ timeout: 30000 });
const info = (await p.locator("aside[role=dialog] .fade.mt-3").innerText()).replace(/\s+/g, " ");
console.log("    ", info);
await p.screenshot({ path: out + "adv-upload.png" });
await p.getByRole("button", { name: /read & preview/i }).click();
await p.getByText("Review the offer list").waitFor({ timeout: 60000 });
await p.waitForTimeout(600);
const summary = (await p.locator("aside[role=dialog] .border-b.px-6.py-3").innerText()).replace(/\s+/g, " ");
const nRows = await p.locator("aside[role=dialog] tbody tr").count();
console.log("    ", summary, "| rows", nRows);
ok(nRows === 20 && /50 paused or inactive left out/.test(info), "20 live offers read, 50 paused left out", `${nRows} | ${info}`);
const sample = await p.locator("aside[role=dialog] tbody tr").evaluateAll((rs) => rs.slice(0, 12).map((r) => [r.querySelector("td p")?.textContent, r.querySelector("input")?.value, r.querySelectorAll("td")[3]?.textContent, r.querySelectorAll("td")[4]?.textContent].join(" | ")));
console.log("     " + sample.join("\n     "));
await p.screenshot({ path: out + "adv-preview.png" });
await p.getByRole("button", { name: /^Save \d+ offers$/ }).click();
await p.getByText("Offer list saved").waitFor({ timeout: 60000 });
const done = (await p.locator("aside[role=dialog]").innerText()).replace(/\s+/g, " ");
console.log("    ", done.slice(0, 220));
ok(/offers saved for Think Mobile/.test(done), "saved");

await p.goto(BASE + "/matches", { waitUntil: "load" });
await p.waitForTimeout(1000);
const mCount = await p.locator("main tbody tr").count();
ok(mCount > 0, "matches page lists matched offers", String(mCount));
const all = await p.locator("main tbody tr").evaluateAll((rs) => rs.map((r) => (r.querySelector("td")?.innerText ?? "").split("\n")[0] + " <- " + ((r.querySelector("td")?.innerText ?? "").split("\n")[1] ?? "")));
console.log("     matched: " + all.join(" | "));
await p.screenshot({ path: out + "matches.png" });
const firstRow = (await p.locator("main tbody tr").first().innerText()).replace(/\s+/g, " ");
console.log("     first match:", firstRow.slice(0, 200));
await p.locator("main tbody tr").first().click();
await p.waitForTimeout(400);
ok(await p.getByText(/publishers who asked/i).first().isVisible(), "match row expands with all publishers");
await p.screenshot({ path: out + "matches-open.png" });
const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /export csv/i }).click()]);
const csv = fs.readFileSync(await dl.path(), "utf8");
ok(csv.split("\n")[0].includes("Last requested") && csv.split("\n").length > mCount, "CSV has one line per offer and publisher", `${csv.split("\n").length - 1} lines`);
await p.goto(BASE + "/matches?view=publisher", { waitUntil: "load" });
await p.waitForTimeout(800);
ok((await p.locator("main section p.text-\\[0\\.9375rem\\]").count()) > 0, "by-publisher view groups by publisher");
await p.screenshot({ path: out + "matches-by-publisher.png" });
await p.goto(BASE + "/advertisers?matched=1", { waitUntil: "load" });
await p.waitForTimeout(800);
ok((await p.locator("main tbody tr").count()) === Math.min(mCount, 50), "In demand only shows the matched offers", `${await p.locator("main tbody tr").count()} vs ${mCount}`);
await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.waitForTimeout(800);
await p.screenshot({ path: out + "adv-offers.png" });

// paste: the same list as tab-separated cells, added to the current list instead of replacing it
await p.goto(BASE + "/advertisers/lists", { waitUntil: "load" });
await p.waitForTimeout(600);
ok((await p.locator("tbody tr").count()) === 1 && (await p.locator("tbody").getByText("Current", { exact: true }).count()) === 1, "lists page shows the current list");
await p.getByRole("button", { name: /upload offer list/i }).click();
await p.getByRole("button", { name: /select or add advertiser/i }).click();
await p.getByPlaceholder("Search or add new").fill("think");
await p.getByRole("button", { name: "Think Mobile", exact: true }).click();
await p.locator("#adv-by").selectOption("Maansi");
ok(await p.getByText(/already has an offer list/).isVisible(), "existing advertiser offers replace or add");
await p.getByText("Paste cells", { exact: true }).click();
await p.getByLabel("Pasted cells").fill("Offer Name\tGEO\tOS\tPayout\tGoogle play link\nBanco Azteca\tMX\tAndroid\t1,2$\thttps://play.google.com/store/apps/details?id=mx.com.bancoazteca.bazdigitalmovil\nNot A Real App 4411\tIN\tiOS\t2$\t\n");
await p.getByRole("button", { name: /read & preview/i }).click();
await p.getByText("Review the offer list").waitFor({ timeout: 30000 });
ok((await p.locator("aside[role=dialog] tbody tr").count()) === 2, "pasted cells read");
const pr = (await p.locator("aside[role=dialog] tbody tr").first().innerText()).replace(/\s+/g, " ");
ok(/16 publishers/.test(pr), "pasted Banco Azteca matched the wishlist by store id", pr);
await p.getByRole("button", { name: /^Save 2 offers$/ }).click();
await p.getByText("Offer list saved").waitFor({ timeout: 30000 });
await p.goto(BASE + "/advertisers/lists", { waitUntil: "load" });
await p.waitForTimeout(600);
ok((await p.locator("tbody").getByText("Current", { exact: true }).count()) === 1 && (await p.locator("tbody").getByText("Not used", { exact: true }).count()) === 1, "replacing marks the older list as not used");
await p.screenshot({ path: out + "adv-lists.png" });

// Google Sheet link that is not shared, and one that is not a sheet
for (const [u, want] of [["https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd/edit#gid=0", /not shared publicly/], ["https://evil.example/sheet.csv", /not a Google Sheets link/]]) {
  const r = await ctx.request.post(BASE + "/api/advertisers/gsheet", { data: { url: u }, headers: { origin: BASE } });
  ok(want.test((await r.json()).error ?? ""), "google sheet link handled: " + u.slice(0, 40), String(r.status()));
}

// remove the current list: the earlier one takes over again
await p.getByRole("button", { name: "Remove", exact: true }).first().click();
await p.getByRole("button", { name: "Remove for good" }).click();
await p.waitForTimeout(1500);
ok((await p.locator("tbody tr").count()) === 1 && (await p.locator("tbody").getByText("Current", { exact: true }).count()) === 1, "after removing, the remaining list is current again");
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
