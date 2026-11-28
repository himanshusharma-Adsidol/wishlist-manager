import { chromium } from "playwright";
import { signedIn, BASE } from "./_login.mjs";
const b = await chromium.launch();
const ctx = await signedIn(b);
const html = await (await ctx.request.get(BASE + "/offers")).text();
const sug = [...html.matchAll(/linkedinStatus\\?":\\?"suggested/g)].length;
const urls = [...new Set([...html.matchAll(/linkedin\\?":\\?"(https:\/\/www\.linkedin\.com\/company\/[^"\\]+)\\?",\\?"linkedinStatus\\?":\\?"suggested/g)].map((m) => m[1]))];
console.log("suggested offers:", sug, urls.slice(0, 6).join(" "));
await b.close();
