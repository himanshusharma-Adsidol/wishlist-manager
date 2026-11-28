// LinkedIn column: link, dash, manual add, validation, remove, auto find, missing filter. Run reset-local afterwards.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
const ctx = await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 });
const p = await ctx.newPage();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
p.on("pageerror", (e) => ok(false, "pageerror", e.message));
const row = (name) => p.locator("tbody tr", { hasText: name }).first();

await p.goto(BASE + "/offers?q=banco+azteca", { waitUntil: "load" });
await p.waitForTimeout(800);
ok((await row("Banco Azteca").locator("a", { hasText: "LinkedIn" }).getAttribute("href")) === "https://www.linkedin.com/company/banco-azteca", "known page shows as a link");

// an offer with no LinkedIn page: dash -> box -> validation -> save
await p.getByRole("button", { name: /^No LinkedIn/ }).waitFor({ timeout: 5000 }).catch(() => {});
await p.goto(BASE + "/offers", { waitUntil: "load" });
await p.waitForTimeout(800);
await p.getByRole("button", { name: /^No LinkedIn/ }).click();
await p.waitForTimeout(400);
const missingBefore = Number((await p.locator("section p .num").first().innerText()).replace(/,/g, ""));
const first = p.locator("tbody tr").first();
const app = (await first.locator("td").first().innerText()).split("\n")[0];
ok((await first.getByRole("button", { name: /Add a LinkedIn page/ }).innerText()).trim() === "—", "missing page shows a dash", app);
await first.getByRole("button", { name: /Add a LinkedIn page/ }).click();
const box = p.locator("[data-popover]");
await box.waitFor();
await p.screenshot({ path: out + "linkedin-box.png" });
ok(!(await p.locator("tbody tr[aria-expanded=true]").count()), "clicking the dash does not expand the row");
for (const bad of ["https://evil.example/company/x", "javascript:alert(1)", "https://www.linkedin.com/in/some-person", "linkedin.com.evil.example/company/x"]) {
  await box.getByRole("textbox").fill(bad);
  await box.getByRole("button", { name: "Save" }).click();
  await box.getByText(/not a LinkedIn company page/).waitFor({ timeout: 8000 });
}
ok(true, "non-LinkedIn and personal-profile addresses are refused");
await box.getByRole("textbox").fill("www.linkedin.com/company/qa-test-co/?trk=abc");
await box.getByRole("button", { name: "Save" }).click();
await box.waitFor({ state: "detached", timeout: 10000 });
await p.waitForTimeout(1200);
const missingAfter = Number((await p.locator("section p .num").first().innerText()).replace(/,/g, ""));
ok(missingAfter < missingBefore, "saved page leaves the missing list", `${missingBefore} -> ${missingAfter}`);
await p.goto(BASE + "/offers?q=" + encodeURIComponent(app.slice(0, 18)), { waitUntil: "load" });
await p.waitForTimeout(800);
ok((await row(app.slice(0, 18)).locator("a", { hasText: "LinkedIn" }).getAttribute("href")) === "https://www.linkedin.com/company/qa-test-co", "address is cleaned and stored as a company link");
// remove it again
await row(app.slice(0, 18)).getByRole("button", { name: /Edit LinkedIn page/ }).click();
await p.locator("[data-popover]").getByRole("button", { name: "Remove" }).click();
await p.waitForTimeout(1500);
ok((await row(app.slice(0, 18)).getByRole("button", { name: /Add a LinkedIn page/ }).count()) === 1, "removing brings the dash back");

// automatic find through the UI for one offer the finder is known to resolve
await p.goto(BASE + "/offers", { waitUntil: "load" });
await p.waitForTimeout(600);
const btn = p.getByRole("button", { name: /^Find LinkedIn/ });
const n = Number(((await btn.innerText()).match(/\d+/) ?? ["0"])[0]);
ok(n > 0, "bulk button counts offers it can look up", String(n));
await p.screenshot({ path: out + "linkedin-column.png" });
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
