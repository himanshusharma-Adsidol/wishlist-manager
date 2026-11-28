import "server-only";
import { cache } from "react";
import { countryName } from "./geo";
import { normName, shortName } from "./keys";
import { readAll } from "./server/store";
import type { Geo, Offer, Platform, Publisher, ReviewItem, StoredRequest, Upload } from "./types";

/**
 * Single data-access module. Everything the UI reads comes through these
 * async functions: the imported history, merged with whatever the team has
 * uploaded through the panel. All of it comes from the database.
 */
const mergePlatform = (a: Platform, b: Platform): Platform => (a === b ? a : "both");

/** Finds offers by package, App Store id, or name (full, then brand part). */
export class OfferIndex {
  private pkg = new Map<string, Offer>();
  private ios = new Map<string, Offer>();
  private name = new Map<string, Offer>();
  private short = new Map<string, Offer | null>();
  constructor(offers: Offer[]) {
    offers.forEach((o) => this.add(o));
  }
  add(o: Offer) {
    if (o.androidPackage) this.pkg.set(o.androidPackage.toLowerCase(), o);
    if (o.iosAppId) this.ios.set(o.iosAppId, o);
    const n = normName(o.appName);
    if (n && !this.name.has(n)) this.name.set(n, o);
    const s = shortName(o.appName);
    // a brand part shared by two different apps is ambiguous: never match on it
    if (s.length >= 4) this.short.set(s, this.short.has(s) && this.short.get(s) !== o ? null : o);
  }
  find(q: { androidPackage?: string | null; iosAppId?: string | null; appName: string }): Offer | null {
    if (q.androidPackage && this.pkg.has(q.androidPackage.toLowerCase())) return this.pkg.get(q.androidPackage.toLowerCase())!;
    if (q.iosAppId && this.ios.has(q.iosAppId)) return this.ios.get(q.iosAppId)!;
    const n = normName(q.appName);
    if (q.androidPackage || q.iosAppId) {
      // A store id the panel has not seen is a new app, whatever it is called, with one exception:
      // an app the panel only knows by name (no store id at all) and the very same name is that app.
      const named = n ? this.name.get(n) : undefined;
      return named && !named.androidPackage && !named.iosAppId ? named : null;
    }
    if (!n) return null;
    return this.name.get(n) ?? this.short.get(n) ?? this.short.get(shortName(q.appName)) ?? null;
  }
}

function applyRequest(o: Offer, r: StoredRequest) {
  if (!o.publishers.includes(r.publisher)) o.publishers.push(r.publisher);
  for (const g of r.geos) {
    if (!o.geos.includes(g)) {
      o.geos.push(g);
      o.countries.push(countryName(g));
    }
  }
  o.publisherCount = o.publishers.length;
  const first = r.firstDate && r.firstDate < r.date ? r.firstDate : r.date;
  if (first < o.firstRequested) o.firstRequested = first;
  if (r.date > o.lastRequested) o.lastRequested = r.date;
  o.platform = mergePlatform(o.platform, r.platform);
  o.androidUrl ??= r.androidUrl;
  o.androidPackage ??= r.androidPackage;
  o.iosUrl ??= r.iosUrl;
  o.iosAppId ??= r.iosAppId;
  o.iconUrl ??= r.iconUrl;
  o.developer ??= r.developer;
  o.storeCategory ??= r.storeCategory;
  if (o.vertical === "Other" && r.vertical !== "Other") o.vertical = r.vertical;
}

/** Last date each publisher asked for each offer: offer id -> publisher -> date. */
type PubDates = Map<string, Map<string, { date: string; exact: boolean }>>;

