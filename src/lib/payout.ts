/**
 * Reads an agency's free-text payout into something that can be compared.
 * Only a single dollar amount is comparable; a tiered, per-geo or non-dollar payout
 * is kept as text and never ranked, so the comparison cannot mislead.
 */
export type Payout =
  | { kind: "usd"; usd: number; assumed: boolean }
  | { kind: "tiered"; min: number; max: number }
  | { kind: "foreign"; currency: string }
  | { kind: "none" };

const FOREIGN = /(?<![a-z])(inr|uah|eur|gbp|rub|brl|mxn|idr|php|thb|vnd|try|egp|ngn|pkr|kzt|aed|sar|cny|rmb|jpy|krw|cop|ars|clp|pen|zar|uzs|kgs|tjs|azn|gel|byn|mdl|amd|bdt|lkr|npr|myr|sgd|aud|cad|nzd|chf|pln|czk|huf|ron|bgn|rsd|kes|ghs|tzs|ugx|xof|xaf|mad|dzd|iqd|jod|kwd|qar|omr|bhd|ils|twd|hkd|cop|uyu|bob|pyg|dop|crc|gtq)(?![a-z])|[€£₹₽₴₺₦]/i;

export function parsePayout(raw: string | null | undefined): Payout {
  const t = (raw ?? "").trim();
  if (!t || /^(null|tbu|tbd|n\/?a|-+|#|—)$/i.test(t)) return { kind: "none" };
  const foreign = t.match(FOREIGN);
  if (foreign && !/\$|\busd\b/i.test(t)) return { kind: "foreign", currency: foreign[0].toUpperCase() };
  // Event names such as se_cdc_signed_view_5000 carry digits that are not money.
  const text = t.replace(/\S*_\S*/g, " ");
  const nums = [...text.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => parseFloat(m[1].replace(",", ".")));
  if (!nums.length) return { kind: "none" };
  const distinct = [...new Set(nums)];
  if (distinct.length > 1) return { kind: "tiered", min: Math.min(...distinct), max: Math.max(...distinct) };
  const assumed = !/\$|\busd\b/i.test(t);
  // A bare figure in the hundreds is a local-currency amount, not dollars.
  if (assumed && distinct[0] >= 500) return { kind: "foreign", currency: "local currency" };
  return { kind: "usd", usd: distinct[0], assumed };
}

/** "Install" payouts are priced very differently from event payouts, so the two are never put side by side. */
export const modelKind = (model: string | null | undefined, name = ""): "Install" | "Event" =>
  /\b(cpi|install|ni)\b/i.test(`${model ?? ""} ${name}`) ? "Install" : "Event";

export const fmtUsd = (n: number) => `$${n >= 10 ? n.toFixed(n % 1 ? 1 : 0) : n.toFixed(2).replace(/\.?0+$/, "")}`;
