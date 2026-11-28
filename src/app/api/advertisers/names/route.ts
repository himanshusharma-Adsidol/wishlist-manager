import { NextResponse } from "next/server";
import { guard } from "@/lib/server/auth";
import { refreshOffers } from "@/lib/server/adv-names";
import { bad, str } from "@/lib/server/http";
import { normaliseGeo } from "@/lib/geo";
import type { AdvOffer } from "@/lib/types";

export const maxDuration = 60;

/** Upload preview: real app names and icons from the store listings, a few offers at a time. Nothing is saved. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { offers?: unknown } | null;
  if (!Array.isArray(b?.offers) || !b.offers.length || b.offers.length > 30) return bad("Send between 1 and 30 offers.");
  const offers = b.offers
    .filter((o): o is Partial<AdvOffer> => !!o && typeof o === "object")
    .map((o) => {
      const pkg = str(o.androidPackage, 200);
      const ios = str(o.iosAppId, 20);
      return {
        id: str(o.id, 20),
        name: str(o.name, 2000),
        appName: str(o.appName, 160),
        androidPackage: /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(pkg) ? pkg : null,
        iosAppId: /^\d{6,12}$/.test(ios) ? ios : null,
        geos: (Array.isArray(o.geos) ? o.geos : []).map((x) => normaliseGeo(String(x))).filter((x): x is string => !!x).slice(0, 20),
      } as AdvOffer;
    });
  const done = await refreshOffers(offers);
  return NextResponse.json({
    names: Object.fromEntries(done.map((o) => [o.id, { appName: o.appName, storeName: o.storeName ?? null, iconUrl: o.iconUrl ?? null, developer: o.developer ?? null, category: o.category ?? null, linkMismatch: !!o.linkMismatch }])),
  });
}
