// Statuses as agencies write them: paste a sheet with many wordings, include them, check the three filters and tags.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
const p = await (await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 })).newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
p.on("pageerror", (e) => ok(false, "pageerror", e.message));
const rows = [["Banco Azteca", "Not active"], ["Western Union", "🟠Pause"], ["Fetch", "Freeze"], ["SportyBet", "💰Budget Over"], ["Magalu", "Active"], ["Openbank", "🟢 LIVE"], ["Liverpool", "`Limited CAP"], ["Movida", "Setting up"], ["Netshoes", "Up coming in NOV 2026"], ["Akbank", ""]];
const text = "Offer\tStatus\tGEO\tPayout\n" + rows.map(([n, s]) => `${n}\t${s}\tUS\t$1`).join("\n");
await p.goto(BASE + "/advertisers", { waitUntil: "load" });
await p.getByRole("button", { name: /upload offer list/i }).click();
await p.getByRole("button", { name: /select or add advertiser/i }).click();
await p.getByPlaceholder("Search or add new").fill("Status Test");
await p.getByRole("button", { name: /Add .Status Test/ }).click();
await p.locator("#adv-by").selectOption("Himanshu");
await p.getByText("Paste cells", { exact: true }).click();
await p.getByLabel("Pasted cells").fill(text);
await p.getByLabel(/Include paused/).check();
await p.getByRole("button", { name: /read & preview/i }).click();
await p.getByText("Review the offer list").waitFor({ timeout: 60000 });
await p.getByRole("button", { name: /^Save 10 offers$/ }).click();
await p.getByText("Offer list saved").waitFor({ timeout: 60000 });
await p.goto(BASE + "/advertisers?advertiser=Status+Test", { waitUntil: "load" });
await p.waitForTimeout(800);
const seg = (await p.getByRole("radiogroup", { name: "Offer status" }).innerText()).replace(/\s+/g, " ");
ok(seg === "All 10 Live 4 Paused 4 Upcoming 2", "counts: 4 live, 4 paused, 2 upcoming", seg);
const count = async () => Number(await p.locator("main section p .num").first().innerText());
for (const [label, n] of [["Paused 4", 4], ["Upcoming 2", 2], ["Live 4", 4]]) {
  await p.getByRole("radio", { name: label }).click();
  await p.waitForTimeout(900);
  ok((await count()) === n, `${label.split(" ")[0]} filter shows ${n}`, String(await count()));
  if (label.startsWith("Paused")) {
    const names = await p.locator("main tbody tr[aria-expanded] td:first-child").allInnerTexts();
    ok(names.every((t) => /paused/i.test(t)), "every paused row carries the Paused tag");
    await p.screenshot({ path: out + "states-paused.png" });
  }
}
// Match Offers: live by default
await p.goto(BASE + "/matches?advertiser=Status+Test", { waitUntil: "load" });
await p.waitForTimeout(800);
const def = await p.locator("main tbody tr[aria-expanded]").count();
const segM = (await p.getByRole("radiogroup", { name: "Offer status" }).innerText()).replace(/\s+/g, " ");
await p.goto(BASE + "/matches?advertiser=Status+Test&status=all", { waitUntil: "load" });
await p.waitForTimeout(800);
const allM = await p.locator("main tbody tr[aria-expanded]").count();
ok(def < allM && /Live/.test(segM), "Match Offers hides paused and upcoming unless All is chosen", `${def} live of ${allM}; ${segM}`);
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
