import { NextResponse } from "next/server";
import { login, sameOrigin } from "@/lib/server/auth";

export async function POST(req: Request) {
  if (!(await sameOrigin(req))) return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  const username = typeof b?.username === "string" ? b.username : "";
  const password = typeof b?.password === "string" ? b.password : "";
  if (!username || !password || username.length > 80 || password.length > 200) {
    return NextResponse.json({ error: "Wrong username or password." }, { status: 401 });
  }
  const r = await login(username, password);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });
}
