/**
 * Whether an advertiser offer can run now, read from the free text agencies write in a
 * status column ("Active", "🟠Pause", "Not active", "💰Budget Over", "Setting up"...).
 *  - paused: stopped for now
 *  - upcoming: not started yet (pipeline, setting up, coming in a later month)
 *  - live: everything else, including "Limited CAP" or "Low budget", which still run
 */
export type OfferState = "live" | "paused" | "upcoming" | "hidden";
const PAUSED_WORDS = /(^|[^a-z])(pause[ds]?|freeze|frozen|stop|stopp?ed|suspend(ed)?|inactive|de-?activated|not\s*(active|live|running|available)|off|closed|disabled|ended|expired|archived|on\s*hold|hold|budget\s*(over|exhausted|finished|ended|out)|no\s*budget|out\s*of\s*budget|cap\s*reached|capped\s*out|no)($|[^a-z])/i;
const UPCOMING_WORDS = /(up\s*-?\s*coming|coming\s*soon|pipeline|setting\s*up|set\s*up|will\s*(go\s*)?live|relaunch|pending|planned|not\s*started|onboarding|awaiting|soon)/i;
export function stateOf(status: string | null | undefined): OfferState {
  const t = (status ?? "").trim();
  if (!t) return "live";
  if (PAUSED_WORDS.test(t)) return "paused";
  if (UPCOMING_WORDS.test(t)) return "upcoming";
  return "live";
}
/** An offer's state from its status, or from a "Budget"/"State" column when there is no status. */
export function offerState(o: { status: string | null; extra?: Record<string, string>; hidden?: boolean; removed?: boolean }): OfferState {
  // A row the agency hid in, or took out of, its own sheet is not on offer, whatever its status says.
  if (o.hidden || o.removed) return "hidden";
  if (o.status?.trim()) return stateOf(o.status);
  const k = Object.keys(o.extra ?? {}).find((x) => /^(budget|state|offer\s*status|campaign\s*status)$/i.test(x));
  return k ? stateOf(o.extra![k]) : "live";
}
export const isPaused = (status: string | null | undefined) => stateOf(status) !== "live";

/** Attribution types an offer accepts: click-through, view-through, connected TV. */
export const ATTRIBUTION = ["CTA", "VTA", "CTV"] as const;
export type Attribution = (typeof ATTRIBUTION)[number];
export const ATTRIBUTION_LABEL: Record<Attribution, string> = { CTA: "CTA · click-through", VTA: "VTA · view-through", CTV: "CTV · connected TV" };

