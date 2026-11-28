import { geoFromToken } from "./geo";
import type { Platform } from "./types";

/** A wishlist line before any store lookup. */
export interface RawItem {
  raw: string;
  name: string;
  geos: string[];
  platform: Platform | null;
  androidPackage: string | null;
  iosAppId: string | null;
  iosCountry: string | null;
}

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
const PLAY_RE = /play\.google\.com\/store\/apps\/details\?(?:[^\s]*&)?id=([A-Za-z0-9._]+)/i;
const APPLE_RE = /(?:apps|itunes)\.apple\.com\/(?:([a-z]{2})\/)?[^\s]*?id(\d{5,})/i;
const BARE_PKG_RE = /\b((?:com|net|org|io|in|co|app|me|tv|id|ru|br|mx)\.[a-z0-9_]+(?:\.[a-z0-9_]+)+)\b/i;
const BULLET_RE = /^\s*(?:\(?\d{1,3}[.)\]:-]|[-*•·▪►➤✅✔☑️>]+)\s*/;
const IOS_WORD = /\b(?:ios|iphone|ipad|app ?store|apple)\b/i;
const AND_WORD = /\b(?:aos|android|gp|google ?play|play ?store|apk)\b/i;
const PLATFORM_WORDS = /\b(?:ios|iphone|ipad|app ?store|aos|android|gp|google ?play|play ?store|apk|both|only)\b/gi;
/** Lines that are chat, not offers. */
const NOISE_RE = /^(?:hi+|hello|hey|dear|thanks?|thank you|regards|best|please|pls|kindly|wish ?list|looking for|we (?:are|need|want)|need|requirement|any |do you|let me|here (?:is|are)|below|following|geo|geos|app|apps|offers?|campaigns?|name|platform)\b[^\n]{0,80}[:.!?]?$/i;
/** Two-letter words that are far more often part of an app name than a country when they trail it without a separator. */
const WEAK_TRAILING = new Set(["TV", "AI", "GO", "ME", "IO", "FM", "TO", "IS", "NO", "MY", "BY", "AT", "BE", "DO", "SO", "PM", "AM", "IT", "IN"]);

function splitGeoList(seg: string): string[] | null {
  const whole = geoFromToken(seg);
  if (whole) return [whole];
  const parts = seg.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return null;
  const codes = parts.map((p) => (/^[A-Z]{2}$/.test(p) ? geoFromToken(p) : null));
  return codes.every(Boolean) ? (codes as string[]) : null;
}

export function parseLine(line: string): RawItem | null {
  // Full-width punctuation from Chinese/Japanese keyboards ("Tonik，") and invisible characters.
  const raw = line
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "")
    .replace(/，/g, ",")
    .replace(/；/g, ";")
    .replace(/：/g, ":")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/\u3000/g, " ")
    .trim();
  let s = raw.replace(BULLET_RE, "");
  // "UA & RT", "UA/RT", "(UA)" next to RT/RMKT: user acquisition and retargeting, not Ukraine.
  if (/\b(rt|rmkt|retarget\w*|remarket\w*)\b/i.test(s)) s = s.replace(/\bUA\b/g, " ");
  let androidPackage: string | null = null;
  let iosAppId: string | null = null;
  let iosCountry: string | null = null;

  for (const u of s.match(URL_RE) ?? []) {
    const p = u.match(PLAY_RE);
    const a = u.match(APPLE_RE);
    if (p) androidPackage ??= p[1];
    if (a) {
      iosAppId ??= a[2];
      iosCountry ??= a[1] ?? null;
    }
  }
  s = s.replace(URL_RE, " ");
  if (!androidPackage) {
    // "com.betbus.sports", "gt.com.bi.zigi", "co.mona.android": a Play package, whatever it starts with
    // (three or more parts; two parts only with a usual first part like "com.").
    const b =
      s.match(/(?:^|[\s,;|(])([a-z][a-z0-9_]*(?:\.[a-z0-9_]+){2,})(?=$|[\s,;|)])/i) ??
      s.match(/(?:^|[\s,;|(])((?:com|net|org|io|in|co|app|me|tv|id|ru|br|mx)\.[a-z0-9_]{3,})(?=$|[\s,;|)])/i) ??
      s.match(BARE_PKG_RE);
    if (b) {
      androidPackage = b[1];
      s = s.replace(b[1], " ");
    }
  }
  // "id1182474649" or a bare 9–10 digit number ("bracco 6749654460"): an App Store id.
  const bareId = s.match(/\bid\s?(\d{8,11})\b/i) ?? s.match(/(?:^|[\s,;|(])(\d{9,10})(?=$|[\s,;|)\-])/);
  if (!iosAppId && bareId) {
    iosAppId = bareId[1];
    s = s.replace(bareId[0], " ");
  }
  // Agency tails glued to the name: "Casino dinero real-android-MX-Adjust-UA-209ehmlc-52" -> "Casino dinero real", Android, MX.
  const tail = s.match(/[-_](android|ios|aos|adjust|appsflyer|af|singular|branch|kochava|ua|rt|cpi|cpa)(?=[-_]|$)/i);
  if (tail?.index !== undefined) {
    const rest = s.slice(tail.index);
    for (const t of rest.split(/[-_]/)) if (/^[A-Z]{2}$/.test(t) && geoFromToken(t)) s += ` , ${t}`;
    if (/[-_](android|aos)\b/i.test(rest)) s += " android";
    if (/[-_]ios\b/i.test(rest)) s += " ios";
    s = s.slice(0, tail.index) + s.slice(tail.index + rest.length);
  }

  const ios = !!iosAppId || IOS_WORD.test(s);
  const and = !!androidPackage || AND_WORD.test(s);
  const platform: Platform | null = /\bboth\b/i.test(s) || (ios && and) ? "both" : ios ? "ios" : and ? "android" : null;
  s = s.replace(PLATFORM_WORDS, " ");

  // Split on separators, remember where each segment sits so the name keeps its own punctuation.
  const geos: string[] = [];
  const segs: { text: string; start: number; end: number; geo: boolean }[] = [];
  const sep = /[,;/|&+()\[\]\t:]|\s[-–—]+\s|\s+[-–—]+$|^[-–—]+\s+/g;
  let last = 0;
  const pushSeg = (a: number, b: number) => {
    const text = s.slice(a, b);
    if (!text.trim()) return;
    const list = splitGeoList(text.trim());
    if (list) geos.push(...list);
    segs.push({ text, start: a, end: b, geo: !!list });
  };
  for (let m = sep.exec(s); m; m = sep.exec(s)) {
    pushSeg(last, m.index);
    last = m.index + m[0].length;
  }
  pushSeg(last, s.length);

  const named = segs.filter((x) => !x.geo);
  let name = named.length ? s.slice(named[0].start, named[named.length - 1].end) : "";
  name = name.replace(/\s+/g, " ").replace(/^[\s\-–—:.,]+|[\s\-–—:.,]+$/g, "");

  // "Banco Azteca MX": codes trailing the name with no separator.
  if (!geos.length && name) {
    const words = name.split(" ");
    const tail: string[] = [];
    while (words.length > 1) {
      const w = words[words.length - 1];
      const g = /^[A-Z]{2}$/.test(w) && !WEAK_TRAILING.has(w) ? geoFromToken(w) : null;
      if (!g) break;
      tail.unshift(g);
      words.pop();
    }
    if (tail.length) {
      geos.push(...tail);
      name = words.join(" ");
    }
  }

  if (!name && !androidPackage && !iosAppId) return null;
  if (!androidPackage && !iosAppId && (NOISE_RE.test(raw) || name.length < 2 || !/[a-z0-9]/i.test(name))) return null;
  return { raw, name, geos: [...new Set(geos)], platform, androidPackage, iosAppId, iosCountry };
}

