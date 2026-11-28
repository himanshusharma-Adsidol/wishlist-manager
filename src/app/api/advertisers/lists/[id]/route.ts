import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { clientIp, guard } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { bad } from "@/lib/server/http";
import { deleteAdvList, setAdvListActive } from "@/lib/server/store";

const ok = (id: string) => /^al_[a-z0-9]{6,40}$/.test(id);

/** Removes an offer list for good. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  const advertiser = ok(id) ? await deleteAdvList(id) : null;
  if (!advertiser) return bad("That offer list no longer exists.", 404);
  await audit("offer_list_delete", g.user.username, `${advertiser} ${id}`, await clientIp());
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}

/** Turns an offer list on or off for matching. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  const b = (await req.json().catch(() => null)) as { active?: unknown } | null;
  if (!ok(id) || typeof b?.active !== "boolean") return bad("Unknown offer list.", 404);
  await setAdvListActive(id, b.active);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
