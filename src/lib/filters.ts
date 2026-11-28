import { addDays } from "./format";
import type { Offer, Platform, Upload } from "./types";

export type RangePreset = "7d" | "14d" | "30d" | "all" | "custom";

export interface Filters {
  range: RangePreset;
  from: string | null;
  to: string | null;
  geos: string[];
  verticals: string[];
  publishers: string[];
  platform: "all" | Platform;
}

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined) =>
  (one(v) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function parseFilters(sp: Params): Filters {
  const r = one(sp.range);
  const from = one(sp.from);
  const to = one(sp.to);
  let range: RangePreset = r === "7d" || r === "14d" || r === "30d" ? r : "all";
  if (isDate(from) || isDate(to)) range = "custom";
  const p = one(sp.platform);
  return {
    range,
    from: isDate(from) ? from : null,
    to: isDate(to) ? to : null,
    geos: list(sp.geo),
    verticals: list(sp.vertical),
    publishers: list(sp.publisher),
    platform: p === "ios" || p === "android" || p === "both" ? p : "all",
  };
}

export interface DateSpan {
  from: string;
  to: string;
}

/** Presets are relative to the end of the data (latest lastRequested), not wall-clock today. */
export function resolveSpan(f: Filters, dataStart: string, dataEnd: string): DateSpan {
  if (f.range === "7d") return { from: addDays(dataEnd, -6), to: dataEnd };
  if (f.range === "14d") return { from: addDays(dataEnd, -13), to: dataEnd };
  if (f.range === "30d") return { from: addDays(dataEnd, -29), to: dataEnd };
  if (f.range === "custom") return { from: f.from ?? dataStart, to: f.to ?? dataEnd };
  return { from: dataStart, to: dataEnd };
}

export function dataBounds(offers: Offer[]): { start: string; end: string } {
  let start = "9999-12-31";
  let end = "0000-01-01";
  for (const o of offers) {
    if (o.firstRequested < start) start = o.firstRequested;
    if (o.lastRequested > end) end = o.lastRequested;
  }
  return { start, end };
}

export function filterOffers(offers: Offer[], f: Filters, span: DateSpan): Offer[] {
  const geoSet = new Set(f.geos);
  const vSet = new Set(f.verticals);
  const pSet = new Set(f.publishers);
  return offers.filter((o) => {
    // [firstRequested, lastRequested] overlaps [from, to]
    if (o.firstRequested > span.to || o.lastRequested < span.from) return false;
    if (geoSet.size && !o.geos.some((g) => geoSet.has(g))) return false;
    if (vSet.size && !vSet.has(o.vertical)) return false;
    if (pSet.size && !o.publishers.some((p) => pSet.has(p))) return false;
    if (f.platform !== "all" && o.platform !== f.platform) return false;
    return true;
  });
}

export function filterUploads(uploads: Upload[], f: Filters, span: DateSpan): Upload[] {
  const pSet = new Set(f.publishers);
  return uploads.filter(
    (u) => u.date >= span.from && u.date <= span.to && (!pSet.size || pSet.has(u.publisher)),
  );
}

export function hasActiveFilters(f: Filters): boolean {
  return (
    f.range !== "all" ||
    f.geos.length > 0 ||
    f.verticals.length > 0 ||
    f.publishers.length > 0 ||
    f.platform !== "all"
  );
}
