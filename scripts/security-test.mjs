// Attacks the running panel the way an outsider (and a malicious insider) would, and checks every attempt fails.
import { BASE, creds } from "./_login.mjs";
let fails = 0, n = 0;
const ok = (c, name, extra = "") => { n++; if (!c) fails++; console.log(c ? "ok  " : "FAIL", name, c ? "" : extra); };
const SECRETS = ["Banco Azteca", "Mobireach", "Helloads", "Afun.MX", "com.fetchrewards"];
const leaks = (body) => SECRETS.filter((s) => body.includes(s));
const ip = (i) => ({ "x-forwarded-for": `203.0.113.${i}` });
const f = (path, init = {}) => fetch(BASE + path, { redirect: "manual", ...init });
const json = (body, extra = {}) => ({ method: "POST", headers: { "content-type": "application/json", origin: BASE, ...extra }, body: JSON.stringify(body) });
const PAGES = ["/", "/offers", "/geos", "/verticals", "/publishers", "/top-demand", "/uploads", "/review", "/advertisers", "/advertisers/lists", "/matches"];
const APIS = [["POST", "/api/parse"], ["POST", "/api/parse-image"], ["POST", "/api/uploads"], ["DELETE", "/api/uploads/up_abcdef123"], ["POST", "/api/review"], ["POST", "/api/offers/vertical"], ["POST", "/api/linkedin/find"], ["POST", "/api/linkedin/set"], ["POST", "/api/advertisers/lists"], ["POST", "/api/advertisers/preview"], ["POST", "/api/advertisers/gsheet"], ["DELETE", "/api/advertisers/lists/al_abcdef123"], ["PATCH", "/api/advertisers/lists/al_abcdef123"], ["POST", "/api/advertisers/names"], ["POST", "/api/advertisers/lists/al_abcdef123/refresh"], ["POST", "/api/publishers/rename"]];

// --- 1. No session ---------------------------------------------------------
for (const p of PAGES) {
  const r = await f(p); const b = await r.text();
  ok(r.status === 307 && (r.headers.get("location") ?? "").includes("/login") && !leaks(b).length, `no session: page ${p} redirects, shows nothing`, `${r.status} ${leaks(b)}`);
}
for (const [m, p] of APIS) {
  const r = await f(p, { method: m, headers: { "content-type": "application/json", origin: BASE }, body: m === "DELETE" ? undefined : "{}" });
  ok(r.status === 401 && !leaks(await r.text()).length, `no session: ${m} ${p} refused`, String(r.status));
}

// --- 2. Forged / tampered session cookies (these pass the proxy pre-check) --
const forged = ["A".repeat(43), "' OR '1'='1", "../../etc/passwd", "eyJhbGciOiJub25lIn0.eyJ1IjoiYWRtaW4ifQ.", "x".repeat(5000), "admin"];
for (const c of forged) {
  const h = { cookie: `wm_session=${encodeURIComponent(c)}; __Host-wm_session=${encodeURIComponent(c)}` };
  let bad = [];
  for (const p of ["/", "/offers", "/review"]) {
    for (const extra of [{}, { rsc: "1" }, { "x-middleware-subrequest": "middleware:middleware:middleware:middleware:middleware", "x-middleware-subrequest-id": "1" }, { "next-router-prefetch": "1", rsc: "1" }]) {
      const r = await f(p, { headers: { ...h, ...extra } }); const b = await r.text();
      if (leaks(b).length || r.status === 200 && !b.includes("/login")) bad.push(`${p} ${JSON.stringify(extra)} -> ${r.status} ${leaks(b)}`);
    }
  }
  const r = await f("/api/parse", { ...json({ text: "Banco Azteca MX" }), headers: { "content-type": "application/json", origin: BASE, ...h } });
  if (r.status !== 401) bad.push("api " + r.status);
  ok(!bad.length, `forged cookie "${c.slice(0, 24)}" gets no data`, bad.join(" | "));
}
{ // header-only bypass attempts with no cookie
  let bad = [];
  for (const extra of [{ "x-middleware-subrequest": "src/proxy:src/proxy:src/proxy:src/proxy:src/proxy" }, { "x-middleware-subrequest": "middleware" }, { "x-forwarded-host": "localhost:3210", rsc: "1" }, { "x-nextjs-data": "1" }]) {
    const r = await f("/offers", { headers: extra }); const b = await r.text();
    if (r.status === 200 || leaks(b).length) bad.push(JSON.stringify(extra) + " " + r.status);
  }
  ok(!bad.length, "proxy-bypass headers do not open a page", bad.join(" | "));
}

// --- 3. Files that must never be served ------------------------------------
for (const p of ["/seed/offers.json", "/data/test-login.json", "/data/store.json", "/.env.local", "/.env", "/db/schema.sql", "/.git/config", "/package.json", "/_next/../seed/offers.json", "/api/../seed/offers.json"]) {
  const r = await f(p); const b = await r.text();
  ok(r.status !== 200 && !leaks(b).length && !b.includes("password"), `not served: ${p}`, String(r.status));
}

