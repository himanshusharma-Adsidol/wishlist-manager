import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getPublishers } from "@/lib/data";
import { clientIp, guard } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { bad, str } from "@/lib/server/http";
import { renamePublisher } from "@/lib/server/store";

/** Renames a publisher across the whole panel; a name that already exists is merged into. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { from?: unknown; to?: unknown } | null;
  const from = str(b?.from, 120);
  const to = str(b?.to, 80).replace(/\s+/g, " ");
  if (!to || to.length < 2) return bad("Give the publisher a name of at least 2 characters.");
  const publishers = await getPublishers();
  const current = publishers.find((p) => p.name === from);
  if (!current) return bad("That publisher no longer exists.", 404);
  if (to === from) return NextResponse.json({ ok: true, merged: false });
  // Keep the existing spelling when merging into a publisher that differs only in capitals.
  const target = publishers.find((p) => p.name.toLowerCase() === to.toLowerCase() && p.name !== from);
  await renamePublisher(from, target?.name ?? to);
  await audit("publisher_rename", g.user.username, `${from} -> ${target?.name ?? to}${target ? " (merged)" : ""}`, await clientIp());
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, merged: !!target, name: target?.name ?? to });
}
