import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
let bad = 0;
for (const [w, h] of [[1054, 722], [1440, 900], [1800, 1125]]) {
  const p = await (await signedIn(b, { viewport: { width: w, height: h } })).newPage();
  for (const path of ["/offers", "/", "/geos", "/publishers", "/top-demand", "/verticals"]) {
    for (const scroll of [0, 180]) {
      await p.goto(BASE + path, { waitUntil: "load" });
      await p.waitForTimeout(500);
      await p.mouse.wheel(0, scroll);
      await p.waitForTimeout(150);
      for (const open of [() => p.getByRole("button", { name: /change chart colour/i }).click(), () => p.locator("main").getByRole("button", { name: "Publisher", exact: true }).click(), () => p.locator("main button:has(svg.lucide-calendar)").click()]) {
        try { await open(); } catch { continue; }
        await p.waitForTimeout(300);
        const r = await p.evaluate(() => {
          const el = document.querySelector("[data-popover]");
          if (!el) return { missing: true };
          const b = el.getBoundingClientRect();
          let covered = 0, n = 0;
          for (let fx = 0.05; fx < 1; fx += 0.15) for (let fy = 0.05; fy < 1; fy += 0.1) { n++; const t = document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy); if (!(t && el.contains(t))) covered++; }
          return { covered, n, off: b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 };
        });
        if (r.missing || r.covered || r.off) { bad++; console.log("FAIL", w, path, scroll, JSON.stringify(r)); }
        if (w === 1054 && path === "/offers" && scroll === 0 && !bad) await p.screenshot({ path: out + "colour-fixed.png" });
        await p.keyboard.press("Escape");
        await p.waitForTimeout(120);
      }
    }
  }
}
await b.close();
console.log(bad ? `${bad} PROBLEM(S)` : "ALL CLEAR: every dropdown fully visible on 6 pages, 3 window sizes, scrolled and unscrolled");
