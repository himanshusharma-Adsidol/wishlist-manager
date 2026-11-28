// Opens every dropdown / popover / sheet and verifies nothing paints over it and it stays on screen.
import { chromium } from "playwright";
import { signedIn } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/checks/", import.meta.url).pathname);
const b = await chromium.launch();
let bad = 0;
const sizes = [["z80", 1800, 1125, 0.8], ["z100", 1440, 900, 1], ["narrow", 1100, 800, 1]];
for (const [tag, w, h, dsf] of sizes) {
  const p = await (await signedIn(b, { viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
  p.on("pageerror", (e) => { bad++; console.log("PAGEERROR", tag, e.message); });
  const fresh = async () => { await p.goto("http://localhost:3210/", { waitUntil: "networkidle" }); await p.waitForTimeout(900); };
  // popover = nearest absolutely positioned panel that appeared after the click
  const verify = async (name, panelSel) => {
    await p.waitForTimeout(350);
    const r = await p.evaluate((sel) => {
      const els = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed");
      const el = els[els.length - 1];
      if (!el) return { missing: true };
      const b = el.getBoundingClientRect();
      const pts = [];
      for (const fx of [0.08, 0.5, 0.92]) for (const fy of [0.06, 0.3, 0.6, 0.94]) pts.push([b.left + b.width * fx, b.top + b.height * fy]);
      const covered = pts.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return !(t && el.contains(t)); }).length;
      return { covered, of: pts.length, off: b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight, box: [b.left, b.top, b.right, b.bottom].map(Math.round), vw: innerWidth, vh: innerHeight };
    }, panelSel);
    const ok = !r.missing && r.covered === 0 && !r.off;
    if (!ok) bad++;
    console.log(ok ? "ok  " : "FAIL", tag, name, JSON.stringify(r));
    await p.screenshot({ path: `${out}${tag}-${name}.png` });
  };
  const POP = "[data-popover]";
  for (const label of ["Geo", "Vertical", "Publisher"]) {
    await fresh();
    await p.locator("main").getByRole("button", { name: label, exact: true }).click();
    await verify("filter-" + label.toLowerCase(), POP);
  }
  await fresh();
  await p.locator("main button:has(svg.lucide-calendar)").click();
  await verify("date-range", POP);
  await fresh();
  await p.getByRole("button", { name: /change chart colour/i }).click();
  await verify("colour", POP);
  await fresh();
  await p.getByRole("button", { name: /new upload/i }).first().click();
  await verify("upload-sheet", "aside.sheet-in, div.fixed aside");
  await p.getByRole("button", { name: /select publisher/i }).click();
  await verify("upload-publisher", POP);
  // chart tooltip
  await fresh();
  const chart = p.locator(".recharts-wrapper").first();
  const cb = await chart.boundingBox();
  await p.mouse.move(cb.x + cb.width * 0.62, cb.y + cb.height * 0.5);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}${tag}-chart-tooltip.png` });
  // scrolled: open filter then scroll, popover must stay under the sticky top bar
  // horizontal overflow
  const ovf = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (ovf > 1) { bad++; console.log("FAIL", tag, "horizontal overflow", ovf); } else console.log("ok  ", tag, "no horizontal overflow");
  // every nav route renders
  for (const href of ["/offers", "/geos", "/verticals", "/publishers", "/top-demand", "/uploads", "/review"]) {
    const res = await p.goto("http://localhost:3210" + href, { waitUntil: "networkidle" });
    if (res.status() !== 200) { bad++; console.log("FAIL", tag, href, res.status()); }
  }
}
await b.close();
console.log(bad ? `\n${bad} PROBLEM(S)` : "\nALL CLEAR");
