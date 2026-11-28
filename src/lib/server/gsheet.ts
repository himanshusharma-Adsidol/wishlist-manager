import "server-only";
import { loadCsv } from "../excel";

/**
 * Reads a Google Sheet as CSV, and works out which of its rows the owner has hidden or
 * filtered out (Google's CSV export includes them; the sheet's normal view does not).
 * Only Google's own addresses are ever requested, built from the sheet id and never from the
 * pasted URL itself, and only Google hosts are followed on redirect.
 */
export type SheetRead = { ok: true; text: string; hidden: number[] | null; gid: string } | { ok: false; error: string; status: number };

const GOOGLE_HOSTS = (h: string) => h === "docs.google.com" || h.endsWith(".googleusercontent.com");

async function getGoogle(target: string, accept: RegExp): Promise<string | null> {
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(target, { redirect: "manual", signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!res) return null;
    if (res.status >= 300 && res.status < 400) {
      const next = new URL(res.headers.get("location") ?? "", target);
      await res.body?.cancel().catch(() => {});
      if (next.hostname === "accounts.google.com" || next.protocol !== "https:" || !GOOGLE_HOSTS(next.hostname)) return null;
      target = next.href;
      continue;
    }
    if (res.ok && accept.test(res.headers.get("content-type") ?? "")) return await res.text();
    await res.body?.cancel().catch(() => {});
    return null;
  }
  return null;
}

/** Row numbers (0-based) the sheet's normal view shows; null when that view cannot be read. */
async function visibleRows(id: string, gid: string): Promise<Set<number> | null> {
  const html = await getGoogle(`https://docs.google.com/spreadsheets/d/${id}/htmlview/sheet?headers=true&gid=${gid}`, /html/i);
  if (!html) return null;
  const rows = new Set([...html.matchAll(/<th id="\d+R(\d+)"/g)].map((m) => Number(m[1])));
  // A real sheet view always shows its first row (the header); anything else is not trusted.
  return rows.has(0) ? rows : null;
}

const norm = (r: ({ text: string } | undefined)[]) =>
  r
    .slice(1, 5)
    .map((c) => c?.text ?? "")
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * Fallback for sheets whose normal view has no row numbers to read: Google's data feed leaves out
 * hidden and filtered rows, so the export's rows that are missing from it are the hidden ones.
 * The two are lined up in order; if they do not line up almost perfectly the result is not trusted.
 */
async function hiddenFromFeed(id: string, gid: string, csv: string): Promise<number[] | null> {
  const feed = await getGoogle(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=${gid}&headers=0`, /csv|text\/plain/i);
  if (!feed) return null;
  const all = loadCsv(csv);
  const vis = loadCsv(feed).filter((r) => r.some((c) => c?.text));
  let j = 1; // the header row is always shown and is formatted differently in the feed
  const hidden: number[] = [];
  for (let i = 1; i < all.length; i++) {
    const row = all[i] ?? [];
    if (!row.some((c) => c?.text)) continue;
    if (j < vis.length && norm(row) === norm(vis[j])) j++;
    else hidden.push(i);
  }
  // Every row of the feed must have been found in the export, in order.
  return j >= vis.length * 0.98 && j >= 2 ? hidden : null;
}

export async function readGoogleSheet(raw: string): Promise<SheetRead> {
  const published = raw.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/e\/(2PACX-[A-Za-z0-9_-]{20,200})/);
  const normal = raw.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,100})/);
  let gid = raw.match(/[#&?]gid=(\d{1,12})/)?.[1];
  if (!published && !normal) return { ok: false, status: 400, error: "That is not a Google Sheets link. It should start with docs.google.com/spreadsheets/d/…" };
  if (!published && !gid) {
    // No tab in the link: the first tab is meant. Its id is read from the sheet's own tab list.
    const page = await getGoogle(`https://docs.google.com/spreadsheets/d/${normal![1]}/htmlview`, /html/i);
    gid = page?.match(/[?&#]gid=(\d{1,12})/)?.[1];
  }
  const target = published
    ? `https://docs.google.com/spreadsheets/d/e/${published[1]}/pub?output=csv${gid ? `&gid=${gid}` : ""}`
    : `https://docs.google.com/spreadsheets/d/${normal![1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
  const text = await getGoogle(target, /csv|text\/plain/i);
  if (text === null) return { ok: false, status: 403, error: "That sheet is not shared publicly. In Google Sheets choose Share, then “Anyone with the link: Viewer”, or copy the cells and use Paste instead." };
  if (text.length > 12_000_000) return { ok: false, status: 400, error: "That sheet is larger than 12 MB." };

  let hidden: number[] | null = null;
  if (normal && !published && gid) {
    const visible = await visibleRows(normal[1], gid);
    if (visible) {
      const total = loadCsv(text).length;
      hidden = [];
      for (let i = 0; i < total; i++) if (!visible.has(i)) hidden.push(i);
    }
    if (hidden === null) hidden = await hiddenFromFeed(normal[1], gid, text);
  }
  return { ok: true, text, hidden, gid: gid ?? "" };
}
