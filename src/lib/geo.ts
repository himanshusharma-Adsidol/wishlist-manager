/** Geo helpers shared by the parser and the UI. Codes are ISO 3166 alpha-2, plus UK (alias of GB) and WW (worldwide). */
const ISO =
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FR GA GB GD GE GH GI GM GN GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KM KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NZ OM PA PE PG PH PK PL PR PS PT PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS SV SY SZ TD TG TH TJ TL TM TN TO TR TT TW TZ UA UG US UY UZ VA VC VE VN YE ZA ZM ZW";
export const GEO_CODES = new Set([...ISO.split(" "), "UK", "WW", "EU"]);

const display = new Intl.DisplayNames(["en"], { type: "region" });
const NAME_FIX: Record<string, string> = { UK: "United Kingdom", WW: "Worldwide", AE: "UAE", US: "United States", EU: "European Union", TR: "Turkey", HK: "Hong Kong", MO: "Macau", KR: "South Korea", RU: "Russia" };

export function countryName(code: string): string {
  if (NAME_FIX[code]) return NAME_FIX[code];
  try {
    return display.of(code === "UK" ? "GB" : code) ?? code;
  } catch {
    return code;
  }
}

/** lower-cased country name / alias -> code */
const NAME_TO_CODE = new Map<string, string>();
for (const c of ISO.split(" ")) {
  const n = display.of(c);
  if (n) NAME_TO_CODE.set(n.toLowerCase(), c === "GB" ? "UK" : c);
}
const ALIASES: Record<string, string> = {
  usa: "US", "u.s.": "US", "u.s.a.": "US", america: "US", "united states of america": "US",
  uk: "UK", "u.k.": "UK", britain: "UK", "great britain": "UK", england: "UK",
  uae: "AE", "u.a.e.": "AE", emirates: "AE", ksa: "SA", saudi: "SA", korea: "KR", "south korea": "KR",
  russia: "RU", turkey: "TR", "türkiye": "TR", turkiye: "TR", vietnam: "VN", "viet nam": "VN",
  brasil: "BR", holland: "NL", "czech republic": "CZ", "hong kong": "HK", taiwan: "TW", macau: "MO",
  worldwide: "WW", global: "WW", "world wide": "WW", ww: "WW", "all geos": "WW", "all countries": "WW", row: "WW",
};
for (const [k, v] of Object.entries(ALIASES)) NAME_TO_CODE.set(k, v);

/** Returns the geo code for a token that is, in full, a country code or country name. */
export function geoFromToken(token: string): string | null {
  const t = token.trim();
  if (!t) return null;
  if (/^[A-Z]{2}$/.test(t) && GEO_CODES.has(t)) return t === "GB" ? "UK" : t;
  return NAME_TO_CODE.get(t.toLowerCase()) ?? null;
}

export function normaliseGeo(code: string): string | null {
  const c = code.trim().toUpperCase();
  if (c === "GB") return "UK";
  return GEO_CODES.has(c) ? c : null;
}
