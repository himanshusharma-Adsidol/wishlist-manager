/**
 * Reads a wishlist spreadsheet in the browser. Two layouts are understood:
 *  - a publisher's own list: one app per row (name, geo, links, ...)
 *  - a combined sheet with a "Requested by (Publisher)" column and dates,
 *    like the ones exported from this panel, where one row can carry
 *    several publishers.
 * Columns are found by their header text, so the order does not matter.
 */
export interface SheetRow {
  name: string;
  geos: string;
  platform: string;
  android: string;
  ios: string;
  vertical: string;
  publishers: string[];
  /** Last (or only) date for the row, YYYY-MM-DD. */
  date: string | null;
  firstDate: string | null;
}
export interface SheetResult {
  sheet: string;
  sheets: string[];
  rows: SheetRow[];
  found: string[];
  hasPublisher: boolean;
  hasDate: boolean;
}

type Key = "name" | "geo" | "country" | "platform" | "android" | "ios" | "link" | "vertical" | "publisher" | "date" | "first";
const HEADERS: [Key, RegExp][] = [
  ["first", /first\s*(requested|seen|date)/i],
  ["date", /last\s*(requested|seen|date)|^date$|requested\s*on|^day$/i],
  ["publisher", /requested\s*by|^publishers?$|partner|^source$|affiliate/i],
  ["android", /\baos\b|android|google\s*play|play\s*store|\bgp\b|package|bundle/i],
  ["ios", /\bios\b|apple|app\s*store|itunes/i],
  ["platform", /^platforms?$|^os$|device/i],
  ["geo", /^geo|^geos|geo\(s\)|^cc$|country\s*code/i],
  ["country", /countr|region|market|location/i],
  ["vertical", /vertical|categor/i],
  ["link", /link|url|preview|store/i],
  ["name", /app\s*name|^app$|^apps$|offer|campaign|^name$|title|product|advertiser/i],
];
const LABEL: Record<Key, string> = {
  name: "App", geo: "Geo", country: "Country", platform: "Platform", android: "Android link", ios: "iOS link",
  link: "Store link", vertical: "Vertical", publisher: "Publisher", date: "Date", first: "First date",
};

const pad = (n: number) => String(n).padStart(2, "0");
export function toIso(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // day first, as written in India and Europe
  if (m && +m[2] <= 12) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return null;
}
/** Splits "A, B (x, y), C" on commas that are not inside brackets. */
function splitNames(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";" || ch === "\n") && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  // Placeholders used when a wishlist came without a publisher name, kept consistent with the imported history.
  const tidy = (x: string) => {
    if (!x.startsWith("(")) return x;
    if (/^\(screenshot/i.test(x)) return "Unnamed (screenshot)";
    if (/^\((publisher )?not named\)$/i.test(x)) return "Unnamed (publisher not named)";
    return `Unnamed ${x}`;
  };
  return [...new Set(out.map((x) => tidy(x.trim())).filter((x) => x.length > 1 && x.length <= 80))];
}

export interface Cell {
  text: string;
  link: string;
  date: string | null;
}
/** Rows of cells. `hidden` lists the row numbers (0-based) the sheet's owner hid or filtered out. */
export type Grid = (Cell | undefined)[][] & { hidden?: number[] };

