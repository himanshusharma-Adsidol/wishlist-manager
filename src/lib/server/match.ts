import "server-only";
import { cache } from "react";
import { getOffers, getPublisherDates } from "../data";
import { normName, shortName } from "../keys";
import type { AdvList, AdvOffer, Match, Offer } from "../types";
import { readAdvertisers } from "./store";

/**
 * Ties advertiser campaigns to publisher wishlists. Store ids (Play package,
 * App Store id) are trusted first; otherwise the app names must be the same
 * once punctuation and taglines are set aside. Computed fresh on every
 * request, so a new wishlist upload is matched against offer lists that are
 * already in, and the other way round.
 */
class WishIndex {
  pkg = new Map<string, Offer>();
  ios = new Map<string, Offer>();
  name = new Map<string, Offer>();
  short = new Map<string, Offer | null>();
  constructor(offers: Offer[]) {
    for (const o of offers) {
      if (o.androidPackage) this.pkg.set(o.androidPackage.toLowerCase(), o);
      if (o.iosAppId) this.ios.set(o.iosAppId, o);
      const n = normName(o.appName);
      if (n && !this.name.has(n)) this.name.set(n, o);
      const s = shortName(o.appName);
      if (s.length >= 4) this.short.set(s, this.short.has(s) && this.short.get(s) !== o ? null : o);
    }
  }
  find(a: AdvOffer): { offer: Offer; basis: Match["basis"] } | null {
    // A store link the sheet got wrong (it points at another app) is not used.
    const ids = !a.linkMismatch;
    const byPkg = ids && a.androidPackage ? this.pkg.get(a.androidPackage.toLowerCase()) : undefined;
    if (byPkg) return { offer: byPkg, basis: "store" };
    const byIos = ids && a.iosAppId ? this.ios.get(a.iosAppId) : undefined;
    if (byIos) return { offer: byIos, basis: "store" };
    const n = normName(a.appName);
    if (n.length < 3) return null;
    const hit = this.name.get(n) ?? this.short.get(n) ?? this.short.get(shortName(a.appName)) ?? null;
    if (!hit) return null;
    // Both sides carry store ids and they differ: a different app with the same name.
    if (ids && a.androidPackage && hit.androidPackage && a.androidPackage.toLowerCase() !== hit.androidPackage.toLowerCase()) return null;
    if (ids && a.iosAppId && hit.iosAppId && a.iosAppId !== hit.iosAppId) return null;
    return { offer: hit, basis: "name" };
  }
}

function geoMatch(adv: string[], wish: string[]): { geo: Match["geo"]; overlap: string[] } {
  if (!adv.length) return { geo: "unknown", overlap: [] };
  if (adv.includes("WW")) return { geo: "same", overlap: wish.length ? wish : ["WW"] };
  if (wish.includes("WW")) return { geo: "same", overlap: adv };
  const overlap = adv.filter((g) => wish.includes(g));
  return { geo: overlap.length ? "same" : "other", overlap };
}

export const activeOffers = (lists: AdvList[]) =>
  lists.filter((l) => l.active).flatMap((l) => l.offers.map((o) => ({ ...o, advertiser: l.advertiser, listId: l.id, listDate: l.createdAt })));

export const getMatches = cache(async (): Promise<Match[]> => {
  const [lists, offers, dates] = await Promise.all([readAdvertisers(), getOffers(), getPublisherDates()]);
  const index = new WishIndex(offers);
  const out: Match[] = [];
  for (const adv of activeOffers(lists)) {
    const hit = index.find(adv);
    if (!hit) continue;
    const g = geoMatch(adv.geos, hit.offer.geos);
    const per = dates.get(hit.offer.id) ?? new Map();
    const publishers = hit.offer.publishers
      .map((name) => ({ name, date: per.get(name)?.date ?? hit.offer.lastRequested, exact: per.get(name)?.exact ?? false }))
      .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : x.name.localeCompare(y.name)));
    out.push({ adv, offer: hit.offer, basis: hit.basis, geo: g.geo, geoOverlap: g.overlap, publishers, last: publishers[0]?.date ?? hit.offer.lastRequested });
  }
  return out;
});

/** For the upload preview: which campaigns of a not-yet-saved list match a wishlist, and how many publishers asked. */
export async function previewMatches(advOffers: AdvOffer[]): Promise<Record<string, { publishers: number; app: string; geo: Match["geo"] }>> {
  const index = new WishIndex(await getOffers());
  const out: Record<string, { publishers: number; app: string; geo: Match["geo"] }> = {};
  for (const a of advOffers) {
    const hit = index.find(a);
    if (hit) out[a.id] = { publishers: hit.offer.publisherCount, app: hit.offer.appName, geo: geoMatch(a.geos, hit.offer.geos).geo };
  }
  return out;
}
