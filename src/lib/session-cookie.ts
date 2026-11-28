/** Cookie name shared by the proxy and the server. `__Host-` pins it to this exact host over HTTPS. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-wm_session" : "wm_session";

/** Only same-site paths are allowed as a post-login destination. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || next.startsWith("/login") || next.startsWith("/api")) return "/";
  return next;
}
