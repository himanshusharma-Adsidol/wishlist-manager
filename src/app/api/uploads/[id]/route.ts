import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { clientIp, guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { deleteUpload } from "@/lib/server/store";

/** Undo an upload: removes it, every request it added and any review lines it raised. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  if (!/^up_[a-z0-9]{6,40}$/.test(id) || !(await deleteUpload(id))) return bad("That upload no longer exists.", 404);
  await audit("upload_undo", g.user.username, id, await clientIp());
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
