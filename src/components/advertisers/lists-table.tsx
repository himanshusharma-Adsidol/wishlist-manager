"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fmtNum } from "@/lib/format";

export interface ListRow {
  id: string;
  advertiser: string;
  fileName: string | null;
  createdAt: string;
  active: boolean;
  postedBy: string;
  source: "excel" | "paste" | "gsheet";
  count: number;
  matches: number;
}
const SOURCE = { excel: "Excel / CSV", paste: "Pasted cells", gsheet: "Google Sheet" } as const;

export function ListsTable({ rows }: { rows: ListRow[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [refreshing, setRefreshing] = useState<{ id: string; done: number; total: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [check, setCheck] = useState<{ id: string; url: string; busy: boolean; result: string | null; error: string | null } | null>(null);

  /** Reads the list's Google Sheet again: statuses and hidden rows follow the sheet, missing offers are added, offers the sheet dropped are marked removed; nothing is deleted. */
  const runCheck = async () => {
    if (!check) return;
    setCheck({ ...check, busy: true, result: null, error: null });
    const res = await fetch(`/api/advertisers/lists/${check.id}/recheck`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: check.url }) }).catch(() => null);
    const j = (await res?.json().catch(() => ({}))) as { error?: string; hidden?: number; newlyHidden?: number; unhidden?: number; statusChanged?: number; newlyRemoved?: number; added?: number; missingCount?: number; missingFromSheet?: string[]; hiddenKnown?: boolean; rows?: number } | undefined;
    if (!res?.ok || !j) return setCheck((c) => (c ? { ...c, busy: false, error: j?.error ?? "The sheet could not be checked. Try again." } : c));
    const parts = [
      j.hiddenKnown ? `${j.hidden} offers are hidden in the sheet (shown under the Hidden filter)` : "The sheet's hidden rows could not be read, so no row was marked hidden",
      j.newlyHidden ? `${j.newlyHidden} newly marked hidden` : "",
      j.unhidden ? `${j.unhidden} shown again` : "",
      j.statusChanged ? `${j.statusChanged} statuses updated from the sheet` : "",
      j.added ? `${j.added} offers added that the list was missing` : "",
      j.missingCount ? `${j.missingCount} offers are no longer in the sheet (kept under Hidden, never shown as live): ${(j.missingFromSheet ?? []).slice(0, 6).join(", ")}${(j.missingCount ?? 0) > 6 ? "…" : ""}` : "",
    ].filter(Boolean);
    setCheck((c) => (c ? { ...c, busy: false, result: parts.join(" · ") + "." } : c));
    router.refresh();
  };

  /** Brings lists up to date with the store listings (real app names, icons) and the current reading rules. */
  const refresh = async (ids: string[]) => {
    setError(null);
    setNote(null);
    let fixed = 0, mismatched = 0;
    for (const id of ids) {
      let from: number | null = 0;
      while (from !== null) {
        setRefreshing({ id, done: from, total: rows.find((r) => r.id === id)?.count ?? 0 });
        const res: Response | null = await fetch(`/api/advertisers/lists/${id}/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from }) }).catch(() => null);
        if (!res?.ok) {
          setError("A list could not be refreshed. Try again.");
          from = null;
          break;
        }
        const j = (await res.json()) as { next: number | null; fixed: number; mismatched: number };
        fixed += j.fixed;
        mismatched += j.mismatched;
        from = j.next;
      }
    }
    setRefreshing(null);
    setNote(`${fixed} app names taken from the stores${mismatched ? ` · ${mismatched} offers whose store link opens a different app (marked “Link mismatch”, not used for matching)` : ""}.`);
    router.refresh();
  };
  const act = (fn: () => Promise<Response>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not work. Try again.");
      setConfirm(null);
      router.refresh();
    });

  if (!rows.length) {
    return (
      <div className="rise rounded-card border border-dashed border-line px-5 py-16 text-center">
        <p className="text-[0.875rem] font-medium">No offer lists yet</p>
        <p className="mt-1 text-[0.8125rem] text-muted">Use &ldquo;Upload offer list&rdquo; at the top right to add an advertiser&apos;s campaigns.</p>
      </div>
    );
  }
  return (
    <section className="rise scroll-thin overflow-x-auto rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <p className="min-w-0 flex-1 text-[0.8125rem] text-muted">
          {refreshing
            ? `Refreshing ${rows.find((r) => r.id === refreshing.id)?.advertiser ?? ""} · ${Math.min(refreshing.done + 30, refreshing.total)} of ${refreshing.total} offers…`
            : note ?? "Refresh takes each app's name and icon from its store listing and re-reads payout, status and MMP."}
        </p>
        <button
          onClick={() => refresh(rows.filter((r) => r.active).map((r) => r.id))}
          disabled={!!refreshing || pending}
          className="h-8 rounded-ctl bg-primary px-3 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-40"
        >
          Refresh all current lists
        </button>
      </div>
      {error && <p className="border-b border-line px-5 py-2 text-[0.8125rem] text-[#b42318]">{error}</p>}
      {check && (
        <div className="border-b border-line bg-page px-5 py-3">
          <p className="text-[0.8125rem] font-medium">Check {rows.find((r) => r.id === check.id)?.advertiser} against its Google Sheet</p>
          <p className="mt-0.5 text-[0.75rem] text-muted">Rows the sheet hides or filters out are kept here under the Hidden filter. Offers the list is missing are added. Nothing is deleted.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={check.url}
              onChange={(e) => setCheck({ ...check, url: e.target.value })}
              placeholder="https://docs.google.com/spreadsheets/d/…"
              aria-label="Google Sheet link"
              className="h-8 min-w-[18rem] flex-1 rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.8125rem] outline-none focus:border-ink"
            />
            <button onClick={runCheck} disabled={check.busy || !check.url.trim()} className="h-8 rounded-ctl bg-primary px-3 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-40">
              {check.busy ? "Checking…" : "Check sheet"}
            </button>
            <button onClick={() => setCheck(null)} className="h-8 rounded-ctl px-2.5 text-[0.8125rem] text-muted hover:bg-subtle hover:text-ink">
              Close
            </button>
          </div>
          {check.error && <p className="mt-2 text-[0.8125rem] text-[#b42318]">{check.error}</p>}
          {check.result && <p className="mt-2 text-[0.8125rem]">{check.result}</p>}
        </div>
      )}
      <table className="w-full min-w-[56rem] border-collapse text-[0.8125rem]">
        <thead>
          <tr className="border-b border-line text-left">
            {["Advertiser", "List", "Offers", "Matches", "Uploaded", "Status", ""].map((h, i) => (
              <th key={i} className="label-caps h-9 whitespace-nowrap px-3 font-medium first:pl-5 last:pr-5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} className={`border-b border-line last:border-0 hover:bg-hover ${l.active ? "" : "text-muted"}`}>
              <td className="h-12 px-3 pl-5 font-medium text-ink">
                <Link href={`/advertisers?advertiser=${encodeURIComponent(l.advertiser)}`} className="hover:underline">
                  {l.advertiser}
                </Link>
              </td>
              <td className="max-w-[16rem] px-3">
                <p className="truncate">{l.fileName ?? SOURCE[l.source]}</p>
                <p className="text-[0.6875rem] text-muted">
                  {SOURCE[l.source]} · {l.postedBy}
                </p>
              </td>
              <td className="num px-3">{fmtNum(l.count)}</td>
              <td className="px-3">
                {l.active && l.matches ? (
                  <Link href={`/matches?advertiser=${encodeURIComponent(l.advertiser)}`} className="num rounded-[4px] bg-accent px-1.5 py-0.5 text-[0.75rem] font-medium text-accent-ink hover:opacity-90">
                    {l.matches}
                  </Link>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td className="num whitespace-nowrap px-3 text-[0.75rem] text-muted" suppressHydrationWarning>
                {new Date(l.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </td>
              <td className="px-3">
                <span className={`rounded-[4px] px-1.5 py-0.5 text-[0.6875rem] font-medium ${l.active ? "bg-primary text-primary-fg" : "bg-subtle text-muted"}`}>{l.active ? "Current" : "Not used"}</span>
              </td>
              <td className="whitespace-nowrap px-3 pr-5 text-right">
                {confirm === l.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      onClick={() => act(() => fetch(`/api/advertisers/lists/${l.id}`, { method: "DELETE" }))}
                      disabled={pending}
                      className="h-7 rounded-ctl bg-primary px-2.5 text-[0.75rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-50"
                    >
                      {pending ? "Removing" : "Remove for good"}
                    </button>
                    <button onClick={() => setConfirm(null)} disabled={pending} className="h-7 rounded-ctl px-2 text-[0.75rem] text-muted hover:bg-subtle hover:text-ink">
                      Keep
                    </button>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <button
                      onClick={() => refresh([l.id])}
                      disabled={!!refreshing || pending}
                      className="h-7 rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.75rem] font-medium text-ink hover:border-ink/40 disabled:opacity-50"
                    >
                      {refreshing?.id === l.id ? "Refreshing…" : "Refresh"}
                    </button>
                    {l.source === "gsheet" && (
                      <button
                        onClick={() => setCheck({ id: l.id, url: /^https:\/\/docs\.google\.com\//.test(l.fileName ?? "") ? l.fileName! : "", busy: false, result: null, error: null })}
                        disabled={!!refreshing || pending}
                        className="h-7 rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.75rem] font-medium text-ink hover:border-ink/40 disabled:opacity-50"
                      >
                        Check sheet
                      </button>
                    )}
                    <button
                      onClick={() => act(() => fetch(`/api/advertisers/lists/${l.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: !l.active }) }))}
                      disabled={pending}
                      className="h-7 rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.75rem] font-medium text-ink hover:border-ink/40 disabled:opacity-50"
                    >
                      {l.active ? "Stop using" : "Use again"}
                    </button>
                    <button onClick={() => setConfirm(l.id)} className="h-7 rounded-ctl px-2 text-[0.75rem] text-muted hover:bg-subtle hover:text-ink">
                      Remove
                    </button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