const TERMS: Record<Attribution, RegExp> = {
  CTA: /\bCTA\b|click[\s-]?through/gi,
  VTA: /\bVTA\b|view[\s-]?through/gi,
  CTV: /\bCTV\b|connected[\s-]?tv|smart[\s-]?tv/gi,
};
const NEG_BEFORE = /\b(no|not|without|excl\w*|except|disallow\w*|disabled?)\s*[:\-]?\s*$/i;
const NEG_AFTER = /^\s*[(\-–:]?\s*(is\s+|are\s+)?(disabled|not\s+(allowed|accepted|taken|paid|payable|supported)|prohibited|forbidden|off\b|blocked|isn'?t|aren'?t|no\b)/i;

/**
 * Reads which attribution types an offer accepts from the free text in the
 * agency's sheet: "CTA 7d only", "VTA 24h", while "NO VTA" or "VTA is
 * disabled" count as not accepted. An offer that rules out view-through and
 * names nothing else is a click-through offer.
 */
export function detectAttribution(text: string): Attribution[] {
  const t = text.replace(/\s+/g, " ");
  const yes = new Set<Attribution>();
  const no = new Set<Attribution>();
  for (const k of ATTRIBUTION) {
    for (const m of t.matchAll(TERMS[k])) {
      const i = m.index ?? 0;
      const negated = NEG_BEFORE.test(t.slice(Math.max(0, i - 24), i)) || NEG_AFTER.test(t.slice(i + m[0].length, i + m[0].length + 40));
      (negated ? no : yes).add(k);
    }
  }
  if (!yes.size && no.has("VTA")) yes.add("CTA");
  return ATTRIBUTION.filter((k) => yes.has(k));
}

/** MMPs always offered in the filter; any other MMP found in the lists is added after them. */
export const MMPS = ["AppsFlyer", "Adjust", "Singular", "Branch", "API"] as const;
const MMP_NAMES: [RegExp, string][] = [
  [/apps?\s*f?ly?er|\baf\b|af_prt|appsflyer\.com/i, "AppsFlyer"],
  [/\badjust\b|adjust\.(com|io)/i, "Adjust"],
  [/singular|sng\.link/i, "Singular"],
  [/\bbranch\b|\.app\.link|bnc\.lt/i, "Branch"],
  [/app\s*metrica|appmetrica|yandex\s*metrica/i, "AppMetrica"],
  [/kochava/i, "Kochava"],
  [/tenjin/i, "Tenjin"],
  [/airbridge/i, "Airbridge"],
  [/\b(api|s2s|server[\s-]?to[\s-]?server|postback|internal\s*tracking|own\s*tracking)\b/i, "API"],
];
/** The MMP named in a cell ("AppsFlyer", "AF", "S2S API"...), or null. */
export function mmpOf(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  return MMP_NAMES.find(([re]) => re.test(t))?.[1] ?? null;
}
/** Words agencies write in an MMP cell when they have not decided or do not know: not an MMP. */
const NO_MMP = /^(mmp|tbd|tba|tbc|n\/?a|na|none|nil|unknown|-+|\?+|not\s*(stated|specified|available|decided|sure)|being\s*clarified|to\s*be\s*(confirmed|clarified|decided|shared|discussed)|clarif\w*|pending)$/i;
/** An MMP cell made tidy: spelling variants become the real name ("Appslyer" is AppsFlyer), placeholders become nothing. */
export function cleanMmp(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  if (!t || NO_MMP.test(t)) return null;
  return mmpOf(t) ?? t.slice(0, 30);
}
/** Tracking links give the MMP away when there is no MMP column. */
export function mmpFromLinks(text: string): string | null {
  if (/appsflyer\.com|onelink\.me/i.test(text)) return "AppsFlyer";
  if (/adjust\.(com|io)|adj\.st/i.test(text)) return "Adjust";
  if (/sng\.link|singular\.net/i.test(text)) return "Singular";
  if (/\.app\.link|bnc\.lt|branch\.io/i.test(text)) return "Branch";
  if (/appmetrica|redirect\.appmetrica/i.test(text)) return "AppMetrica";
  return null;
}

/**
 * MMP read from free text (KPI notes, event names, caps) when there is no MMP column:
 * AppsFlyer event names start with "af_" (af_purchase, af_first_order, af_prt=...).
 */
export function mmpFromText(text: string): string | null {
  if (/(^|[^a-z0-9])af_[a-z]/i.test(text)) return "AppsFlyer";
  return mmpFromLinks(text);
}

const CYR: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
/** Russian, Ukrainian etc. written in Latin letters, so "Срочноденьги" can be compared with "Srochnodengi". */
export const latin = (s: string) => s.toLowerCase().replace(/[а-яё]/g, (c) => CYR[c] ?? c);
/** True when a name is mostly in a non-Latin script (Cyrillic, Arabic, Thai...). */
export const nonLatin = (s: string) => {
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length > 0 && letters.replace(/[A-Za-z\u00C0-\u024F]/g, "").length / letters.length > 0.5;
};
const GENERIC = new Set(["app", "apps", "the", "and", "for", "new", "test", "rmkt", "rtg", "retargeting", "remarketing", "ua", "rt", "inflr", "influencer", "cpa", "cpi", "cps", "cpl", "ftd", "kyc", "ios", "android", "aos", "web", "h5", "offer", "campaign", "mobile", "online", "inapp", "in", "pj", "pf", "ctv", "rest", "of", "id", "app"]);
const fold = (s: string) =>
  latin(s)
    .replace(/[ðđ]/g, "d")
    .replace(/þ/g, "th")
    .replace(/[øœ]/g, "o")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/ł/g, "l")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
const words = (s: string) => {
  // Short brand codes ("XM", "OK") count when written in capitals.
  const caps = new Set((s.match(/\b[A-Z0-9]{2}\b/g) ?? []).map((w) => w.toLowerCase()));
  return fold(s)
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w: string) => !GENERIC.has(w) && (w.length >= 3 || caps.has(w)));
};
const squash = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** Same word allowing a typo: "Klaar"/"Klar", "Toonibet"/"ToonieBet", "YouHolder"/"YouHodler". */
const close = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && distance(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1));

/**
 * Does a store listing belong to the offer an agency named? True when a meaningful word of
 * one appears in the other, allowing typos and accents ("AZTECA" and "Banco Azteca",
 * "Lodur" and "Löður"), or when the agency's name has nothing to compare.
 */
export function namesAgree(offerName: string, listingName: string, developer?: string | null): boolean {
  const a = words(offerName);
  if (!a.length) return true;
  const target = `${listingName} ${developer ?? ""}`;
  const b = words(target);
  const flat = squash(target);
  const aFlat = squash(offerName);
  if (a.some((w) => flat.includes(w))) return true;
  if (b.some((w) => w.length >= 4 && aFlat.includes(w))) return true;
  if (a.some((x) => b.some((y) => close(x, y)))) return true;
  // The whole name written as one word: "Coinswitch" / "CoinSwitch", "YouHolder" / "YouHodler"
  const joined = a.join("");
  if (joined.length >= 6 && b.some((y) => close(joined, y))) return true;
  // A listing in another alphabet cannot be compared word by word; a translated name is not evidence of a wrong link.
  return nonLatin(listingName);
}
