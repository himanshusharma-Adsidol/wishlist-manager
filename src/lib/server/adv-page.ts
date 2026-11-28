import "server-only";
import { countryName } from "../geo";
import { ATTRIBUTION, cleanMmp, detectAttribution, MMPS, mmpFromText, offerState, type Attribution } from "../offer-status";
import type { Match } from "../types";
import { activeOffers, getMatches } from "./match";
import { readAdvertisers } from "./store";

export type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const list = (v: string | string[] | undefined) => one(v).split(",").map((s) => s.trim()).filter(Boolean);

/**
 * Options for one filter, with counts taken from `rows` (the results under every
 * other active filter). Values that exist anywhere in the data stay listed even at 0,
 * so a selected option never disappears.
 */
const facet = <T,>(all: T[], rows: T[], values: (r: T) => string[], label: (v: string) => string = (v) => v, always: string[] = []) => {
  const counts = new Map<string, number>();
  rows.forEach((r) => new Set(values(r)).forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1)));
  const every = new Set<string>([...always, ...all.flatMap(values)]);
  return [...every]
    .map((value) => ({ value, label: label(value), count: counts.get(value) ?? 0 }))
    .sort((x, y) => (always.includes(x.value) && always.includes(y.value) ? always.indexOf(x.value) - always.indexOf(y.value) : always.includes(x.value) ? -1 : always.includes(y.value) ? 1 : y.count - x.count || x.label.localeCompare(y.label)));
};

