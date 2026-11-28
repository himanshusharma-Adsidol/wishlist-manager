import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { cache } from "react";
import { SESSION_COOKIE } from "../session-cookie";
import { query } from "./db";
import { DUMMY_HASH, verifyPassword } from "./password";
import { audit } from "./audit";

export interface User {
  username: string;
  role: string;
}

const SESSION_DAYS = 7;
const MAX_FAILS_PER_USER = 5;
const MAX_FAILS_PER_IP = 20;
const WINDOW_MIN = 15;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}

/** The signed-in user for this request, or null. The cookie holds a random token; only its hash is stored. */
export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const rows = await query<User>(
    "select u.username, u.role from sessions s join users u on u.username = s.username where s.token_hash = $1 and s.expires_at > now()",
    [sha(token)],
  );
  return rows[0] ?? null;
});

/** For pages: anyone not signed in is sent to the login page. */
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * For API routes: returns the user, or the response to send back.
 * State-changing requests must also come from this site (blocks cross-site request forgery).
 */
export async function guard(req: Request): Promise<{ user: User } | { deny: NextResponse }> {
  const user = await getUser();
  if (!user) return { deny: NextResponse.json({ error: "Sign in to continue." }, { status: 401 }) };
  if (req.method !== "GET" && req.method !== "HEAD" && !(await sameOrigin(req))) {
    return { deny: NextResponse.json({ error: "Request blocked." }, { status: 403 }) };
  }
  return { user };
}

export async function sameOrigin(req: Request): Promise<boolean> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = req.headers.get("origin");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export type LoginResult = { ok: true } | { ok: false; status: 401 | 429; error: string };

export async function login(usernameRaw: string, password: string): Promise<LoginResult> {
  const username = usernameRaw.trim().toLowerCase();
  const ip = await clientIp();
  const [{ u, i }] = await query<{ u: number; i: number }>(
    `select (select count(*)::int from login_attempts where key = $1 and at > now() - interval '${WINDOW_MIN} minutes') as u,
            (select count(*)::int from login_attempts where key = $2 and at > now() - interval '${WINDOW_MIN} minutes') as i`,
    [`u:${username}`, `ip:${ip}`],
  );
  if (u >= MAX_FAILS_PER_USER || i >= MAX_FAILS_PER_IP) {
    await audit("login_blocked", username, "too many attempts", ip);
    return { ok: false, status: 429, error: `Too many attempts. Try again in ${WINDOW_MIN} minutes.` };
  }

  let rows = await query<{ username: string; password_hash: string }>("select username, password_hash from users where username = $1", [username]);
  // Always do the hash work, so timing does not reveal whether the username exists.
  let valid = !!rows[0] && (await verifyPassword(password, rows[0]?.password_hash ?? (await DUMMY_HASH)));
  if (!rows[0]) await verifyPassword(password, await DUMMY_HASH);

  // The owner login can also be set in the hosting settings (ADMIN_USERNAME / ADMIN_PASSWORD).
  // It goes through the same attempt limits and the same sessions as any other login.
  const envUser = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD ?? "";
  if (!valid && envUser && envPass.length >= 12 && username === envUser) {
    const digest = (v: string) => createHash("sha256").update(v).digest();
    if (timingSafeEqual(digest(password), digest(envPass))) {
      // "env" is not a usable hash, so this row can never be signed into with a database password.
      await query("insert into users (username, password_hash, role) values ($1, 'env', 'admin') on conflict (username) do nothing", [envUser]);
      rows = [{ username: envUser, password_hash: "env" }];
      valid = true;
    }
  }
  if (!rows[0] || !valid) {
    await query("insert into login_attempts (key) values ($1), ($2)", [`u:${username}`, `ip:${ip}`]);
    await audit("login_failed", username.slice(0, 60), null, ip);
    return { ok: false, status: 401, error: "Wrong username or password." };
  }

  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  await query(
    `insert into sessions (token_hash, username, expires_at, ip, user_agent) values ($1, $2, now() + interval '${SESSION_DAYS} days', $3, $4)`,
    [sha(token), rows[0].username, ip, (h.get("user-agent") ?? "").slice(0, 300)],
  );
  await query("delete from login_attempts where key = $1 or at < now() - interval '1 day'", [`u:${username}`]);
  await query("delete from sessions where expires_at < now()");
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  await audit("login", rows[0].username, null, ip);
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query("delete from sessions where token_hash = $1", [sha(token)]);
  jar.delete(SESSION_COOKIE);
}
