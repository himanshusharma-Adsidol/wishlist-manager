// Sync button test: needs a local list whose stored status differs from its Google Sheet (see the seed used in testing). Dev server on :3210, log kept OUTSIDE the project folder.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 0.8 });
const p = await ctx.newPage();
await p.goto(BASE + "/advertisers?status=all&advertiser=Inapp"); await p.waitForLoadState("networkidle"); await p.waitForTimeout(3000);
console.log("before:", (await p.locator("[data-filterbar]").innerText()).replace(/\s+/g, " "));
await p.getByRole("button", { name: /Sync with sheets/ }).click();
await p.screenshot({ path: "data/_sync-busy.png" });
await p.getByText(/Everything was already in sync|Sync finished/).waitFor({ timeout: 90000 });
await p.waitForTimeout(1500);
console.log("panel:", (await p.locator('[role="status"]').innerText()).replace(/\s+/g, " "));
await p.screenshot({ path: "data/_sync-done.png" });
console.log("after:", (await p.locator("[data-filterbar]").innerText()).replace(/\s+/g, " "));
// a second run must find nothing to change
await p.getByRole("button", { name: "Close" }).click();
await p.getByRole("button", { name: /Sync with sheets/ }).click();
await p.getByText(/Everything was already in sync|Sync finished/).waitFor({ timeout: 90000 });
console.log("second run:", (await p.locator('[role="status"]').innerText()).replace(/\s+/g, " "));
await p.goto(BASE + "/advertisers/lists");
console.log("lists page has button:", await p.getByRole("button", { name: /Sync with sheets/ }).count());
await b.close();
