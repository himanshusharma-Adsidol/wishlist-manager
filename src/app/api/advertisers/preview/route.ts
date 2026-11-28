import { NextResponse } from "next/server";
import { guard } from "@/lib/server/auth";
import { bad, str } from "@/lib/server/http";
import { previewMatches } from "@/lib/server/match";
import type { AdvOffer } from "@/lib/types";

/** Read-only: tells the upload preview which offers already match a publisher wishlist. Nothing is saved. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { offers?: unknown } | null;
  if (!Array.isArray(b?.offers) || b.offers.length > 6000) return bad("Send between 1 and 6,000 offers.");
  const offers = b.offers
    .filter((o): o is Partial<AdvOffer> => !!o && typeof o === "object")
    .map((o) => ({
      id: str(o.id, 20),
      appName: str(o.appName, 160),
      androidPackage: str(o.androidPackage, 200) || null,
      iosAppId: str(o.iosAppId, 20) || null,
      geos: Array.isArray(o.geos) ? o.geos.map((x) => str(x, 4)).slice(0, 120) : [],
    })) as AdvOffer[];
  return NextResponse.json({ matches: await previewMatches(offers) });
}
