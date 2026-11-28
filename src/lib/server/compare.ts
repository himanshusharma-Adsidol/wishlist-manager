import "server-only";
import { countryName } from "../geo";
import { normName } from "../keys";
import { cleanMmp, offerState } from "../offer-status";
import { modelKind, parsePayout, type Payout } from "../payout";
import type { AdvOffer } from "../types";
import { activeOffers } from "./match";
import { readAdvertisers } from "./store";
import type { SP } from "./adv-page";

type Row = AdvOffer & { advertiser: string; listId: string; listDate: string };
export interface Entry {
  key: string;
  advertiser: string;
  name: string;
  geos: string[];
  payout: string | null;
  po: Payout;
  usd: number | null;
  model: string | null;
  kpi: string | null;
  previewUrl: string | null;
  mmp: string | null;
  best: boolean;
  /** The agency's whole brief for this offer, field by field, nothing cut. */
  brief: [string, string][];
}
export interface Group {
  id: string;
  app: string;
  iconUrl: string | null;
  category: string | null;
  kind: "Install" | "Event";
  entries: Entry[];
  /** Entries that cannot be ranked (tiered, per-geo or non-dollar payouts). */
  other: Entry[];
  best: number;
  low: number;
  /** How much more the best agency pays than the lowest, as a share of the lowest. */
  gapPct: number;
  advertisers: number;
}