/** Everything the advertiser and matching pages need, filtered by the address. */
export async function loadAdvertiserView(searchParams: SP) {
  const sp = await searchParams;
  const [lists, matches] = await Promise.all([readAdvertisers(), getMatches()]);
  // Lists saved before attribution was read carry no field: fall back to what was kept of the row.
  const attrOf = (o: { attribution?: Attribution[]; kpi: string | null; name: string; model: string | null }) => o.attribution ?? detectAttribution(`${o.name} ${o.model ?? ""} ${o.kpi ?? ""}`);
  const mmpOfOffer = (o: { mmp?: string | null; kpi: string | null; cap: string | null; model: string | null; previewUrl: string | null }) =>
    cleanMmp(o.mmp) || mmpFromText(`${o.kpi ?? ""} ${o.cap ?? ""} ${o.model ?? ""} ${o.previewUrl ?? ""}`);
  const live = activeOffers(lists).map((o) => ({ ...o, attribution: attrOf(o), mmp: mmpOfOffer(o) }));
  const f = { advertiser: list(sp.advertiser), geo: list(sp.geo), publisher: list(sp.publisher), q: one(sp.q).trim().toLowerCase(), matched: !!one(sp.matched), same: !!one(sp.same), view: one(sp.view), status: one(sp.status), mmp: list(sp.mmp), attr: list(sp.attr).filter((a): a is Attribution => (ATTRIBUTION as readonly string[]).includes(a)) };
  const terms = f.q.split(/\s+/).filter(Boolean);
  const hay = (s: string) => terms.every((t) => s.toLowerCase().includes(t));

  const matchByAdv = new Map<string, Match>();
  for (const m of matches) matchByAdv.set(`${m.adv.listId}/${m.adv.id}`, m);

  type Offer = (typeof live)[number] & { match: Match | null };
  type Key = "advertiser" | "geo" | "matched" | "status" | "attr" | "mmp" | "q" | "same" | "publisher";
  const allOffers: Offer[] = live.map((o) => ({ ...o, match: matchByAdv.get(`${o.listId}/${o.id}`) ?? null }));
  const offerTests: Partial<Record<Key, (o: Offer) => boolean>> = {
    advertiser: (o) => !f.advertiser.length || f.advertiser.includes(o.advertiser),
    geo: (o) => !f.geo.length || o.geos.some((g) => f.geo.includes(g) || g === "WW"),
    matched: (o) => !f.matched || !!o.match,
    status: (o) => (f.status || "live") === "all" || offerState(o) === (f.status || "live"),
    attr: (o) => !f.attr.length || o.attribution.some((a) => f.attr.includes(a)),
    mmp: (o) => !f.mmp.length || f.mmp.includes(o.mmp ?? "Not stated"),
    q: (o) => !terms.length || hay(`${o.name} ${o.appName} ${o.advertiser} ${o.offerId ?? ""} ${o.geos.join(" ")} ${o.androidPackage ?? ""} ${o.category ?? ""}`),
  };
  const offersExcept = (skip?: Key) => allOffers.filter((o) => Object.entries(offerTests).every(([k, t]) => k === skip || t!(o)));
  const offers = offersExcept();

  const matchTests: Partial<Record<Key, (m: Match) => boolean>> = {
    advertiser: (m) => !f.advertiser.length || f.advertiser.includes(m.adv.advertiser),
    geo: (m) => !f.geo.length || m.geoOverlap.some((g) => f.geo.includes(g)) || m.adv.geos.some((g) => f.geo.includes(g)),
    same: (m) => !f.same || m.geo === "same",
    // Match Offers shows live offers unless asked otherwise: a paused offer cannot be pitched.
    status: (m) => (f.status || "live") === "all" || offerState(m.adv) === (f.status || "live"),
    attr: (m) => !f.attr.length || attrOf(m.adv).some((a) => f.attr.includes(a)),
    mmp: (m) => !f.mmp.length || f.mmp.includes(mmpOfOffer(m.adv) ?? "Not stated"),
    publisher: (m) => !f.publisher.length || m.publishers.some((p) => f.publisher.includes(p.name)),
    q: (m) => !terms.length || hay(`${m.adv.name} ${m.adv.appName} ${m.offer.appName} ${m.adv.advertiser} ${m.publishers.map((p) => p.name).join(" ")} ${m.adv.geos.join(" ")}`),
  };
  const matchesExcept = (skip?: Key) => matches.filter((m) => Object.entries(matchTests).every(([k, t]) => k === skip || t!(m)));
  const shownMatches = matchesExcept().map((m) => (f.publisher.length ? { ...m, publishers: m.publishers.filter((p) => f.publisher.includes(p.name)) } : m));

  const mmpOfMatch = (m: Match) => mmpOfOffer(m.adv) ?? "Not stated";
  const offerFacets = {
    advertisers: facet(allOffers, offersExcept("advertiser"), (o) => [o.advertiser]),
    geos: facet(allOffers, offersExcept("geo"), (o) => o.geos, (g) => countryName(g)),
    publishers: [] as { value: string; label: string; count: number }[],
    mmp: facet(allOffers, offersExcept("mmp"), (o) => [o.mmp ?? "Not stated"], (v) => v, [...MMPS]),
    attribution: facet(allOffers, offersExcept("attr"), (o) => o.attribution, (v) => v, [...ATTRIBUTION]),
    status: (() => {
      const rows = offersExcept("status");
      const n = (st: string) => rows.filter((o) => offerState(o) === st).length;
      return { live: n("live"), paused: n("paused"), upcoming: n("upcoming"), hidden: n("hidden"), any: allOffers.some((o) => offerState(o) !== "live"), fallback: "live" as const };
    })(),
  };
  const matchFacets = {
    advertisers: facet(matches, matchesExcept("advertiser"), (m) => [m.adv.advertiser]),
    geos: facet(matches, matchesExcept("geo"), (m) => [...new Set([...m.geoOverlap, ...m.adv.geos])], (g) => countryName(g)),
    publishers: facet(matches, matchesExcept("publisher"), (m) => m.publishers.map((p) => p.name)),
    mmp: facet(matches, matchesExcept("mmp"), (m) => [mmpOfMatch(m)], (v) => v, [...MMPS]),
    attribution: facet(matches, matchesExcept("attr"), (m) => attrOf(m.adv), (v) => v, [...ATTRIBUTION]),
    status: (() => {
      const rows = matchesExcept("status");
      const n = (st: string) => rows.filter((m) => offerState(m.adv) === st).length;
      return { live: n("live"), paused: n("paused"), upcoming: n("upcoming"), hidden: n("hidden"), any: matches.some((m) => offerState(m.adv) !== "live"), fallback: "live" as const };
    })(),
  };

  return {
    lists,
    live,
    offers,
    matches,
    shownMatches,
    f,
    /** Filter options and counts for the Advertiser Offers page (counted in offers). */
    offerFacets,
    /** Filter options and counts for the Match Offers page (counted in matched offers). */
    matchFacets,
  };
}
