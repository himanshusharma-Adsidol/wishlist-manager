import "server-only";
import { loadCsv } from "../excel";
import { normName } from "../keys";
import { offersFromGrid } from "../offer-sheet";
import type { AdvOffer } from "../types";
import { refreshOffers } from "./adv-names";

export interface RecheckResult {
  offers: AdvOffer[];
  /** Offers in the sheet's hidden or filtered rows. */
  hidden: number;
  /** Offers that were visible in the panel's list but hidden in the sheet. */
  newlyHidden: number;
  /** Offers that were marked hidden but the sheet shows again. */
  unhidden: number;
  /** Offers whose status the agency changed in the sheet (for instance Active to Pause). */
  statusChanged: number;
  /** Offers newly found missing from the sheet; they are kept but marked removed (never shown as live). */
  newlyRemoved: number;
  /** Offers in the sheet that the list did not have; they are added. */
  added: number;
  /** Offers the agency renamed or re-geo'd in the sheet: the list's copy is updated, not duplicated. */
  renamed: number;
  /** Offers in the list that the sheet no longer has; they are kept, marked removed and reported. */
  missingFromSheet: string[];
  rows: number;
}

const overlap = (a: string[], b: string[]) => !a.length || !b.length || a.some((g) => b.includes(g));

/** The same offer written differently in the sheet now: same name, or same store app in an overlapping geo. */
function sameOffer(s: AdvOffer, f: AdvOffer) {
  if (!overlap(s.geos, f.geos)) return false;
  if (normName(s.name) && normName(s.name) === normName(f.name)) return true;
  if (normName(s.appName) && normName(s.appName) === normName(f.appName)) return true;
  return (!!s.androidPackage && s.androidPackage === f.androidPackage) || (!!s.iosAppId && s.iosAppId === f.iosAppId);
}

/** What identifies an offer row: the agency's offer id, else its name, geos and payout text. */
const keyOf = (o: AdvOffer) => (o.offerId ? `id:${o.offerId}` : `n:${o.name}|${o.geos.join(",")}|${(o.payout ?? "").replace(/\s+/g, " ").trim()}`).toLowerCase();

/**
 * Compares a list with its sheet as it is now. Nothing is deleted and nothing is duplicated:
 * rows are matched one to one, offers the sheet hides are marked Hidden, offers the agency only
 * renamed or re-priced are updated in place, statuses follow the sheet, offers the list lacked are
 * added, and offers the sheet dropped are kept but marked removed (never shown as live).
 */
export async function recheckList(stored: AdvOffer[], csv: string, hidden: number[] | null): Promise<RecheckResult> {
  const grid = loadCsv(csv);
  grid.hidden = hidden ?? [];
  const fresh = offersFromGrid(grid, "Google Sheet", ["Google Sheet"], true).offers;

  // Pass 1: identical rows, matched one to one (rows that look alike are paired in order).
  const queue = new Map<string, AdvOffer[]>();
  for (const f of fresh) (queue.get(keyOf(f)) ?? queue.set(keyOf(f), []).get(keyOf(f))!).push(f);
  let newlyHidden = 0, unhidden = 0, statusChanged = 0;
  const matched = new Set<AdvOffer>();
  // The sheet is the truth for whether an offer is on offer: its status, its hidden mark and its terms are
  // taken from the row as it is now (names, icons and ids stay as the list has them).
  const current = (o: AdvOffer, f: AdvOffer): AdvOffer => {
    const { hidden: _h, removed: _r, ...rest } = o;
    void _h;
    void _r;
    const hid = hidden === null ? !!o.hidden : !!f.hidden;
    if ((o.status ?? "") !== (f.status ?? "")) statusChanged++;
    if (hid && !o.hidden) newlyHidden++;
    if (!hid && o.hidden) unhidden++;
    return { ...rest, status: f.status, extra: f.extra, kpi: f.kpi, cap: f.cap, ...(hid ? { hidden: true } : {}) };
  };
  const pass1 = stored.map((o): { o: AdvOffer; ok: boolean } => {
    const f = queue.get(keyOf(o))?.shift();
    if (!f) return { o, ok: false };
    matched.add(f);
    return { o: current(o, f), ok: true };
  });

  // Pass 2: pair what the agency only renamed or re-priced; add what is new; report what is gone.
  const left = fresh.filter((f) => !matched.has(f));
  const used = new Set<AdvOffer>();
  const changed: AdvOffer[] = [];
  const gone: string[] = [];
  let newlyRemoved = 0;
  const out = pass1.map(({ o, ok }) => {
    if (ok) return o;
    const f = left.find((x) => !used.has(x) && normName(x.name) === normName(o.name) && overlap(o.geos, x.geos)) ?? left.find((x) => !used.has(x) && sameOffer(o, x));
    if (!f) {
      // Kept for the record, but marked: an offer the agency took out of its sheet is not on offer.
      gone.push(o.name);
      if (!o.removed) newlyRemoved++;
      return { ...o, removed: true };
    }
    used.add(f);
    const next: AdvOffer = { ...f, id: o.id, ...(o.nameLocked ? { appName: o.appName, nameLocked: true } : {}) };
    changed.push(next);
    return next;
  });
  const nextId = Math.max(-1, ...stored.map((o) => Number(/^o(\d+)$/.exec(o.id)?.[1] ?? -1))) + 1;
  const added = left.filter((f) => !used.has(f)).map((f, i) => ({ ...f, id: `o${nextId + i}` }));

  // Store names, icons and developers for everything that is new or rewritten.
  const toEnrich = [...changed, ...added];
  const enriched = toEnrich.length ? await refreshOffers(toEnrich) : [];
  const byId = new Map(enriched.map((o) => [o.id, o]));
  const merged = [...out, ...added].map((o) => byId.get(o.id) ?? o);

  // Safety net: no offer id may appear twice, and nothing may be lost or invented.
  if (new Set(merged.map((o) => o.id)).size !== merged.length || merged.length !== stored.length + added.length) throw new Error("The check would have duplicated or lost offers, so nothing was written.");
  return {
    offers: merged,
    hidden: merged.filter((o) => o.hidden).length,
    newlyHidden,
    unhidden,
    statusChanged,
    newlyRemoved,
    added: added.length,
    renamed: changed.length,
    missingFromSheet: gone,
    rows: fresh.length,
  };
}