const colIndex = (ref: string) => {
  let n = 0;
  for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
const xml = (s: string) => new DOMParser().parseFromString(s, "application/xml");
const kids = (el: Element | Document, tag: string) => Array.from(el.getElementsByTagName(tag));

/** Minimal .xlsx reader: values, hyperlinks and dates. No formulas or macros are ever run. */
async function loadXlsx(buf: ArrayBuffer): Promise<{ sheets: string[]; grid: (name: string) => Grid }> {
  const { unzipSync, strFromU8 } = await import("fflate");
  let total = 0;
  const files = unzipSync(new Uint8Array(buf), {
    filter: (f) => {
      total += f.originalSize;
      if (total > 120_000_000) throw new Error("That file is too large to read.");
      return /\.(xml|rels)$/.test(f.name);
    },
  });
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "");
  const rels = (path: string) => {
    const m = new Map<string, string>();
    kids(xml(read(path) || "<x/>"), "Relationship").forEach((r) => m.set(r.getAttribute("Id") ?? "", r.getAttribute("Target") ?? ""));
    return m;
  };
  const wbRels = rels("xl/_rels/workbook.xml.rels");
  const sheetPath = new Map<string, string>();
  kids(xml(read("xl/workbook.xml")), "sheet").forEach((sh) => {
    const target = wbRels.get(sh.getAttribute("r:id") ?? "") ?? "";
    sheetPath.set(sh.getAttribute("name") ?? "", "xl/" + target.replace(/^\/?(xl\/)?/, ""));
  });
  if (!sheetPath.size) throw new Error("That file is not a readable Excel workbook.");
  const shared = kids(xml(read("xl/sharedStrings.xml") || "<x/>"), "si").map((si) => kids(si, "t").map((t) => t.textContent ?? "").join(""));
  // which cell styles are dates
  const styles = xml(read("xl/styles.xml") || "<x/>");
  const custom = new Map<string, string>();
  kids(styles, "numFmt").forEach((f) => custom.set(f.getAttribute("numFmtId") ?? "", f.getAttribute("formatCode") ?? ""));
  const xfs = styles.getElementsByTagName("cellXfs")[0];
  const dateStyle = (xfs ? kids(xfs, "xf") : []).map((xf) => {
    const id = Number(xf.getAttribute("numFmtId"));
    const code = (custom.get(String(id)) ?? "").replace(/"[^"]*"|\[[^\]]*\]/g, "");
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymd]/i.test(code);
  });
  const serial = (n: number) => (n > 20000 && n < 80000 ? new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10) : null);

  return {
    sheets: [...sheetPath.keys()],
    grid: (name) => {
      const path = sheetPath.get(name) ?? "";
      const doc = xml(read(path));
      const linkRels = rels(path.replace(/([^/]+)$/, "_rels/$1.rels"));
      const links = new Map<string, string>();
      kids(doc, "hyperlink").forEach((h) => links.set(h.getAttribute("ref") ?? "", linkRels.get(h.getAttribute("r:id") ?? "") ?? ""));
      const grid: Grid = [];
      kids(doc, "row").forEach((row, i) => {
        const r = Number(row.getAttribute("r") ?? i + 1) - 1;
        if (r > 6000) return;
        if (row.getAttribute("hidden") === "1" || row.getAttribute("hidden") === "true") (grid.hidden ??= []).push(r);
        const out: (Cell | undefined)[] = (grid[r] = []);
        kids(row, "c").forEach((c) => {
          const ref = c.getAttribute("r") ?? "";
          const t = c.getAttribute("t");
          const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
          let text = t === "s" ? (shared[Number(v)] ?? "") : t === "inlineStr" ? kids(c, "t").map((x) => x.textContent ?? "").join("") : v;
          let date: string | null = null;
          if ((!t || t === "n") && v && dateStyle[Number(c.getAttribute("s"))]) {
            date = serial(Number(v));
            if (date) text = date;
          }
          out[colIndex(ref)] = { text: text.trim(), link: links.get(ref) ?? "", date };
        });
      });
      return grid;
    },
  };
}

export function loadCsv(textIn: string): Grid {
  const grid: Grid = [];
  let row: (Cell | undefined)[] = [], cur = "", q = false;
  const push = () => {
    row.push({ text: cur.trim(), link: "", date: null });
    cur = "";
  };
  const text = textIn.replace(/^\ufeff/, "");
  const sep = (text.split("\n")[0].match(/;/g)?.length ?? 0) > (text.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : text.includes("\t") && !text.split("\n")[0].includes(",") ? "\t" : ",";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) push();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      push();
      grid.push(row);
      row = [];
    } else cur += ch;
  }
  if (cur || row.length) { push(); grid.push(row); }
  return grid;
}

