// Shared by the test scripts: signs in with the local test account and returns a ready browser context.
import fs from "node:fs";
export const BASE = "http://localhost:3210";
export const creds = () => JSON.parse(fs.readFileSync(new URL("../data/test-login.json", import.meta.url), "utf8"));
export async function signedIn(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  const res = await ctx.request.post(BASE + "/api/auth/login", { data: creds(), headers: { origin: BASE } });
  if (!res.ok()) throw new Error("test login failed: " + res.status());
  return ctx;
}
