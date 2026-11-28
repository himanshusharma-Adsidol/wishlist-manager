import { guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";
import { getPrts, savePrt, updatePrt, deletePrt } from "@/lib/server/store";
import type { PrtStatus } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  const g = await guard({} as Request);
  if ("deny" in g) return g.deny;
  return NextResponse.json(await getPrts());
}

export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { prt?: unknown; linkedin?: unknown; status?: unknown; notes?: unknown } | null;
  const prt = typeof b?.prt === "string" ? b.prt.trim() : "";
  if (!prt) return bad("PRT is required.");
  const status = typeof b?.status === "string" ? b.status : "Approaching";
  const linkedin = typeof b?.linkedin === "string" ? b.linkedin.trim() || null : null;
  const notes = typeof b?.notes === "string" ? b.notes.trim() || null : null;
  const id = await savePrt(prt, linkedin, status as PrtStatus, notes);
  return NextResponse.json({ id }, { status: 201 });
}
