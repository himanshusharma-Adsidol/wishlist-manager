// Calendar range picker: presets, custom range by clicking, Apply, All time, and layout at three widths.
import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
let fails = 0;
const ok = (c, n, x = "") => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", n, x); };
const p = await (await signedIn(b, { viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 })).newPage();
p.on("pageerror", (e) => ok(false, "pageerror", e.message));
const trigger = () => p.locator("main button:has(svg.lucide-calendar)").first();
const total = async () => Number((await p.locator("main .num").filter({ hasText: /^\d[\d,]*$/ }).first().innerText()).replace(/,/g, ""));
await p.goto(BASE + "/offers", { waitUntil: "load" });
await p.waitForTimeout(800);
const all = await total();
await trigger().click();
const pop = p.locator("[data-popover]");
await pop.waitFor();
const items = (await pop.locator("ul > li button > span:first-child").allInnerTexts()).join(" | ");
ok(items === "This month | Last month | Last 3 months | Last 6 months | All time | Custom", "presets listed", items);
await p.screenshot({ path: out + "date-picker.png" });
await pop.getByRole("button", { name: /^This month/ }).click();
await p.waitForURL(/from=2026-11-01&to=2026-11-15|to=2026-11-15&from=2026-11-01/, { timeout: 8000 }).catch(() => {});
await p.waitForTimeout(900);
ok(p.url().includes("from=2026-11-01") && (await trigger().innerText()).includes("This month"), "This month applied and named on the button", p.url().split("?")[1]);
const thisMonth = await total();
await trigger().click();
await pop.getByRole("button", { name: /^Last month/ }).click();
await p.waitForTimeout(1000);
ok(p.url().includes("from=2026-10-01") && p.url().includes("to=2026-10-31"), "Last month is Oct 1 to Oct 31", p.url().split("?")[1]);
await trigger().click();
await pop.getByRole("button", { name: /^Last 6 months/ }).click();
await p.waitForTimeout(1000);
ok(/from=2026-05-1[56]/.test(p.url()) && (await total()) === all, "Last 6 months covers all the data", `${p.url().split("?")[1]} ${await total()}`);
// custom: click Oct 20 then Oct 25
await trigger().click();
await pop.getByRole("button", { name: /^Custom/ }).click();
await pop.getByRole("button", { name: "October 20, 2026" }).click();
await pop.getByRole("button", { name: "October 25, 2026" }).hover();
await p.screenshot({ path: out + "date-picker-custom.png" });
await pop.getByRole("button", { name: "October 25, 2026" }).click();
await pop.getByRole("button", { name: "Apply", exact: true }).click();
await p.waitForTimeout(1000);
const custom = await total();
ok(p.url().includes("from=2026-10-20") && p.url().includes("to=2026-10-25") && (await trigger().innerText()).includes("Oct 20") && custom < all, "custom range by clicking two days", `${p.url().split("?")[1]} ${custom}`);
ok((await pop.count()) === 0 || !(await pop.isVisible()), "picker closes after Apply");
// future days cannot be picked
await trigger().click();
await pop.getByRole("button", { name: "Next month" }).click();
ok(await pop.getByRole("button", { name: "November 20, 2026" }).isDisabled(), "days after today are disabled");
await pop.getByRole("button", { name: /^All time/ }).click();
await p.waitForTimeout(1000);
ok(!p.url().includes("from=") && (await total()) === all, "All time clears the range", p.url());
ok(thisMonth > 0 && thisMonth < all, "This month narrows the offers", `${thisMonth} of ${all}`);
// layout: picker fully on screen and not covered at three sizes
for (const [w, h, dsf] of [[1800, 1125, 0.8], [1280, 800, 1], [1054, 722, 1]]) {
  const q = await (await signedIn(b, { viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
  for (const path of ["/", "/offers", "/geos"]) {
    await q.goto(BASE + path, { waitUntil: "load" });
    await q.waitForTimeout(500);
    await q.locator("main button:has(svg.lucide-calendar)").first().click();
    await q.waitForTimeout(300);
    const r = await q.evaluate(() => {
      const el = document.querySelector("[data-popover]");
      const b = el.getBoundingClientRect();
      let cov = 0;
      for (let fx = 0.05; fx < 1; fx += 0.15) for (let fy = 0.05; fy < 1; fy += 0.15) { const t = document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy); if (!(t && el.contains(t))) cov++; }
      return { cov, off: b.left < 0 || b.right > innerWidth + 1 || b.top < 0 || b.bottom > innerHeight + 1, clipped: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 };
    });
    ok(!r.cov && !r.off && !r.clipped, `picker fully visible ${w}px ${path}`, JSON.stringify(r));
    if (w === 1054 && path === "/") await q.screenshot({ path: out + "date-picker-small.png" });
  }
}
await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASSED");