const build = cache(async (): Promise<{ offers: Offer[]; pubDates: PubDates }> => {
  const store = await readAll();
  const pubDates: PubDates = new Map();
  const mark = (id: string, pub: string, date: string, exact: boolean) => {
    const m = pubDates.get(id) ?? new Map();
    const cur = m.get(pub);
    if (!cur || (exact && !cur.exact) || (exact === cur.exact && date > cur.date)) m.set(pub, { date, exact });
    pubDates.set(id, m);
  };
  const offers = store.seedOffers.map((o) => ({
    ...o,
    // rows imported without a geo carry placeholder text instead of a code
    geos: o.geos.filter((g) => /^[A-Z]{2}$/.test(g)),
    countries: o.geos.filter((g) => /^[A-Z]{2}$/.test(g)).map(countryName),
    publishers: [...o.publishers],
  }));

  // The imported sheet only records when each app was first and last asked for, not by whom on which day.
  // Estimate each publisher's date as their latest wishlist message that falls inside the app's request window.
  const sent = new Map<string, string[]>();
  for (const u of store.seedUploads) sent.set(u.publisher.toLowerCase(), [...(sent.get(u.publisher.toLowerCase()) ?? []), u.date]);
  for (const days of sent.values()) days.sort();
  for (const o of offers) {
    for (const p of o.publishers) {
      const days = sent.get(p.toLowerCase()) ?? [];
      const inWindow = days.filter((d) => d >= o.firstRequested && d <= o.lastRequested);
      mark(o.id, p, inWindow[inWindow.length - 1] ?? o.lastRequested, false);
    }
  }

  const index = new OfferIndex(offers);
  for (const r of store.requests) {
    let o = index.find(r);
    if (!o) {
      o = {
        id: `new_${r.androidPackage ?? r.iosAppId ?? normName(r.appName).replace(/ /g, "-")}`,
        appName: r.appName,
        geos: [],
        countries: [],
        platform: r.platform,
        androidUrl: r.androidUrl,
        androidPackage: r.androidPackage,
        iosUrl: r.iosUrl,
        iosAppId: r.iosAppId,
        linkedin: null,
        publishers: [],
        publisherCount: 0,
        firstRequested: r.firstDate && r.firstDate < r.date ? r.firstDate : r.date,
        lastRequested: r.date,
        vertical: r.vertical,
        storeCategory: r.storeCategory,
        iconUrl: r.iconUrl,
        developer: r.developer,
      };
      offers.push(o);
      index.add(o);
    }
    applyRequest(o, r);
    mark(o.id, r.publisher, r.date, true);
  }
  for (const o of offers) if (store.verticals[o.id]) o.vertical = store.verticals[o.id];

  // LinkedIn: what a person set wins, then the imported sheet, then what was found
  // automatically. A page known for one app applies to the developer's other apps.
  const devKey = (o: Offer) => normName(o.developer ?? "");
  const imported = new Map<string, string>();
  for (const o of offers) if (o.linkedin && devKey(o).length >= 3 && !imported.has(devKey(o))) imported.set(devKey(o), o.linkedin);
  for (const o of offers) {
    const own = store.links[`offer:${o.id}`];
    const dev = devKey(o).length >= 3 ? store.links[`dev:${devKey(o)}`] : undefined;
    const sheet = o.linkedin ?? imported.get(devKey(o)) ?? null;
    const apply = (url: string | null, status?: "confirmed" | "suggested") => {
      o.linkedin = url;
      o.linkedinStatus = url ? status : undefined;
    };
    if (own?.status === "confirmed" && own.url) apply(own.url, "confirmed");
    else if (own?.status === "none") {
      apply(null); // removed here by a person
      o.linkedinSearched = true;
    } else if (dev?.status === "confirmed" && dev.url) apply(dev.url, "confirmed");
    else if (sheet) apply(sheet, "confirmed");
    else if ((own ?? dev)?.status === "suggested" && (own ?? dev)!.url) apply((own ?? dev)!.url, "suggested");
    else {
      apply(null);
      o.linkedinSearched = dev?.status === "none";
    }
  }
  return { offers, pubDates };
});

export async function getOffers(): Promise<Offer[]> {
  return (await build()).offers;
}

/** Who asked for an offer and when each of them last did, newest first. */
export async function getPublisherDates(): Promise<PubDates> {
  return (await build()).pubDates;
}

export async function getUploads(): Promise<Upload[]> {
  const store = await readAll();
  const seed = store.seedUploads.map((u) => ({ ...u, source: "import" as const }));
  return [...seed, ...store.uploads];
}

export async function getReviewItems(): Promise<ReviewItem[]> {
  const store = await readAll();
  const closed = new Set(store.reviewClosed);
  const seed = store.seedReview.filter((r) => !closed.has(r.id));
  return [...store.review, ...seed].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export async function getPublishers(): Promise<Publisher[]> {
  const [offers, uploads] = await Promise.all([getOffers(), getUploads()]);
  const m = new Map<string, Publisher>();
  const touch = (name: string, first: string, last: string, isOffer: boolean) => {
    const p = m.get(name) ?? { name, offerCount: 0, firstSeen: first, lastSeen: last };
    if (isOffer) p.offerCount++;
    if (first < p.firstSeen) p.firstSeen = first;
    if (last > p.lastSeen) p.lastSeen = last;
    m.set(name, p);
  };
  for (const o of offers) for (const p of o.publishers) touch(p, o.firstRequested, o.lastRequested, true);
  for (const u of uploads) touch(u.publisher, u.date, u.date, false);
  return [...m.values()].sort((a, b) => b.offerCount - a.offerCount || a.name.localeCompare(b.name));
}

export async function getGeos(): Promise<Geo[]> {
  const offers = await getOffers();
  const m = new Map<string, number>();
  for (const o of offers) for (const g of o.geos) m.set(g, (m.get(g) ?? 0) + 1);
  return [...m.entries()]
    .map(([code, offerCount]) => ({ code, country: countryName(code), offerCount }))
    .sort((a, b) => b.offerCount - a.offerCount || a.code.localeCompare(b.code));
}
