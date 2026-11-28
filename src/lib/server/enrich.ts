import "server-only";
import { verticalFor } from "../classify";
import { OfferIndex } from "../data";
import { appleUrl, lookupName, normName, playUrl, shortName } from "../keys";
import { namesAgree } from "../offer-status";
import type { RawItem } from "../parse";
import type { Offer, ParsedItem } from "../types";

interface StoreInfo {
  name: string | null;
  icon: string | null;
  category: string | null;
  developer: string | null;
  iosAppId?: string;
  country?: string;
  /** Play package, when the listing came from a Google Play search. */
  androidPackage?: string;
  /** Developer's own website, from the listing. */
  website?: string | null;
}

const memo = new Map<string, Promise<StoreInfo | null>>();
const cached = (key: string, fn: () => Promise<StoreInfo | null>) => {
  if (memo.size > 3000) memo.clear(); // bounded, so lookups cannot grow memory without limit
  if (!memo.has(key)) memo.set(key, fn().catch(() => null));
  return memo.get(key)!;
};
const get = (url: string) => fetch(url, { signal: AbortSignal.timeout(7000), headers: { "accept-language": "en" } });

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split("_")
    .map((w) => (w === "and" ? "&" : w[0]?.toUpperCase() + w.slice(1)))
    .join(" ");
const unescape = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');

function fromApple(r: Record<string, unknown>): StoreInfo {
  return {
    name: (r.trackName as string) ?? null,
    icon: ((r.artworkUrl512 ?? r.artworkUrl100) as string) ?? null,
    category: (r.primaryGenreName as string) ?? null,
    developer: ((r.sellerName ?? r.artistName) as string) ?? null,
    iosAppId: r.trackId ? String(r.trackId) : undefined,
    website: typeof r.sellerUrl === "string" ? r.sellerUrl : null,
  };
}

const appleLookup = (id: string, country: string) =>
  cached(`i:${id}:${country}`, async () => {
    if (!/^\d{5,12}$/.test(id) || !/^[a-z]{2}$/.test(country)) return null;
    for (const cc of [...new Set([country, "us"])]) {
      const res = await get(`https://itunes.apple.com/lookup?id=${id}&country=${cc}`);
      if (!res.ok) continue;
      const j = (await res.json()) as { results?: Record<string, unknown>[] };
      if (j.results?.[0]) return { ...fromApple(j.results[0]), country: cc };
    }
    return null;
  });

/** All letters and digits of a title, in any alphabet: "Timo-时间手帐" is not the same as "Timo". */
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * How well a store title fits the name asked for: 3 same name or brand, 2 every word present,
 * 1 a one-word brand followed by a tagline, 0 not this app.
 */
