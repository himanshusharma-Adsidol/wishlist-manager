const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-14" -> "Nov 14" (locale independent, safe for SSR). */
export function fmtDate(d: string): string {
  const [, m, day] = d.split("-");
  return `${MONTHS[Number(m) - 1]} ${Number(day)}`;
}
export function fmtDateLong(d: string): string {
  return `${fmtDate(d)}, ${d.slice(0, 4)}`;
}
export function addDays(d: string, n: number): string {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
export function fmtNum(n: number): string {
  return n.toLocaleString("en-US");
}
export function pct(n: number, total: number): string {
  if (!total) return "0%";
  const v = (n / total) * 100;
  return `${v >= 10 ? Math.round(v) : v.toFixed(1)}%`;
}