// --- 4. Login endpoint ------------------------------------------------------
const { username, password } = creds();
{
  let r = await f("/api/auth/login", { ...json({ username, password: "definitely-wrong" }, ip(10)) });
  ok(r.status === 401 && !r.headers.get("set-cookie"), "wrong password refused, no cookie");
  const msgA = (await r.json()).error;
  r = await f("/api/auth/login", { ...json({ username: "no.such.user", password: "x" }, ip(11)) });
  ok(r.status === 401 && (await r.json()).error === msgA, "unknown user gets the identical message (no user enumeration)");
  for (const u of ["' OR '1'='1' --", "admin'--", `${username}' OR 1=1 --`, "\" OR \"\"=\"", "'; drop table users; --"]) {
    r = await f("/api/auth/login", { ...json({ username: u, password: "' OR '1'='1" }, ip(12)) });
    ok(r.status === 401, `SQL injection login refused: ${u}`, String(r.status));
  }
  r = await f("/api/auth/login", { ...json({ username: { $ne: null }, password: { $ne: null } }, ip(13)) });
  ok(r.status === 401, "object-injection login refused", String(r.status));
  r = await f("/api/auth/login", { method: "POST", headers: { "content-type": "application/json", ...ip(14) }, body: JSON.stringify({ username, password }) });
  ok(r.status === 403, "login without Origin header blocked", String(r.status));
  r = await f("/api/auth/login", { ...json({ username, password }, { origin: "https://evil.example", ...ip(15) }) });
  ok(r.status === 403 && !r.headers.get("set-cookie"), "login from another site blocked", String(r.status));
  // brute force: the account locks after 5 wrong tries, even from rotating IPs, and even for the right password
  const victim = "lock.test.user";
  let codes = [];
  for (let i = 0; i < 7; i++) codes.push((await f("/api/auth/login", { ...json({ username: victim, password: "guess" + i }, ip(100 + i)) })).status);
  ok(codes.slice(0, 5).every((c) => c === 401) && codes.slice(5).every((c) => c === 429), "account locks after 5 failed tries (rotating IPs)", codes.join(","));
  codes = [];
  for (let i = 0; i < 22; i++) codes.push((await f("/api/auth/login", { ...json({ username: "spray" + i, password: "x" }, ip(77)) })).status);
  ok(codes.slice(0, 20).every((c) => c === 401) && codes.slice(20).every((c) => c === 429), "one IP is blocked after 20 failed tries across usernames", codes.join(","));
}

