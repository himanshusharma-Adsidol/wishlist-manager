import { NextResponse } from "next/server";
import { logout, sameOrigin } from "@/lib/server/auth";

export async function POST(req: Request) {
  if (!(await sameOrigin(req))) return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  await logout();
  return NextResponse.json({ ok: true });
}