/** Opens an .xlsx or .csv file and returns one sheet as a grid of cells. */
export async function loadGrid(file: File, wanted?: string, prefer?: RegExp): Promise<{ sheets: string[]; sheet: string; grid: Grid }> {
  if (file.size > 15_000_000) throw new Error("That file is larger than 15 MB.");
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return { sheets: [file.name], sheet: file.name, grid: loadCsv(await file.text()) };
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Use an .xlsx or .csv file. Older .xls files need to be saved as .xlsx first.");
  const wb = await loadXlsx(await file.arrayBuffer());
  const sheet = wanted && wb.sheets.includes(wanted) ? wanted : ((prefer && wb.sheets.find((n) => prefer.test(n))) ?? wb.sheets[0]);
  return { sheets: wb.sheets, sheet, grid: wb.grid(sheet) };
}

export async function readSheet(file: File, wanted?: string): Promise<SheetResult> {
  const { sheets, sheet, grid } = await loadGrid(file, wanted, /all\s*offers/i);

  const lastRow = grid.length - 1;
  const text = (r: number, c: number) => grid[r]?.[c]?.text ?? "";
  const cols = Math.min(60, Math.max(0, ...grid.slice(0, 40).map((r) => r?.length ?? 0)));

  // The header is the row, among the first 20, that matches the most known column names.
  let headRow = -1, best = 0, map = new Map<Key, number>();
  for (let r = 0; r <= Math.min(lastRow, 20); r++) {
    const m = new Map<Key, number>();
    for (let c = 0; c < cols; c++) {
      const h = text(r, c);
      if (!h || h.length > 60) continue;
      const hit = HEADERS.find(([k, re]) => re.test(h) && !m.has(k));
      if (hit) m.set(hit[0], c);
    }
    if (m.has("name") && m.size > best) {
      best = m.size;
      headRow = r;
      map = m;
    }
  }
  if (headRow < 0) throw new Error("No column for the app name was found. The sheet needs a header row with a column such as App, App Name or Offer.");

  const get = (r: number, k: Key) => (map.has(k) ? text(r, map.get(k)!) : "");
  const link = (r: number, k: Key) => {
    if (!map.has(k)) return "";
    const x = grid[r]?.[map.get(k)!];
    const target = x?.link ?? "";
    const shown = x?.text ?? "";
    return /^https?:\/\//i.test(target) ? target : /^https?:\/\/|^[a-z0-9_]+(\.[a-z0-9_]+){2,}$|^\d{8,11}$/i.test(shown) ? shown : "";
  };
  const dateOf = (r: number, k: Key) => {
    const x = map.has(k) ? grid[r]?.[map.get(k)!] : undefined;
    return x ? (x.date ?? toIso(x.text)) : null;
  };
  const rows: SheetRow[] = [];
  for (let r = headRow + 1; r <= lastRow && rows.length < 5000; r++) {
    const name = get(r, "name");
    if (!name) continue;
    const generic = link(r, "link");
    const android = link(r, "android") || (/play\.google/i.test(generic) ? generic : "");
    const ios = link(r, "ios") || (/apple\.com/i.test(generic) ? generic : "");
    rows.push({
      name: name.slice(0, 200),
      geos: (get(r, "geo") || get(r, "country")).slice(0, 600),
      platform: get(r, "platform").slice(0, 60),
      android: android.slice(0, 500),
      ios: ios.slice(0, 500),
      vertical: get(r, "vertical").slice(0, 60),
      publishers: splitNames(get(r, "publisher")),
      date: dateOf(r, "date"),
      firstDate: dateOf(r, "first"),
    });
  }
  if (!rows.length) throw new Error("The sheet has a header row but no apps under it.");
  return {
    sheet,
    sheets,
    rows,
    found: [...map.keys()].map((k) => LABEL[k]),
    hasPublisher: rows.some((x) => x.publishers.length > 0),
    hasDate: rows.some((x) => x.date),
  };
}