const PLATFORM = { both: "iOS + Android", ios: "iOS", android: "Android" } as const;
/** Every field of an offer, in reading order: the usual columns first, then every other column of the sheet. */
function briefOf(o: Row): [string, string][] {
  const core: [string, string | null | undefined][] = [
    ["Offer as written", o.name],
    ["Offer ID", o.offerId],
    ["Payout", o.payout],
    ["Model", o.model],
    ["KPI", o.kpi],
    ["Geos", o.geos.length ? o.geos.map((g) => countryName(g)).join(", ") : "Not stated"],
    ["Platform", o.platform ? PLATFORM[o.platform] : null],
    ["MMP", cleanMmp(o.mmp)],
    ["Attribution", o.attribution?.length ? o.attribution.join(", ") : null],
    ["Daily cap", o.cap],
    ["Category", o.category],
    ["Status", o.removed ? `${o.status ? o.status + " " : ""}(no longer in the agency's sheet)` : o.status ? `${o.status}${o.hidden ? " (hidden in the agency's sheet)" : ""}` : o.hidden ? "Hidden in the agency's sheet" : null],
    ["Store listing", o.storeName && o.storeName !== o.appName ? o.storeName : null],
    ["Developer", o.developer],
    ["Preview link", o.previewUrl],
  ];
  const seen = new Set(core.map(([k]) => k.toLowerCase()));
  const extra = Object.entries(o.extra ?? {}).filter(([k, v]) => v && !seen.has(k.toLowerCase()));
  return [...core.filter((c): c is [string, string] => !!c[1] && String(c[1]).trim() !== ""), ...extra];
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const list = (v: string | string[] | undefined) => one(v).split(",").map((s) => s.trim()).filter(Boolean);
const geosOf = (o: { geos: string[] }) => (o.geos.length ? o.geos : ["WW"]);
const overlap = (a: string[], b: string[]) => a.includes("WW") || b.includes("WW") || a.some((g) => b.includes(g));

/** Offers that are the same app: joined through any store id they share, else by app name. */
function cluster(rows: Row[]) {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while ((parent.get(r) ?? r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  const keysOf = (o: Row) => {
    const k: string[] = [];
    if (!o.linkMismatch) {
      if (o.iosAppId) k.push(`ios:${o.iosAppId}`);
      if (o.androidPackage) k.push(`and:${o.androidPackage.toLowerCase()}`);
    }
    const n = normName(o.appName);
    if (n) k.push(`n:${n}`);
    return k;
  };
  rows.forEach((o) => {
    const k = keysOf(o);
    k.forEach((x) => !parent.has(x) && parent.set(x, x));
    k.slice(1).forEach((x) => union(k[0], x));
  });
  const out = new Map<string, Row[]>();
  for (const o of rows) {
    const k = keysOf(o);
    if (!k.length) continue;
    const root = find(k[0]);
    (out.get(root) ?? out.set(root, []).get(root)!).push(o);
  }
  return out;
}

/** Every filter the page offers except the one named, so each filter's counts follow the others. */
type Filters = { advertiser: string[]; geo: string[]; status: string; same: boolean; q: string };

export function build(rows: Row[], f: Filters, skip?: keyof Filters): Group[] {
  const status = f.status || "live";
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  let pool = rows.filter((o) => skip === "status" || status === "all" || offerState(o) === status);
  if (skip !== "geo" && f.geo.length) pool = pool.filter((o) => geosOf(o).some((g) => g === "WW" || f.geo.includes(g)));
  const groups: Group[] = [];
  for (const [id, members] of cluster(pool)) {
    const kinds = new Map<"Install" | "Event", Row[]>();
    for (const o of members) {
      const k = modelKind(o.model, o.name);
      (kinds.get(k) ?? kinds.set(k, []).get(k)!).push(o);
    }
    for (const [kind, rs] of kinds) {
      let rr = rs;
      // Same-geo mode keeps only offers whose markets overlap another agency's offer for this app.
      if (f.same && skip !== "same") rr = rr.filter((o) => rr.some((p) => p.advertiser !== o.advertiser && overlap(geosOf(o), geosOf(p))));
      if (new Set(rr.map((o) => o.advertiser)).size < 2) continue;
      const mk = (o: Row, po: Payout): Entry => ({
        key: `${o.listId}/${o.id}`,
        advertiser: o.advertiser,
        name: o.name,
        geos: geosOf(o),
        payout: o.payout,
        po,
        usd: po.kind === "usd" ? po.usd : null,
        model: o.model,
        kpi: o.kpi,
        previewUrl: o.previewUrl,
        mmp: cleanMmp(o.mmp),
        best: false,
        brief: briefOf(o),
      });
      const all = rr.map((o) => mk(o, parsePayout(o.payout)));
      const entries = all.filter((e) => e.usd !== null).sort((a, b) => b.usd! - a.usd! || a.advertiser.localeCompare(b.advertiser));
      // Two comparable payouts from two different agencies are needed for a comparison.
      if (new Set(entries.map((e) => e.advertiser)).size < 2) continue;
      const best = entries[0].usd!;
      const low = entries[entries.length - 1].usd!;
      entries.forEach((e) => (e.best = e.usd === best));
      const first = rr.find((o) => o.storeName || o.iconUrl) ?? rr[0];
      const app = rr.reduce((a, o) => (o.storeName && !o.linkMismatch ? o.storeName : a), "") || first.appName;
      const g: Group = {
        id: `${id}|${kind}`,
        app,
        iconUrl: rr.find((o) => o.iconUrl)?.iconUrl ?? null,
        category: rr.find((o) => o.category)?.category ?? null,
        kind,
        entries,
        other: all.filter((e) => e.usd === null && e.po.kind !== "none"),
        best,
        low,
        gapPct: low > 0 ? ((best - low) / low) * 100 : 0,
        advertisers: new Set(entries.map((e) => e.advertiser)).size,
      };
      if (skip !== "q" && terms.length && !terms.every((t) => `${g.app} ${entries.map((e) => `${e.name} ${e.advertiser}`).join(" ")}`.toLowerCase().includes(t))) continue;
      if (skip !== "advertiser" && f.advertiser.length && !g.entries.some((e) => f.advertiser.includes(e.advertiser))) continue;
      groups.push(g);
    }
  }
  return groups;
}

const facet = (groups: Group[], values: (g: Group) => string[], all: string[], label: (v: string) => string = (v) => v) => {
  const counts = new Map<string, number>();
  groups.forEach((g) => new Set(values(g)).forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1)));
  return [...new Set(all)].map((value) => ({ value, label: label(value), count: counts.get(value) ?? 0 })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};

/** The "which agency pays more for the same app" view, filtered by the address. */
export async function loadCompare(searchParams: SP) {
  const sp = await searchParams;
  const lists = await readAdvertisers();
  const rows = activeOffers(lists) as Row[];
  const f: Filters = { advertiser: list(sp.advertiser), geo: list(sp.geo), status: one(sp.status), same: !!one(sp.same), q: one(sp.q).trim() };
  const groups = build(rows, f).sort((a, b) => b.gapPct - a.gapPct || b.best - a.best || a.app.localeCompare(b.app));

  const allAdv = rows.map((o) => o.advertiser);
  const allGeo = rows.flatMap(geosOf);
  // Counted in apps compared, under every other filter, for each status.
  const stateCount = (st: string) => build(rows, { ...f, status: st }).length;
  const facets = {
    advertisers: facet(build(rows, f, "advertiser"), (g) => g.entries.map((e) => e.advertiser), allAdv),
    geos: facet(build(rows, f, "geo"), (g) => [...new Set(g.entries.flatMap((e) => e.geos))], allGeo, countryName),
    status: {
      live: stateCount("live"),
      paused: stateCount("paused"),
      upcoming: stateCount("upcoming"),
      hidden: stateCount("hidden"),
      any: rows.some((o) => offerState(o) !== "live"),
      fallback: "live" as const,
    },
  };
  return {
    groups,
    facets,
    f,
    totalOffers: rows.length,
    advertisers: new Set(groups.flatMap((g) => g.entries.map((e) => e.advertiser))).size,
  };
}
