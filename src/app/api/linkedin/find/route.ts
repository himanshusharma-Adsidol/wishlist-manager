import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getOffers } from "@/lib/data";
import { guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";
import { findLinkedin } from "@/lib/server/linkedin";
import { findAndSave } from "@/lib/server/linkedin-run";

export const maxDuration = 60;

/**
 * Looks up LinkedIn pages for a few offers at a time and saves what it finds as suggestions.
 * `dryRun` only reports what it would find (used to measure accuracy) and saves nothing.
 */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { ids?: unknown; dryRun?: unknown; retry?: unknown } | null;
  const ids = Array.isArray(b?.ids) ? b.ids.filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  if (!ids.length) return bad("No offers were given.");
  const byId = new Map((await getOffers()).map((o) => [o.id, o]));
  const picked = ids.map((id) => byId.get(id)).filter((o) => !!o);
  if (b?.dryRun === true) {
    const results = await Promise.all(picked.map(async (o) => ({ id: o.id, ...(await findLinkedin(o)) })));
    return NextResponse.json({ results });
  }
  const results = await findAndSave(picked, 45_000);
  revalidatePath("/", "layout");
  return NextResponse.json({ results, found: results.filter((r) => r.url).length });
}