function fit(want: string, title: string): number {
  const w = normName(want), n = normName(title);
  if (!w) return 0;
  if (n === w || shortName(title) === w) return 3;
  const ws = w.split(" ").filter((x) => x.length >= 2);
  const ns = new Set(n.split(" "));
  // "Bajaj Finserv Atom" for "Bajaj Finserv": the full name plus one more word is a sister app, not this one.
  const sister = w.includes(" ") && n.startsWith(w + " ") && !/^[\s]*[:\-–—|(,]/.test(title.slice(title.toLowerCase().indexOf(want.toLowerCase().split(" ").pop() ?? "") + (want.split(" ").pop() ?? "").length));
  if (ws.length >= 2 && ws.every((x) => ns.has(x)) && !sister) return 2;
  // A one-word brand followed by a tagline ("FlexSalary Instant Loan App") is the same app;
  // two words plus more ("Bajaj Finserv Atom") is usually a sister app, so it is not taken.
  if (w.length >= 5 && !w.includes(" ") && n.startsWith(w + " ")) return 1;
  return 0;
}

const appleSearch = (name: string, country: string) =>
  cached(`s:${normName(name)}:${country}`, async () => {
    if (!/^[a-z]{2}$/.test(country)) return null;
    const res = await get(
      `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=software&limit=8&country=${country}`,
    );
    if (!res.ok) return null;
    const j = (await res.json()) as { results?: Record<string, unknown>[] };
    const ratings = (r: Record<string, unknown>) => Number(r.userRatingCount ?? 0);
    const scored = (j.results ?? []).map((r) => ({ r, f: fit(name, String(r.trackName ?? "")) })).filter((x) => x.f > 0);
    // One word ("Shahid", "Timo") fits many apps: an app titled exactly that word, else the most-used one,
    // and none that hardly anyone uses.
    // Longer names: the closest title, then the most-used.
    const hit = (
      normName(name).includes(" ")
        ? scored.sort((x, y) => y.f - x.f || ratings(y.r) - ratings(x.r))[0]
        : (scored.find((x) => letters(String(x.r.trackName ?? "")) === letters(name)) ??
          scored.filter((x) => ratings(x.r) >= 100).sort((x, y) => ratings(y.r) - ratings(x.r))[0])
    )?.r;
    return hit ? { ...fromApple(hit), country } : null;
  });

const playLookup = (pkg: string, country: string) =>
  cached(`a:${pkg}:${country}`, async () => {
    if (!/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(pkg) || !/^[a-z]{2}$/i.test(country)) return null;
    for (const gl of [...new Set([country.toUpperCase(), "US"])]) {
      const res = await get(`${playUrl(pkg)}&hl=en&gl=${gl}`);
      if (!res.ok) continue;
      const html = await res.text();
      const title = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1];
      if (!title) continue;
      const cat = html.match(/"applicationCategory":"([A-Z_]+)"/)?.[1];
      return {
        name: unescape(title.replace(/\s+-\s+Apps on Google Play$/, "")),
        icon: html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null,
        category: cat ? (cat.startsWith("GAME") ? "Games" : titleCase(cat)) : null,
        developer: unescape(html.match(/"author":\{"@type":"(?:Person|Organization)","name":"([^"]+)"/)?.[1] ?? "") || null,
        website: playWebsite(html),
      };
    }
    return null;
  });

const FREE_MAIL = /^(gmail|googlemail|yahoo|outlook|hotmail|live|icloud|me|aol|proton|protonmail|qq|163|126|mail|yandex|gmx|zoho)\./i;
/** The Play listing shows a support e-mail; a company address gives away the company's domain. */
function playWebsite(html: string): string | null {
  for (const m of html.matchAll(/[a-z0-9._%+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) {
    const domain = m[1].toLowerCase();
    if (FREE_MAIL.test(domain) || /google\.|gstatic|android\.com|example\./.test(domain) || /\.(png|jpg|svg|webp|js|css)$/.test(domain)) continue;
    return `https://${domain}`;
  }
  return null;
}

/** Developer website for an offer, read from its store listing (App Store first, then Play). */
export async function storeWebsite(o: { iosAppId: string | null; androidPackage: string | null; geos: string[] }): Promise<string | null> {
  const cc = storeCountry(o.geos);
  if (o.iosAppId) {
    const site = (await appleLookup(o.iosAppId, cc))?.website;
    if (site) return site;
  }
  if (o.androidPackage) return (await playLookup(o.androidPackage, cc))?.website ?? null;
  return null;
}

/** Google Play search: for Android-only apps, which the App Store search can never find. */
const playSearch = (name: string, country: string) =>
  cached(`ps:${normName(name)}:${country}`, async () => {
    if (!/^[a-z]{2}$/i.test(country)) return null;
    const res = await get(`https://play.google.com/store/search?q=${encodeURIComponent(name)}&c=apps&hl=en&gl=${country.toUpperCase()}`);
    if (!res.ok) return null;
    const html = await res.text();
    const ids = [...new Set([...html.matchAll(/\/store\/apps\/details\?id=([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)/g)].map((m) => m[1]))].slice(0, 4);
    let best: (StoreInfo & { f: number }) | null = null;
    for (const id of ids) {
      const info = await playLookup(id, country);
      // Play shows no usage counts here, so a one-word name must be the whole title ("Tonik: Video to MP3" is not "Tonik").
      const raw = info?.name ? fit(name, info.name) : 0;
      const f = !normName(name).includes(" ") && letters(info?.name ?? "") !== letters(name) ? 0 : raw;
      if (info && f > (best?.f ?? 0)) best = { ...info, androidPackage: id, f };
      if (best?.f === 3) break;
    }
    return best;
  });

const storeCountry = (geos: string[]) => {
  const g = geos.find((x) => x !== "WW" && x !== "EU");
  const cc = (g === "UK" ? "gb" : (g ?? "us")).toLowerCase();
  return /^[a-z]{2}$/.test(cc) ? cc : "us";
};

async function enrichOne(it: RawItem, index: OfferIndex, n: number): Promise<ParsedItem> {
  const base = {
    rid: `r${n}`,
    raw: it.raw,
    geos: it.geos,
    androidPackage: it.androidPackage,
    androidUrl: it.androidPackage ? playUrl(it.androidPackage) : null,
    iosAppId: it.iosAppId,
    iosUrl: it.iosAppId ? appleUrl(it.iosAppId, it.iosCountry ?? storeCountry(it.geos)) : null,
  };

  // 1. Already in the wishlist: reuse everything we know, no network needed.
  const query = lookupName(it.name);
  const known: Offer | null =
    index.find({ androidPackage: it.androidPackage, iosAppId: it.iosAppId, appName: it.name }) ??
    (query !== it.name ? index.find({ androidPackage: it.androidPackage, iosAppId: it.iosAppId, appName: query }) : null);
  if (known) {
    return {
      ...base,
      appName: known.appName,
      platform: it.platform ?? known.platform,
      androidPackage: base.androidPackage ?? known.androidPackage,
      androidUrl: base.androidUrl ?? known.androidUrl,
      iosAppId: base.iosAppId ?? known.iosAppId,
      iosUrl: base.iosUrl ?? known.iosUrl,
      vertical: known.vertical,
      storeCategory: known.storeCategory,
      iconUrl: known.iconUrl,
      developer: known.developer,
      match: "existing",
    };
  }

  // 2. A store link was given: read the listing.
  const cc = it.iosCountry ?? storeCountry(it.geos);
  if (it.iosAppId || it.androidPackage) {
    const [a, p] = await Promise.all([
      it.iosAppId ? appleLookup(it.iosAppId, cc) : null,
      it.androidPackage ? playLookup(it.androidPackage, cc) : null,
    ]);
    const info = a ?? p;
    // The store's own name, unless it clearly belongs to a different app than the one written.
    const name = info?.name && (!it.name || namesAgree(it.name, info.name, info.developer)) ? info.name : it.name || info?.name || it.androidPackage || `App ${it.iosAppId}`;
    return {
      ...base,
      appName: name,
      platform: it.platform ?? (it.iosAppId && it.androidPackage ? "both" : it.iosAppId ? "ios" : "android"),
      vertical: verticalFor(info?.category, `${name} ${info?.name ?? ""}`),
      storeCategory: info?.category ?? null,
      iconUrl: info?.icon ?? null,
      developer: info?.developer ?? null,
      match: "store",
    };
  }

  // 3. Name only: search the App Store and Google Play (wishlist country, then the US and India,
  // the biggest markets in these wishlists) and keep the closest title from either store.
  const countries = [...new Set([cc, "us", "in"])];
  let apple: StoreInfo | null = null;
  let play: StoreInfo | null = null;
  const score = (x: StoreInfo | null) => (x?.name ? fit(query, x.name) : 0);
  for (const c of countries) {
    // The App Store is searched even for Android lines: its usage counts tell which "PicPay" is meant.
    if (score(apple) < 3) {
      const a = await appleSearch(query, c);
      if (score(a) > score(apple)) apple = a;
    }
    if (it.platform !== "ios" && score(play) < 3) {
      const p = await playSearch(query, c);
      if (score(p) > score(play)) play = p;
    }
    if (Math.max(score(apple), score(play)) === 3) break;
  }
  // When the App Store identified the app, its Android twin is the Play result with the same name.
  if (apple?.name && score(apple) > 0 && it.platform !== "ios" && !(play?.name && fit(apple.name, play.name) >= 2)) {
    for (const c of countries) {
      // Searched by the App Store's full title, which Play usually shares ("PicPay: Conta, Cartão e Pix").
      const twin = await playSearch(apple.name, c);
      if (twin?.name && (fit(apple.name, twin.name) >= 2 || shortName(twin.name) === shortName(apple.name))) {
        play = twin;
        break;
      }
    }
  }
  const twinOk = !!(apple?.name && play?.name && (fit(apple.name, play.name) >= 2 || shortName(play.name) === shortName(apple.name)));
  if (apple?.iosAppId && score(apple) > 0 && score(apple) >= score(play)) {
    const androidOnly = it.platform === "android";
    return {
      ...base,
      appName: apple.name ?? query,
      platform: it.platform ?? "both",
      iosAppId: androidOnly ? null : apple.iosAppId,
      iosUrl: androidOnly ? null : appleUrl(apple.iosAppId, apple.country ?? cc),
      androidPackage: base.androidPackage ?? (twinOk && play?.androidPackage ? play.androidPackage : null),
      androidUrl: base.androidUrl ?? (twinOk && play?.androidPackage ? playUrl(play.androidPackage) : null),
      vertical: verticalFor(apple.category, `${query} ${apple.name ?? ""}`),
      storeCategory: apple.category,
      iconUrl: apple.icon,
      developer: apple.developer,
      match: "search",
    };
  }
  if (play?.androidPackage && score(play) > 0 && it.platform !== "ios") {
    return {
      ...base,
      appName: play.name ?? query,
      platform: it.platform ?? "android",
      androidPackage: play.androidPackage,
      androidUrl: playUrl(play.androidPackage),
      vertical: verticalFor(play.category, `${query} ${play.name ?? ""}`),
      storeCategory: play.category,
      iconUrl: play.icon,
      developer: play.developer,
      match: "search",
    };
  }

  // 4. Nothing found: keep what was written and flag it.
  return {
    ...base,
    appName: query,
    platform: it.platform ?? "both",
    vertical: verticalFor(null, query),
    storeCategory: null,
    iconUrl: null,
    developer: null,
    match: "none",
  };
}

const sameApp = (a: string, b: string) => {
  const [x, y] = [normName(a), normName(b)];
  if (!x || !y) return false;
  return x === y || shortName(a) === shortName(b) || x.startsWith(y + " ") || y.startsWith(x + " ");
};

/**
 * A line with only a store link usually belongs to the app named just above
 * it. Join the two when the listing's name agrees with that line, otherwise
 * keep the link as its own app.
 */
async function joinLinkLines(items: RawItem[]): Promise<RawItem[]> {
  const out: RawItem[] = [];
  for (const it of items) {
    const prev = out[out.length - 1];
    if (it.name || !prev) {
      out.push(it);
      continue;
    }
    const cc = it.iosCountry ?? storeCountry(it.geos.length ? it.geos : prev.geos);
    const info = it.iosAppId ? await appleLookup(it.iosAppId, cc) : it.androidPackage ? await playLookup(it.androidPackage, cc) : null;
    const slotFree = (!it.androidPackage || !prev.androidPackage) && (!it.iosAppId || !prev.iosAppId);
    const prevHasLink = !!(prev.androidPackage || prev.iosAppId);
    // Join when the names agree, or when the listing cannot be read and the line above has no link yet.
    // Join only when the store confirms the link is the app named above. Many wishlists list one app
    // per line, some by name and some by package, so an unconfirmed link is its own app.
    void prevHasLink;
    if (slotFree && !!info?.name && sameApp(info.name, prev.name)) {
      prev.androidPackage ??= it.androidPackage;
      prev.iosAppId ??= it.iosAppId;
      prev.iosCountry ??= it.iosCountry;
      prev.geos = [...new Set([...prev.geos, ...it.geos])];
      prev.platform = prev.androidPackage && prev.iosAppId ? "both" : (prev.platform ?? it.platform);
    } else out.push(it);
  }
  return out;
}

export async function enrichItems(rawItems: RawItem[], offers: Offer[], joinLinks = true): Promise<ParsedItem[]> {
  const items = joinLinks ? await joinLinkLines(rawItems) : rawItems;
  const index = new OfferIndex(offers);
  const out: ParsedItem[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await enrichOne(items[i], index, i);
  };
  await Promise.all(Array.from({ length: Math.min(6, items.length) }, worker));
  return out;
}

export interface Listing {
  name: string;
  icon: string | null;
  developer: string | null;
  category: string | null;
}
/** The app's own store listing: App Store first, then Google Play. */
export async function storeListing(o: { iosAppId: string | null; androidPackage: string | null; geos: string[] }): Promise<Listing | null> {
  const cc = storeCountry(o.geos);
  const info = (o.iosAppId ? await appleLookup(o.iosAppId, cc) : null) ?? (o.androidPackage ? await playLookup(o.androidPackage, cc) : null);
  return info?.name ? { name: info.name, icon: info.icon, developer: info.developer, category: info.category } : null;
}
