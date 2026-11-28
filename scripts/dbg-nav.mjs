import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const p = await (await signedIn(b, { viewport: { width: 1440, height: 900 } })).newPage();
p.on("framenavigated", (f) => f === p.mainFrame() && console.log("NAV", f.url()));
p.on("console", (m) => console.log("CONSOLE", m.type(), m.text().slice(0, 160)));
await p.goto(BASE + (process.env.PAGE ?? "/"), { waitUntil: "load" });
await p.waitForTimeout(8000);
await b.close();
