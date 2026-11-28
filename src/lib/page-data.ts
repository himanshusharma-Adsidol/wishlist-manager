import "server-only";
import { getGeos, getOffers, getUploads } from "./data";
import { dataBounds, filterOffers, filterUploads, hasActiveFilters, parseFilters, resolveSpan } from "./filters";
import type { FilterOptions } from "@/components/overview/filter-bar";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Loads everything a filtered page needs: the data, the active filters and the filter-bar options. */
export async function loadFiltered(searchParams: SearchParams) {
  const sp = await searchParams;
  const [offers, uploads, geoTable] = await Promise.all([getOffers(), getUploads(), getGeos()]);
  const { start, end } = dataBounds(offers);
  const f = parseFilters(sp);
  const span = resolveSpan(f, start, end);
  const filtered = filterOffers(offers, f, span);
  const filteredUploads = filterUploads(uploads, f, span);

  // Each filter's counts come from the offers left by the other filters, so they always add up to what you would get.
  // Every value in the data stays listed (at 0 if need be), so a selected option never disappears.
  const countBy = (rows: typeof offers, pick: (x: (typeof offers)[number]) => string[]) => {
    const m = new Map<string, number>();
    offers.forEach((x) => pick(x).forEach((k) => m.set(k, m.get(k) ?? 0)));
    rows.forEach((x) => new Set(pick(x)).forEach((k) => m.set(k, (m.get(k) ?? 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const without = (patch: Partial<typeof f>) => filterOffers(offers, { ...f, ...patch }, span);
  const names = new Map(geoTable.map((g) => [g.code, g.country]));
  const options: FilterOptions = {
    geos: countBy(without({ geos: [] }), (x) => x.geos).map(([code, count]) => ({ code, country: names.get(code) ?? code, count })),
    verticals: countBy(without({ verticals: [] }), (x) => [x.vertical]).map(([name, count]) => ({ name, count })),
    publishers: countBy(without({ publishers: [] }), (x) => x.publishers).map(([name, count]) => ({ name, count })),
    dataStart: start,
    dataEnd: end,
  };
  const q = typeof sp.q === "string" ? sp.q : "";
  return { offers, uploads, geoTable, filtered, filteredUploads, f, span, options, end, q, active: hasActiveFilters(f) };
}
