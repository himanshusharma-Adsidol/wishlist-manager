import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * First line of defence: a request without a session cookie never reaches a
 * page or an API route. This is only a fast pre-check. The real check (is
 * this token a live session in the database?) happens again on the server
 * for every page and every API call, so bypassing this file gains nothing.
 */
const OPEN = new Set(["/login", "/api/auth/login"]);

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (OPEN.has(pathname)) return NextResponse.next();
  if (req.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except build assets and the logo files used on the login page.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|robots.txt).*)"],
};
