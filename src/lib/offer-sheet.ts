/**
 * Reads an advertiser's offer list (Excel, CSV, or cells pasted from Google
 * Sheets) into campaigns. Runs in the browser. Agencies name their columns
 * differently, so columns are found by their header text, and the app is
 * worked out from the offer name ("Banco Azteca - MX - Android - CPI").
 */
import { loadCsv, toIso, type Grid } from "./excel";
import { geoFromToken } from "./geo";
import { cleanMmp, detectAttribution, mmpFromText, stateOf } from "./offer-status";
import { parseLine } from "./parse";
import type { AdvOffer, Platform } from "./types";

type Key = "budget" | "vtaFlag" | "ctvFlag" | "mmp" | "offerId" | "name" | "app" | "geo" | "platform" | "preview" | "tracking" | "android" | "ios" | "payout" | "currency" | "model" | "cap" | "kpi" | "status" | "category";
const HEADERS: [Key, RegExp][] = [
  ["budget", /^budget$/i],
  ["vtaFlag", /^vta\s*(allowed|accepted|ok|\?)?$/i],
  ["ctvFlag", /^ctv\s*(allowed|accepted|ok|\?)?$/i],
  ["mmp", /^mmp$|attribution\s*(tool|partner|provider|platform)|^tracker$|tracking\s*(tool|platform|partner)|^sdk$/i],
  ["offerId", /^(offer|campaign|camp)\s*(id|#|no\.?|number)$|^(id|cid|oid)$/i],
  ["preview", /preview|store\s*(link|url)|app\s*(link|url)|market\s*(link|url)|^(link|url)$/i],
  ["tracking", /tracking|click\s*(url|link)|offer\s*(url|link)/i],
  ["android", /package|bundle|google\s*play|play\s*store|android\s*(id|link|url|app)/i],
  ["ios", /apple|itunes|app\s*store|ios\s*(id|link|url|app)/i],
  ["app", /^app(lication)?(\s*name)?$|^product$|^brand$|^advertiser\s*app/i],
  ["name", /(offer|campaign)\s*(name|title)?$|^name$|^title$|^offers?$/i],
  ["payout", /payout|^price|^rate\b|^cost\b|revenue|^bid\b|^amount\b|^p\.?o\.?(\s*[(\[$-]|\s+in\b|\s*$)/i],
  ["currency", /currency|^curr$/i],
  ["model", /model|payout\s*type|conversion\s*(type|event|point|flow)|^event$|^type$|^goal$/i],
  ["kpi", /^kpis?$|requirement|restriction|notes?$|remarks?/i],
  ["cap", /cap/i],
  ["status", /status|^active$|^state$/i],
  ["category", /categor|vertical|^desc(ription)?$/i],
  ["platform", /^platforms?$|^os$|device|^plat/i],
  ["geo", /geo|countr|region|market|location|^cc$/i],
];
const LABEL: Record<Key, string> = {
  budget: "Budget",
  vtaFlag: "VTA",
  ctvFlag: "CTV",
  mmp: "MMP",
  offerId: "Offer ID", name: "Offer name", app: "App", geo: "Geo", platform: "Platform", preview: "Preview link", tracking: "Tracking link",
  android: "Android id", ios: "iOS id", payout: "Payout", currency: "Currency", model: "Model", cap: "Cap", kpi: "KPI", status: "Status", category: "Category",
};

/** Words agencies put in offer names that are never part of the app's name. */
const MODEL_WORDS = /\b(cpi|cpa|cps|cpl|cpr|cpe|cpm|cpc|cpo|cpd|cpv|ftd|rev\s*share|revshare|incent|non[\s-]?incent|nonincent|kyc|soi|doi|ni|i)\b/gi;
const ONLY_TOKENS = /^[\s,/|&+\-–—]*([A-Z]{2}|cpi|cpa|cps|cpl|cpr|cpe|ftd|incent|non[\s-]?incent|ios|android|aos|iphone|ipad|apk|ww|global|worldwide|rev\s*share|kyc|\d+(\.\d+)?\s*%?|\$?\d+(\.\d+)?)([\s,/|&+\-–—]+([A-Z]{2}|cpi|cpa|cps|cpl|cpr|cpe|ftd|incent|non[\s-]?incent|ios|android|aos|iphone|ipad|apk|ww|global|worldwide|rev\s*share|kyc|\d+(\.\d+)?\s*%?|\$?\d+(\.\d+)?))*[\s,/|&+\-–—]*$/i;

/** "12345 - Banco Azteca [MX] (Android) - CPI - NI" -> app "Banco Azteca", geos MX, Android. */
export function readOfferName(raw: string) {
  let s = raw.replace(/\s+/g, " ").trim().replace(/\s*[-–|]\s*(apps on google play|on the app store|app store|google play)\s*$/i, "");
  s = s.replace(/^#?\d{2,}\s*[-–|:.)]\s*/, ""); // leading offer number
  // bracketed parts that only hold geos, platforms, models or numbers carry no name
  const kept: string[] = [];
  s = s.replace(/[[(（【]([^\])）】]{1,80})[\])）】]/g, (m, inner: string) => {
    if (ONLY_TOKENS.test(inner)) {
      kept.push(inner);
      return " ";
    }
    return m;
  });
  s = s.replace(MODEL_WORDS, " ").replace(/\s{2,}/g, " ");
  const it = parseLine(`${s} ${kept.length ? "- " + kept.join(", ") : ""}`.trim());
  const extraGeos = kept.flatMap((k) => k.split(/[\s,/|&+]+/).map((t) => (/^[A-Za-z]{2}$/.test(t) ? geoFromToken(t.toUpperCase()) : geoFromToken(t)))).filter((g): g is string => !!g);
  const name = (it?.name ?? s).replace(/[\s\-–—|:,.]+$/g, "").replace(/^[\s\-–—|:,.]+/g, "").trim();
  return { name, geos: [...new Set([...(it?.geos ?? []), ...extraGeos])], platform: it?.platform ?? null, androidPackage: it?.androidPackage ?? null, iosAppId: it?.iosAppId ?? null };
}

/** Cities and states agencies write instead of a country. The words themselves stay in "Geo as written". */
const PLACES: [RegExp, string][] = [
  [/\b(moscow|moskva|saint[\s-]?petersburg|st\.?\s*petersburg|sochi|tyumen|krasnoyarsk|krasnodar|rostov|yekaterinburg|ekaterinburg|kazan|novosibirsk|nizhny|samara|ufa|voronezh|perm)\b/i, "RU"],
  [/\b(delhi|mumbai|bangalore|bengaluru|chennai|hyderabad|kolkata|pune|karnataka|maharashtra|gujarat|telangana|tamil\s*nadu|kerala|uttar\s*pradesh|rajasthan|punjab|haryana|west\s*bengal|andhra\s*pradesh|madhya\s*pradesh|bihar|odisha|goa)\b/i, "IN"],
  [/\b(s[ãa]o\s*paulo|rio\s*de\s*janeiro|minas\s*gerais|bahia|paran[áa]|bras[íi]lia)\b/i, "BR"],
  [/\b(cdmx|ciudad\s*de\s*m[ée]xico|mexico\s*city|guadalajara|monterrey|jalisco|nuevo\s*le[óo]n)\b/i, "MX"],
  [/\b(jakarta|surabaya|bandung|java|bali)\b/i, "ID"],
  [/\b(lagos|abuja)\b/i, "NG"],
  [/\b(dubai|abu\s*dhabi|sharjah)\b/i, "AE"],
  [/\b(riyadh|jeddah)\b/i, "SA"],
  [/\b(istanbul|ankara|izmir)\b/i, "TR"],
  [/\b(manila|cebu|davao)\b/i, "PH"],
  [/\b(bangkok)\b/i, "TH"],
  [/\b(ho\s*chi\s*minh|hanoi|saigon)\b/i, "VN"],
  [/\b(california|texas|new\s*york|florida)\b/i, "US"],
  [/\b(london|england|scotland|wales)\b/i, "UK"],
];

function geosFrom(text: string): string[] {
  let t = text.trim();
  if (!t) return [];
  if (/^(all|any|global|worldwide|world\s*wide|ww|row|all\s*(geos|countries))$/i.test(t)) return ["WW"];
  // "(AT), (BE)" -> "AT, BE"; "RU (Krasnodar, Sochi)" -> "RU"; "Canada - please specify one" -> "Canada"
  t = t.replace(/\(\s*([A-Za-z]{2})\s*\)/g, "$1").replace(/\([^)]*\)/g, " ");
  const out: string[] = [];
  for (const raw of t.split(/[,;/|\n]+/)) {
    const phrase = raw.split(/\s[-–—:]\s|\s-\s?|:/)[0].trim();
    const bare = phrase.replace(/\b(pan|all|whole|entire|only|nationwide|country|tier\s*\d+|cities|city)\b/gi, " ").replace(/\s+/g, " ").trim();
    const whole =
      geoFromToken(phrase) ??
      (bare && geoFromToken(bare)) ??
      (/^[A-Za-z]{2}$/.test(phrase) ? geoFromToken(phrase.toUpperCase()) : null) ??
      phrase.split(/\s+/).map((w) => (w.length >= 4 ? geoFromToken(w) : null)).find(Boolean) ??
      null;
    if (whole) {
      out.push(whole);
      continue;
    }
    // "DK&SE", "UK + IE", "Brazil and Mexico"
    const joined = phrase.split(/\s*[&+]\s*|\s+and\s+/i).map((x) => geoFromToken(x.trim()) ?? (/^[A-Za-z]{2}$/.test(x.trim()) ? geoFromToken(x.trim().toUpperCase()) : null));
    if (joined.length > 1 && joined.every(Boolean)) {
      out.push(...(joined as string[]));
      continue;
    }
    const place = PLACES.find(([re]) => re.test(phrase))?.[1];
    if (place) {
      out.push(place);
      continue;
    }
    for (const w of phrase.split(/\s+/)) if (/^[A-Z]{2}$/.test(w)) {
      const g = geoFromToken(w);
      if (g) out.push(g);
    }
  }
  return [...new Set(out)].slice(0, 120);
}

function idsFromUrl(u: string): { androidPackage: string | null; iosAppId: string | null } {
  const pkg = u.match(/play\.google\.com\/store\/apps\/details\?(?:[^\s]*&)?id=([A-Za-z0-9._]+)/i)?.[1] ??
    u.match(/rustore\.ru\/catalog\/app\/([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)/i)?.[1] ??
    u.match(/appgallery\.huawei\.com\/[^\s]*?[?&]id=([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)/i)?.[1] ?? u.match(/[?&](?:bundle_?id|package(?:_name)?|app_?id|pkg)=([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+){1,})/i)?.[1] ?? null;
  const ios = u.match(/(?:apps|itunes)\.apple\.com\/[^\s]*?id(\d{6,12})/i)?.[1] ?? u.match(/[?&](?:ios_?id|apple_?id|app_?id)=(?:id)?(\d{8,12})\b/i)?.[1] ?? null;
  return { androidPackage: pkg, iosAppId: ios };
}

const platformFrom = (t: string): Platform | null => {
  const i = /\b(ios|iphone|ipad|apple)\b/i.test(t), a = /\b(android|aos|google|apk)\b/i.test(t);
  return i && a ? "both" : i ? "ios" : a ? "android" : null;
};

export interface OfferSheet {
  sheet: string;
  sheets: string[];
  offers: AdvOffer[];
  found: string[];
  skipped: number;
}

const HEADER_WORD = /^(name|offer|offers|offer name|offer id|campaign|campaign name|app|app name|application|geo|geos|payout|po|status|mmp|model|kpi|cap|link|links|platform|os|id|#|no\.?|s\.?\s*no\.?|sl\.?\s*no\.?|description|category|vertical|conversion|event|tracker|currency|country|countries|price|rate|revenue)$/i;

/** Turns a grid (from a file, a paste or a Google Sheet) into campaigns. */
export function offersFromGrid(grid: Grid, sheet: string, sheets: string[], includePaused = false): OfferSheet {
  const text = (r: number, c: number) => grid[r]?.[c]?.text ?? "";
  const cols = Math.min(80, Math.max(0, ...grid.slice(0, 40).map((r) => r?.length ?? 0)));
  let headRow = -1, best = 0, map = new Map<Key, number>();
  for (let r = 0; r < Math.min(grid.length, 25); r++) {
    const m = new Map<Key, number>();
    for (let c = 0; c < cols; c++) {
      const h = text(r, c);
      if (!h || h.length > 60) continue;
      const hit = HEADERS.find(([k, re]) => re.test(h) && !m.has(k));
      if (hit) m.set(hit[0], c);
    }
    // Several payout columns (e.g. "PO (INR)" and "PO (USD)"): use the dollar one; the others stay in the brief.
    const payCols = [...Array(cols).keys()].filter((c) => {
      const h = text(r, c);
      return !!h && h.length <= 60 && HEADERS.find(([k]) => k === "payout")![1].test(h) && !HEADERS.some(([k, re]) => k !== "payout" && re.test(h) && HEADERS.findIndex(([x]) => x === k) < HEADERS.findIndex(([x]) => x === "payout"));
    });
    const usd = payCols.find((c) => /usd|\$|dollar/i.test(text(r, c)));
    if (usd !== undefined) m.set("payout", usd);
    if ((m.has("name") || m.has("app")) && m.size > best) {
      best = m.size;
      headRow = r;
      map = m;
    }
  }
  if (headRow < 0) throw new Error("No column for the offer or app name was found. The sheet needs a header row with a column such as Offer Name, Campaign or App.");

  // Notes are kept whole; the limit only guards against a corrupt file.
  const get = (r: number, k: Key) => (map.has(k) ? text(r, map.get(k)!).slice(0, 20000) : "");
  const link = (r: number, k: Key) => {
    if (!map.has(k)) return "";
    const c = grid[r]?.[map.get(k)!];
    return (/^https?:\/\//i.test(c?.link ?? "") ? c!.link : (c?.text ?? "")).slice(0, 1000);
  };
  // Columns with no recognised header can still hold store links (an "Alt Store" column, say).
  const known = new Set(map.values());
  // Headers of the columns the panel has no field for; their cells are kept as they are.
  const others: [number, string][] = [];
  for (let c = 0; c < cols; c++) {
    const h = text(headRow, c).replace(/\s+/g, " ").trim();
    if (h && !known.has(c)) others.push([c, h.slice(0, 80)]);
  }
  const altStores = (r: number) =>
    (grid[r] ?? []).flatMap((c, i) => (known.has(i) || !c ? [] : [c.link, c.text].filter((v) => /rustore\.ru|appgallery|play\.google|apps\.apple/i.test(v ?? ""))));
  // Which column holds app names? Some agencies put store links in a column called "App"
  // and the name in "Offer". A column whose cells are mostly links is used for links only.
  const LINKY = /https?:\/\/|:\/\/|www\.|\.(com|app|io|net|org|in|br|mx)\/|^\s*(aos|ios|android|h5|web)\s*[:\-]/i;
  const linkShare = (k: Key) => {
    if (!map.has(k)) return 1;
    let n = 0, links = 0;
    for (let r = headRow + 1; r < Math.min(grid.length, headRow + 200); r++) {
      const t = get(r, k).trim();
      if (!t) continue;
      n++;
      if (LINKY.test(t)) links++;
    }
    return n ? links / n : 1;
  };
  const appIsLinks = map.has("app") && linkShare("app") >= 0.4;
  const order: Key[] = appIsLinks ? ["name"] : linkShare("app") <= linkShare("name") ? ["app", "name"] : ["name", "app"];
  const nameKeys = order.filter((k) => map.has(k));
  const looksLikeName = (t: string) => !!t && t.length <= 80 && !LINKY.test(t) && !/\b(h5|website|in-?app)\b/i.test(t);
  const yes = (t: string) => /^(yes|y|true|allowed|ok|accepted|1|✓|✔)$/i.test(t.trim());
  const no = (t: string) => /^(no|n|false|not allowed|disabled|0|✗|✕|x)$/i.test(t.trim());
  const seen = new Set<string>();
  const offers: AdvOffer[] = [];
  const hiddenRows = new Set(grid.hidden ?? []);
  let skipped = 0;
  for (let r = headRow + 1; r < grid.length && offers.length < 6000; r++) {
    const rawName = get(r, "name") || (appIsLinks ? "" : get(r, "app")) || get(r, "app");
    if (!rawName.trim()) continue;
    // Some agencies mark paused offers in a "Budget" column instead of a status column.
    const statusText = get(r, "status").trim() || (stateOf(get(r, "budget")) !== "live" ? get(r, "budget").trim() : "");
    if (!includePaused && stateOf(statusText) !== "live") {
      skipped++;
      continue;
    }
    // A header repeated further down the sheet (a second table under the first) is not an offer.
    if (HEADER_WORD.test(rawName.trim()) && ([get(r, "payout"), get(r, "mmp"), get(r, "geo"), get(r, "status"), get(r, "kpi"), get(r, "model")].filter((v) => HEADER_WORD.test(v.trim().replace(/\s*\(.*\)$/, ""))).length >= 1)) continue;
    const fromName = readOfferName(rawName);
    const named = nameKeys.map((k) => readOfferName(get(r, k)).name).filter(Boolean);
    const preview = link(r, "preview") || (appIsLinks ? (get(r, "app").match(/https?:\/\/\S+/)?.[0] ?? "") : "");
    const urlIds = [preview, link(r, "tracking"), link(r, "android"), link(r, "ios"), link(r, "app"), get(r, "app"), get(r, "name"), ...altStores(r)].map(idsFromUrl);
    const androidCol = get(r, "android").trim();
    const iosCol = get(r, "ios").trim();
    const androidPackage =
      urlIds.find((x) => x.androidPackage)?.androidPackage ??
      (/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+){1,}$/.test(androidCol) && !/^\d+(\.\d+)*$/.test(androidCol) ? androidCol : null) ??
      fromName.androidPackage;
    const iosAppId = urlIds.find((x) => x.iosAppId)?.iosAppId ?? iosCol.match(/^(?:id)?(\d{6,12})$/i)?.[1] ?? fromName.iosAppId;
    const geos = [...new Set([...geosFrom(get(r, "geo")), ...fromName.geos])];
    const platform = platformFrom(get(r, "platform")) ?? fromName.platform ?? (androidPackage && iosAppId ? "both" : androidPackage ? "android" : iosAppId ? "ios" : null);
    const currency = get(r, "currency").trim().slice(0, 8);
    const payoutRaw = get(r, "payout").trim();
    const payout = payoutRaw ? (currency && !payoutRaw.includes(currency) ? `${payoutRaw} ${currency}` : payoutRaw) : null;
    const offerId = get(r, "offerId").trim().slice(0, 60) || null;
    // First clean name from the name columns; failing that, any name at all; failing that, the store id.
    const appName = (named.find(looksLikeName) ?? named[0] ?? androidPackage ?? (iosAppId ? `App ${iosAppId}` : rawName.replace(/https?:\/\/\S+/g, "").trim()) ?? rawName).slice(0, 160);
    const key = offerId ?? `${appName}|${geos.join(",")}|${platform}|${payout}`;
    if (seen.has(key.toLowerCase())) {
      // The same offer twice: it counts as visible if any of its rows is.
      if (!hiddenRows.has(r)) {
        const first = offers.find((x) => (x.offerId ?? `${x.appName}|${x.geos.join(",")}|${x.platform}|${x.payout}`).toLowerCase() === key.toLowerCase());
        if (first?.hidden) delete first.hidden;
      }
      continue;
    }
    seen.add(key.toLowerCase());
    offers.push({
      id: `o${offers.length}`,
      offerId,
      name: rawName.trim(),
      appName,
      geos,
      platform,
      androidPackage,
      iosAppId,
      previewUrl: /^https?:\/\//i.test(preview) ? preview : null,
      payout,
      model: get(r, "model").trim() || null,
      cap: get(r, "cap").trim() || null,
      kpi: get(r, "kpi").trim() || null,
      status: statusText.slice(0, 30) || null,
      ...(hiddenRows.has(r) ? { hidden: true } : {}),
      // Read from every cell of the row: KPI notes are often long and spread over several columns.
      attribution: (() => {
        const found = new Set(detectAttribution((grid[r] ?? []).map((c) => c?.text ?? "").join(" | ")));
        const v = get(r, "vtaFlag"), c = get(r, "ctvFlag");
        if (yes(v)) found.add("VTA").add("CTA");
        if (no(v)) {
          found.delete("VTA");
          found.add("CTA");
        }
        if (yes(c)) found.add("CTV");
        if (no(c)) found.delete("CTV");
        return (["CTA", "VTA", "CTV"] as const).filter((k) => found.has(k));
      })(),
      mmp: cleanMmp(get(r, "mmp")) ?? mmpFromText((grid[r] ?? []).map((c) => `${c?.text ?? ""} ${c?.link ?? ""}`).join(" ")),
      extra: {
        ...Object.fromEntries(others.map(([c, h]) => [h, (grid[r]?.[c]?.text ?? "").trim()]).filter(([, v]) => v)),
        // A geo written as cities or notes is kept word for word next to the countries read from it.
        ...(get(r, "geo").trim() && !/^[A-Z]{2}([\s,/|;]+[A-Z]{2})*$/.test(get(r, "geo").trim()) ? { "Geo as written": get(r, "geo").trim() } : {}),
      },
      // A "Description" column is only a category when it is short.
      category: get(r, "category").trim().length <= 40 ? get(r, "category").trim() || null : null,
    });
  }
  if (!offers.length) throw new Error(skipped ? "Every offer in the sheet is marked paused or inactive." : "The sheet has a header row but no offers under it.");
  return { sheet, sheets, offers, found: [...map.keys()].map((k) => LABEL[k]), skipped };
}

/** Cells copied from Google Sheets or Excel arrive as tab-separated text. */
export function offersFromPaste(text: string, includePaused = false): OfferSheet {
  return offersFromGrid(loadCsv(text), "Pasted cells", ["Pasted cells"], includePaused);
}

export { toIso };
