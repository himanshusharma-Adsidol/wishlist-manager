import { addDays, daysBetween, fmtDate } from "./format";
import type { DateSpan, Filters } from "./filters";
import type { Geo, Offer, Upload } from "./types";

export interface DayPoint {
  date: string;
  label: string;
  offers: number;
  lines: number;
  uploads: number;
}

export interface Overview {
  total: number;
  activePublishers: number;
  geosCovered: number;
  hasWorldwide: boolean;
  multiPublisher: number;
  sparkTotal: number[];
  sparkPublishers: number[];
  sparkGeos: number[];
  series: DayPoint[];
  topGeos: { code: string; country: string; count: number }[];
  geoTotalDistinct: number;
  verticals: { name: string; count: number }[];
  topDemand: Offer[];
  publishers: { name: string; count: number; multi: number; activity: number[] }[];
  recentUploads: Upload[];
  uploadsInRange: number;
  linesInRange: number;
}

export function computeOverview(
  offers: Offer[],
  uploadsAll: Upload[],
  uploadsFiltered: Upload[],
  geoTable: Geo[],
  f: Filters,
  span: DateSpan,
): Overview {
  const pSel = new Set(f.publishers);
  const gSel = new Set(f.geos);
  const pubsOf = (o: Offer) => (pSel.size ? o.publishers.filter((p) => pSel.has(p)) : o.publishers);
  const geosOf = (o: Offer) => (gSel.size ? o.geos.filter((g) => gSel.has(g)) : o.geos);

  const days = Math.min(daysBetween(span.from, span.to) + 1, 400);
  const dates = Array.from({ length: Math.max(days, 1) }, (_, i) => addDays(span.from, i));
  const idx = new Map(dates.map((d, i) => [d, i]));

  const series: DayPoint[] = dates.map((d) => ({ date: d, label: fmtDate(d), offers: 0, lines: 0, uploads: 0 }));
  const newPubsByDay: Set<string>[] = dates.map(() => new Set());
  const newGeosByDay: Set<string>[] = dates.map(() => new Set());

  const publisherCounts = new Map<string, { count: number; multi: number; buckets: number[] }>();
  const BUCKETS = 14;
  const bucketOf = (d: string) =>
    Math.min(BUCKETS - 1, Math.max(0, Math.floor(((idx.get(d) ?? 0) / dates.length) * BUCKETS)));

  const geoCounts = new Map<string, number>();
  const vCounts = new Map<string, number>();
  const pubSet = new Set<string>();
  const geoSet = new Set<string>();
  let multi = 0;

  for (const o of offers) {
    const pubs = pubsOf(o);
    const geos = geosOf(o);
    pubs.forEach((p) => pubSet.add(p));
    geos.forEach((g) => geoSet.add(g));
    if (o.publisherCount >= 2) multi++;
    vCounts.set(o.vertical, (vCounts.get(o.vertical) ?? 0) + 1);
    geos.forEach((g) => geoCounts.set(g, (geoCounts.get(g) ?? 0) + 1));
    const i = idx.get(o.firstRequested);
    for (const p of pubs) {
      const e = publisherCounts.get(p) ?? { count: 0, multi: 0, buckets: new Array(BUCKETS).fill(0) };
      e.count++;
      if (o.publisherCount >= 2) e.multi++;
      e.buckets[bucketOf(o.firstRequested < span.from ? span.from : o.firstRequested)]++;
      publisherCounts.set(p, e);
    }
    if (i !== undefined) {
      series[i].offers++;
      pubs.forEach((p) => newPubsByDay[i].add(p));
      geos.forEach((g) => newGeosByDay[i].add(g));
    }
  }

  for (const u of uploadsFiltered) {
    const i = idx.get(u.date);
    if (i !== undefined) {
      series[i].lines += u.lines;
      series[i].uploads++;
    }
  }

  // Cumulative distinct sparkline series (first appearance within the range).
  const seenP = new Set<string>();
  const seenG = new Set<string>();
  const sparkPublishers: number[] = [];
  const sparkGeos: number[] = [];
  dates.forEach((_, i) => {
    newPubsByDay[i].forEach((p) => seenP.add(p));
    newGeosByDay[i].forEach((g) => seenG.add(g));
    sparkPublishers.push(seenP.size);
    sparkGeos.push(seenG.size);
  });

  const countryName = new Map(geoTable.map((g) => [g.code, g.country]));
  const geoRanked = [...geoCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const topDemand = [...offers]
    .sort(
      (a, b) =>
        b.publisherCount - a.publisherCount ||
        (a.lastRequested < b.lastRequested ? 1 : -1) ||
        a.appName.localeCompare(b.appName),
    )
    .slice(0, 8);

  const publishers = [...publisherCounts.entries()]
    .filter(([name]) => !name.startsWith("Unnamed"))
    .map(([name, e]) => ({ name, count: e.count, multi: e.multi, activity: e.buckets }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 7);

  const recentUploads = [...uploadsAll]
    .filter((u) => !pSel.size || pSel.has(u.publisher))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 6);

  const hasWorldwide = geoSet.has("WW");
  return {
    total: offers.length,
    activePublishers: pubSet.size,
    geosCovered: geoSet.size - (hasWorldwide ? 1 : 0),
    hasWorldwide,
    multiPublisher: multi,
    sparkTotal: series.map((s) => s.offers),
    sparkPublishers,
    sparkGeos,
    series,
    topGeos: geoRanked.slice(0, 8).map(([code, count]) => ({
      code,
      country: countryName.get(code) ?? code,
      count,
    })),
    geoTotalDistinct: geoRanked.length,
    verticals: [...vCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    topDemand,
    publishers,
    recentUploads,
    uploadsInRange: uploadsFiltered.length,
    linesInRange: uploadsFiltered.reduce((s, u) => s + u.lines, 0),
  };
}
