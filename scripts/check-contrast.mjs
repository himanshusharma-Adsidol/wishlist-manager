// Every piece of visible text must reach 4.5:1 contrast against its background.
import { chromium } from "playwright";
import { signedIn } from "./_login.mjs";
const b = await chromium.launch();
const p = await (await signedIn(b, { viewport: { width: 1800, height: 1125 } })).newPage();
let bad = 0;
const pages = ["/", "/offers", "/geos", "/verticals", "/publishers", "/top-demand", "/uploads", "/review", "/advertisers", "/advertisers/lists", "/matches", "/matches?view=publisher"];
for (const path of [...pages, "sheet"]) {
  if (path === "sheet") {
    await p.goto("http://localhost:3210/", { waitUntil: "load" });
    await p.getByRole("button", { name: /new upload/i }).first().click();
  } else await p.goto("http://localhost:3210" + path, { waitUntil: "load" });
  await p.waitForTimeout(900);
  if (path === "/offers") { await p.locator("tbody tr").first().click(); await p.waitForTimeout(700); }
  const found = await p.evaluate(() => {
    const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const raw = getComputedStyle(e).backgroundColor; if (!raw.startsWith("rgb")) return [250, 250, 249]; const c = rgb(raw); if (c.length >= 3 && (c[3] === undefined || c[3] > 0.5)) return c; } return [255, 255, 255]; };
    const out = new Map();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = n.textContent.trim(); const el = n.parentElement;
      if (!t || !el) continue;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (r.width === 0 || cs.visibility === "hidden" || el.closest("[disabled]")) continue;
      let op = 1; for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      const fg = rgb(cs.color), bg = bgOf(el);
      const mix = fg.slice(0, 3).map((v, i) => v * op + bg[i] * (1 - op));
      const [a, c] = [lum(mix), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (c + 0.05);
      if (ratio < 4.5) { const k = `${cs.color} on ${bg.slice(0, 3)} op=${op}`; if (!out.has(k)) out.set(k, `${ratio.toFixed(2)}:1 "${t.slice(0, 40)}" <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 60)}">`); }
    }
    return [...out.entries()];
  });
  // placeholders
  for (const [k, v] of found) { bad++; console.log("FAIL", path, k, v); }
  if (!found.length) console.log("ok  ", path);
}
await b.close();
console.log(bad ? `\n${bad} LOW-CONTRAST STYLE(S)` : "\nALL CLEAR");