// --- 5. Real session --------------------------------------------------------
let r = await f("/api/auth/login", { ...json({ username, password }, ip(20)) });
const setCookie = r.headers.get("set-cookie") ?? "";
const prod = setCookie.startsWith("__Host-");
ok(r.status === 200 && /HttpOnly/i.test(setCookie) && /SameSite=lax/i.test(setCookie) && /Path=\//i.test(setCookie) && (!prod || (/; Secure/i.test(setCookie) && !/Domain=/i.test(setCookie))), `login sets an HttpOnly, SameSite${prod ? ", Secure, host-locked" : ""} cookie`, setCookie.replace(/=[^;]+/, "=…"));
const token = setCookie.split(";")[0];
ok(/^(__Host-)?wm_session=[A-Za-z0-9_-]{43}$/.test(token), "session token is 256 bits of randomness, not a user id");
const auth = { cookie: token };
r = await f("/offers", { headers: auth });
ok(r.status === 200 && leaks(await r.text()).length > 0, "signed-in user sees the data");

// CSRF: a valid session used from another site
for (const [name, h] of [["another site", { origin: "https://evil.example" }], ["no Origin", {}], ["null origin", { origin: "null" }], ["look-alike host", { origin: "http://localhost:3210.evil.example" }]]) {
  r = await f("/api/uploads", { method: "POST", headers: { "content-type": "application/json", ...auth, ...h }, body: JSON.stringify({ publisher: "X", date: "2026-11-01", items: [{ appName: "CSRF" }] }) });
  ok(r.status === 403, `cross-site request (${name}) blocked`, String(r.status));
}

// Malicious content from a signed-in user must be neutralised
r = await f("/api/uploads", { ...json({ publisher: "<script>alert(1)</script>Sec Test", date: "2026-11-02", postedBy: "\"><img src=x onerror=alert(1)>", items: [
  { appName: "<img src=x onerror=alert(1)>XSSPROBE", androidUrl: "javascript:alert(document.cookie)", iosUrl: "https://evil.example/phish", iconUrl: "https://evil.example/track.png", androidPackage: "../../etc/passwd", iosAppId: "1 OR 1=1", geos: ["US", "<b>", "ZZ"], vertical: "Hacked", platform: "x" },
  { appName: "SQLPROBE'); drop table uploads; --", geos: ["IN"], androidPackage: "com.legit.app", iconUrl: "https://is1-ssl.mzstatic.com/ok.png" },
] }, auth) });
const up = await r.json();
ok(r.status === 200 && up.saved === 2, "hostile upload accepted only after cleaning", JSON.stringify(up));
r = await f("/offers?q=PROBE", { headers: auth }); let html = await r.text();
ok(!html.includes("javascript:alert") && !html.includes("evil.example") && !html.includes("<img src=x onerror") && !html.includes("../../etc/passwd"), "no script link, foreign host or raw HTML reaches the page");
ok(html.includes("&lt;img src=x onerror") || html.includes("\\u003cimg"), "hostile app name is shown as plain text");
r = await f("/uploads", { headers: auth }); html = await r.text();
ok(!html.includes("<script>alert(1)</script>") && !html.includes('"><img src=x'), "hostile publisher / poster name is escaped");
r = await f("/offers", { headers: auth });
ok(r.status === 200 && leaks(await r.text()).length > 0, "tables intact after SQL-injection strings");
r = await f("/api/uploads/" + encodeURIComponent("up_x' OR '1'='1"), { method: "DELETE", headers: { origin: BASE, ...auth } });
ok(r.status === 404, "SQL injection in upload id refused", String(r.status));
r = await f("/api/uploads/..%2F..%2Fapi%2Fauth%2Flogout", { method: "DELETE", headers: { origin: BASE, ...auth } });
ok(r.status === 404 || r.status === 405 || r.status === 400, "path traversal in upload id refused", String(r.status));
r = await f("/api/uploads/" + up.id, { method: "DELETE", headers: { origin: BASE, ...auth } });
ok(r.status === 200, "test upload removed");

// input limits
r = await f("/api/parse", { ...json({ text: "A".repeat(300000) }, auth) });
ok(r.status === 400, "oversized text refused", String(r.status));
r = await f("/api/uploads", { ...json({ publisher: "X", date: "2026-11-01", items: Array.from({ length: 500 }, (_, i) => ({ appName: "a" + i })) }, auth) });
ok(r.status === 400, "oversized upload refused", String(r.status));
r = await f("/api/uploads", { ...json({ publisher: "X", date: "2099-01-01", items: [{ appName: "a" }] }, auth) });
ok(r.status === 400, "future date refused", String(r.status));
r = await f("/api/offers/vertical", { ...json({ id: "of_0001", vertical: "<script>" }, auth) });
ok(r.status === 400, "unknown vertical refused", String(r.status));
r = await f("/api/parse", { ...json({ text: "https://play.google.com/store/apps/details?id=127.0.0.1\nhttp://169.254.169.254/latest/meta-data\nhttp://localhost:3210/api/auth/login" }, auth) });
const parsed = await r.text();
ok(r.status === 200 && !parsed.includes("169.254") && !parsed.includes("meta-data"), "parser cannot be used to fetch internal addresses", parsed.slice(0, 200));

// open redirect after login
for (const next of ["//evil.example", "https://evil.example", "/\\evil.example", "/login", "/api/auth/logout"]) {
  r = await f("/login?next=" + encodeURIComponent(next), { headers: auth });
  const loc = r.headers.get("location") ?? "";
  ok(r.status === 307 && (loc === "/" || new URL(loc, BASE).href === BASE + "/"), `login redirect cannot leave the site: next=${next}`, loc);
}

// headers
for (const p of ["/login", "/offers"]) {
  r = await f(p, { headers: auth });
  const h = (k) => r.headers.get(k) ?? "";
  const miss = [];
  if (!/frame-ancestors 'none'/.test(h("content-security-policy")) || !/default-src 'self'/.test(h("content-security-policy"))) miss.push("csp");
  if (h("x-frame-options") !== "DENY") miss.push("xfo");
  if (h("x-content-type-options") !== "nosniff") miss.push("nosniff");
  if (!/max-age=63072000/.test(h("strict-transport-security"))) miss.push("hsts");
  if (!/no-store/.test(h("cache-control"))) miss.push("cache");
  if (h("referrer-policy") !== "no-referrer") miss.push("referrer");
  if (!/noindex/.test(h("x-robots-tag"))) miss.push("robots");
  if (h("x-powered-by")) miss.push("x-powered-by leaks");
  ok(!miss.length, `security headers on ${p}`, miss.join(","));
}

// logout kills the session on the server, not just the cookie
r = await f("/api/auth/logout", { method: "POST", headers: { ...auth } });
ok(r.status === 403, "logout cannot be triggered from another site", String(r.status));
r = await f("/api/auth/logout", { method: "POST", headers: { origin: BASE, ...auth } });
ok(r.status === 200, "logout works");
r = await f("/offers", { headers: auth }); html = await r.text();
ok(r.status === 307 && !leaks(html).length, "old cookie is dead after logout", String(r.status));
r = await f("/api/parse", { ...json({ text: "Banco Azteca" }, auth) });
ok(r.status === 401, "old cookie cannot call the API after logout", String(r.status));

console.log(`\n${n - fails}/${n} passed` + (fails ? `, ${fails} FAILED` : " — ALL PASSED"));
process.exit(fails ? 1 : 0);
