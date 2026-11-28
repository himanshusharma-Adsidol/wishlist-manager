/** Name normalisation and offer identity, shared by parser, merge and UI. */
export function normName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
/** "Fetch: Earn Rewards Every Day" -> "fetch" (the brand part before a tagline). */
export function shortName(s: string): string {
  // "MSport -Sports Betting" and "MSport - Sports Betting" both give "msport".
  return normName(s.split(/\s[-–—|]|[:(]/)[0] ?? s);
}
export function playUrl(pkg: string) {
  return `https://play.google.com/store/apps/details?id=${pkg}`;
}
export function appleUrl(id: string, country = "us") {
  return `https://apps.apple.com/${country}/app/id${id}`;
}

const LOOKALIKE: Record<string, string> = { а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x", і: "i", ј: "j", ѕ: "s", ԁ: "d", А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X", І: "I", ο: "o", α: "a", ι: "i", Ι: "I", Ο: "O", ν: "v" };
/**
 * A name as it should be looked up in the stores: invisible characters removed, look-alike
 * letters from other alphabets swapped for Latin ones inside Latin words, and agency notes
 * dropped ("Bajaj Finserv RT", "Flexsalary(UA & RT", "Hyper:Play ... -17").
 */
export function lookupName(raw: string): string {
  let s = raw.replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "");
  s = s.replace(/\S+/g, (w) => (/[A-Za-z]/.test(w) ? w.replace(/[а-яА-ЯіјѕԁІοαιΙΟν]/g, (c) => LOOKALIKE[c] ?? c) : w));
  const NOTE = /\b(ua|rt|rmkt|retarget\w*|remarket\w*|cpi|cpa|cps|ftd|kyc|ios|android|aos|new|test|inflr|ctv)\b/i;
  s = s.replace(/\s*\(([^)]*)\)?\s*$/, (m, inner: string) => (NOTE.test(inner) ? "" : m));
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/\s*[-–]\s*\d{1,2}\+?\s*$/, "")
      .replace(/\s+\d{1,2}\+\s*$/, "")
      .replace(/\s*[-–|/]?\s*\b(ua\s*[&+/]\s*rt|ua|rt|rmkt|cpi|cpa|ios|android|aos)\s*$/i, "");
  }
  return s.replace(/\s+/g, " ").trim() || raw.trim();
}