/**
 * Turns pasted wishlist text into one item per line. A line holding only
 * geos sets the geo for the lines that follow ("US:" headers). A line holding
 * only a store link comes out with an empty name; the lookup step decides
 * whether it belongs to the app named on the line above.
 */
export function parseWishlist(text: string): RawItem[] {
  const items: RawItem[] = [];
  let headerGeos: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const bare = line.trim().replace(BULLET_RE, "").replace(/[:\-–—\s]+$/, "");
    const asGeos = bare.split(/[,/&+\s]+/).filter(Boolean);
    const headerList = asGeos.length && asGeos.length <= 12 ? asGeos.map((t) => geoFromToken(t)) : [null];
    const wholeName = geoFromToken(bare);
    if (wholeName || headerList.every(Boolean)) {
      headerGeos = wholeName ? [wholeName] : [...new Set(headerList as string[])];
      continue;
    }
    const it = parseLine(line);
    if (!it) continue;
    if (!it.geos.length) it.geos = [...headerGeos];
    items.push(it);
  }
  return items;
}

/** One spreadsheet row, already split into columns. */
export interface RowInput {
  name?: unknown;
  geos?: unknown;
  platform?: unknown;
  android?: unknown;
  ios?: unknown;
}

/** Builds an item from spreadsheet columns. Unlike free text, nothing has to be guessed about what is a name and what is a geo. */
export function rawFromRow(row: RowInput): RawItem | null {
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = s(row.name, 200).replace(/\s+/g, " ");
  const android = s(row.android, 500);
  const ios = s(row.ios, 500);
  const platformText = s(row.platform, 60);
  if (!name) return null;

  const androidPackage = android.match(PLAY_RE)?.[1] ?? (/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+){2,}$/.test(android) ? android : null);
  const apple = ios.match(APPLE_RE);
  const iosAppId = apple?.[2] ?? ios.match(/^(?:id)?(\d{8,11})$/i)?.[1] ?? null;

  const geoText = s(row.geos, 600);
  const byPhrase = geoText.split(/[,;/|\n]+/).map((t) => geoFromToken(t)).filter((g): g is string => !!g);
  const byWord = geoText.split(/[,;/|\s]+/).map((t) => (/^[A-Za-z]{2}$/.test(t) ? geoFromToken(t.toUpperCase()) : null)).filter((g): g is string => !!g);
  const geos = [...new Set(byPhrase.length >= byWord.length ? byPhrase : byWord)];

  const isIos = !!iosAppId || IOS_WORD.test(platformText);
  const isAnd = !!androidPackage || AND_WORD.test(platformText);
  const platform: Platform | null = /both|\+|&|,/.test(platformText) && IOS_WORD.test(platformText) && AND_WORD.test(platformText) ? "both" : isIos && isAnd ? "both" : isIos ? "ios" : isAnd ? "android" : null;
  return { raw: name, name, geos, platform, androidPackage, iosAppId, iosCountry: apple?.[1] ?? null };
}
