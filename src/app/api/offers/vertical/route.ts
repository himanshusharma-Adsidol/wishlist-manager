import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getOffers } from "@/lib/data";
import { guard } from "@/lib/server/auth";
import { bad, str } from "@/lib/server/http";
import { setVertical } from "@/lib/server/store";
import { VERTICALS } from "@/lib/verticals";

/** Sets an offer's vertical by hand; it then wins over the automatic one. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { id?: unknown; vertical?: unknown } | null;
  const id = str(b?.id, 200);
  const vertical = str(b?.vertical, 40);
  if (!(VERTICALS as readonly string[]).includes(vertical)) return bad("Unknown vertical.");
  if (!(await getOffers()).some((o) => o.id === id)) return bad("Unknown offer.", 404);
  await setVertical(id, vertical);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
