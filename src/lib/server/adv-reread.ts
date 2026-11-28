import "server-only";
import type { Grid } from "../excel";
import { offersFromGrid } from "../offer-sheet";
import type { AdvOffer } from "../types";

/** What was uploaded, kept so the list can be read again with newer reading rules. */
export interface RawSheet {
  /** Rows of [text, link] cells. */
  rows: [string, string][][];
  sheet: string;
  includePaused: boolean;
  /** Offers left out in the preview, by row key. */
  removed: string[];
  /** App names changed by hand in the preview, by row key. */
  renamed: Record<string, string>;
  /** Rows (0-based) the sheet's owner had hidden or filtered out. */
  hidden?: number[];
}

export const rowKey = (o: Pick<AdvOffer, "offerId" | "name" | "geos">) => (o.offerId ? `id:${o.offerId}` : `n:${o.name}|${o.geos.join(",")}`).toLowerCase();

/** Reads an uploaded sheet again with today's rules, keeping the choices made in the preview. */
export function rereadSheet(raw: RawSheet): AdvOffer[] {
  const grid: Grid = raw.rows.map((r) => r.map(([text, link]) => ({ text: text ?? "", link: link ?? "", date: null })));
  if (raw.hidden?.length) grid.hidden = raw.hidden;
  const fresh = offersFromGrid(grid, raw.sheet, [raw.sheet], raw.includePaused).offers;
  const removed = new Set(raw.removed);
  return fresh
    .filter((o) => !removed.has(rowKey(o)))
    .map((o, i) => ({ ...o, id: `o${i}`, ...(raw.renamed[rowKey(o)] ? { appName: raw.renamed[rowKey(o)], nameLocked: true } : {}) }));
}
