import { guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";
import { deletePrt, updatePrt } from "@/lib/server/store";
import { PrtStatus } from "@/lib/types";
import { NextResponse } from "next/server";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  const b = (await req.json().catch(() => null)) as { linkedin?: unknown; status?: unknown; notes?: unknown } | null;
  const patch: { linkedin?: string | null; status?: PrtStatus; notes?: string | null } = {};
  if (typeof b?.linkedin === "string") patch.linkedin = b.linkedin.trim() || null;
  if (typeof b?.status === "string") patch.status = b.status as PrtStatus;
  if (typeof b?.notes === "string") patch.notes = b.notes.trim() || null;
  if (!Object.keys(patch).length) return bad("Nothing to update.");
  await updatePrt(id, patch);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  await deletePrt(id);
  return NextResponse.json({ ok: true });
}
