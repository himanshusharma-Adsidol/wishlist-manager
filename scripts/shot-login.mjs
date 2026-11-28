import { chromium } from "playwright";
const out = decodeURIComponent(new URL("../screenshots/", import.meta.url).pathname);
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 0.8 })).newPage();
p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 240)));
await p.goto("http://localhost:3210/login", { waitUntil: "load" });
for (const t of [1200, 4000, 9000]) {
  await p.waitForTimeout(t === 1200 ? 1200 : t - (t === 4000 ? 1200 : 4000));
  await p.screenshot({ path: `${out}login-${t}.png` });
}
await p.fill("#username", "someone");
await p.fill("#password", "wrong-password-1");
await p.click("button[type=submit]");
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}login-error.png` });
const m = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
await m.goto("http://localhost:3210/login", { waitUntil: "load" });
await m.waitForTimeout(1200);
await m.screenshot({ path: `${out}login-mobile.png` });
await b.close();
