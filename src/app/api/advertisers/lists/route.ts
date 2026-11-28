import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { normaliseGeo } from "@/lib/geo";
import { clientIp, guard } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { bad, str } from "@/lib/server/http";
import { getMatches } from "@/lib/server/match";
import { newId, readAdvertisers, saveAdvList } from "@/lib/server/store";
import { TEAM } from "@/lib/team";
import { ATTRIBUTION } from "@/lib/offer-status";
import type { AdvOffer, Platform } from "@/lib/types";
import type { RawSheet } from "@/lib/server/adv-reread";

export const maxDuration = 60;
const SOURCES = ["excel", "paste", "gsheet"] as const;
const opt = (v: unknown, max: number) => str(v, max) || null;

/** Rebuilds a campaign from validated parts only. */
function clean(o: Partial<AdvOffer>, i: number): AdvOffer | null {
  const name = str(o.name, 2000);
  const appName = str(o.appName, 160) || name.slice(0, 160);
  if (!appName) return null;
  const pkg = str(o.androidPackage, 200);
  const ios = str(o.iosAppId, 20);
  const preview = str(o.previewUrl, 1000);
  return {
    id: `o${i}`,
    offerId: opt(o.offerId, 60),
    name: name || appName,
    appName,
    geos: [...new Set((Array.isArray(o.geos) ? o.geos : []).map((g) => normaliseGeo(String(g))).filter((g): g is string => !!g))].slice(0, 120),
    platform: (["both", "ios", "android"] as Platform[]).includes(o.platform as Platform) ? (o.platform as Platform) : null,
    androidPackage: /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(pkg) ? pkg : null,
    iosAppId: /^\d{6,12}$/.test(ios) ? ios : null,
    previewUrl: /^https?:\/\/[^\s]+$/i.test(preview) ? preview : null,
    payout: opt(o.payout, 20000),
    model: opt(o.model, 20000),
    cap: opt(o.cap, 20000),
    kpi: opt(o.kpi, 20000),
    status: opt(o.status, 30),
    category: opt(o.category, 60),
    mmp: opt(o.mmp, 30),
    storeName: opt(o.storeName, 200),
    iconUrl: /^https:\/\/([a-z0-9-]+\.)*(mzstatic\.com|googleusercontent\.com)\//i.test(str(o.iconUrl, 600)) ? str(o.iconUrl, 600) : null,
    developer: opt(o.developer, 200),
    linkMismatch: o.linkMismatch === true,
    ...(o.hidden === true ? { hidden: true } : {}),
    ...(o.removed === true ? { removed: true } : {}),
    nameLocked: o.nameLocked === true,
    extra:
      o.extra && typeof o.extra === "object"
        ? Object.fromEntries(
            Object.entries(o.extra as Record<string, unknown>)
              .slice(0, 60)
              .map(([k, v]) => [str(k, 80), str(v, 20000)])
              .filter(([k, v]) => k && v),
          )
        : {},
    attribution: Array.isArray(o.attribution) ? ATTRIBUTION.filter((k) => (o.attribution as unknown[]).includes(k)) : [],
  };
}

/** The uploaded sheet, checked and size-limited, kept so the list can be re-read later. */
function cleanRaw(v: unknown): RawSheet | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Partial<RawSheet>;
  if (!Array.isArray(r.rows) || r.rows.length > 7000) return null;
  const rows = r.rows.map((row) => (Array.isArray(row) ? row.slice(0, 80).map((c) => [str(Array.isArray(c) ? c[0] : "", 20000), str(Array.isArray(c) ? c[1] : "", 2000)] as [string, string]) : []));
  return {
    rows,
    sheet: str(r.sheet, 120) || "Sheet",
    includePaused: r.includePaused === true,
    removed: Array.isArray(r.removed) ? r.removed.map((x) => str(x, 400)).slice(0, 7000) : [],
    renamed: r.renamed && typeof r.renamed === "object" ? Object.fromEntries(Object.entries(r.renamed).slice(0, 7000).map(([k, x]) => [str(k, 400), str(x, 160)])) : {},
    hidden: Array.isArray(r.hidden) ? r.hidden.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 100000).slice(0, 7000) : [],
  };
}

export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as
    | { advertiser?: unknown; postedBy?: unknown; source?: unknown; fileName?: unknown; replace?: unknown; offers?: unknown; raw?: unknown }
    | null;
  let advertiser = str(b?.advertiser, 80);
  if (!advertiser) return bad("Choose the advertiser this offer list came from.");
  if (!Array.isArray(b?.offers) || !b.offers.length) return bad("There are no offers to save.");
  if (b.offers.length > 6000) return bad("That list has more than 6,000 offers. Split it and upload it in parts.");
  const offers = b.offers.map((o, i) => (o && typeof o === "object" ? clean(o as Partial<AdvOffer>, i) : null)).filter((o): o is AdvOffer => !!o);
  if (!offers.length) return bad("There are no offers to save.");
  // Same advertiser, whatever the capitalisation: keep the name it already has.
  const existing = (await readAdvertisers()).find((l) => l.advertiser.toLowerCase() === advertiser.toLowerCase());
  if (existing) advertiser = existing.advertiser;
  const postedBy = (TEAM as readonly string[]).includes(str(b.postedBy, 40)) ? str(b.postedBy, 40) : g.user.username;
  const id = newId("al");
  await saveAdvList(
    { id, advertiser, postedBy, source: SOURCES.find((s) => s === b.source) ?? "excel", fileName: opt(b.fileName, 160), offers },
    b.replace !== false,
    cleanRaw(b.raw),
  );
  await audit("offer_list", g.user.username, `${advertiser}: ${offers.length} offers`, await clientIp());
  revalidatePath("/", "layout");
  const matched = (await getMatches()).filter((m) => m.adv.listId === id);
  return NextResponse.json({ id, advertiser, saved: offers.length, matches: matched.length, publishers: new Set(matched.flatMap((m) => m.publishers.map((p) => p.name))).size });
}
