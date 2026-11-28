"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export interface SyncList {
  id: string;
  advertiser: string;
  /** The Google Sheet the list came from, or null for a list uploaded as a file. */
  url: string | null;
}
type Outcome = { advertiser: string; error?: string; statusChanged?: number; newlyHidden?: number; unhidden?: number; added?: number; newlyRemoved?: number };

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
function describe(o: Outcome) {
  const parts = [
    o.statusChanged ? `${plural(o.statusChanged, "status", "statuses")} updated` : "",
    o.newlyHidden ? `${o.newlyHidden} newly hidden` : "",
    o.unhidden ? `${o.unhidden} shown again` : "",
    o.added ? `${plural(o.added, "new offer")}` : "",
    o.newlyRemoved ? `${o.newlyRemoved} no longer in the sheet` : "",
  ].filter(Boolean);
  return parts.join(" · ");
}

/**
 * Checks every current list against its Google Sheet, one list at a time, so the panel shows what the
 * agencies' sheets say right now: statuses, hidden rows, new offers and offers taken out of the sheet.
 */
export function SyncSheets({ lists }: { lists: SyncList[] }) {
  const router = useRouter();
  const sheets = lists.filter((l) => l.url);
  const files = lists.filter((l) => !l.url);
  const [run, setRun] = useState<{ at: number; done: Outcome[]; busy: boolean } | null>(null);
  const [open, setOpen] = useState(false);

  const sync = async () => {
    setOpen(true);
    const done: Outcome[] = [];
    setRun({ at: 0, done, busy: true });
    for (const [i, l] of sheets.entries()) {
      setRun({ at: i, done: [...done], busy: true });
      const res = await fetch(`/api/advertisers/lists/${l.id}/recheck`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: l.url }) }).catch(() => null);
      const j = (await res?.json().catch(() => null)) as (Omit<Outcome, "advertiser"> & { error?: string }) | null;
      done.push(res?.ok && j ? { advertiser: l.advertiser, ...j, error: undefined } : { advertiser: l.advertiser, error: j?.error ?? "The sheet could not be read. Try again." });
    }
    setRun({ at: sheets.length, done: [...done], busy: false });
    router.refresh();
  };

  const changed = run?.done.filter((o) => !o.error && describe(o)) ?? [];
  const failed = run?.done.filter((o) => o.error) ?? [];
  const same = (run?.done.length ?? 0) - changed.length - failed.length;

  return (
    <div className="relative">
      <button
        onClick={() => (run?.busy ? setOpen(true) : sync())}
        disabled={!sheets.length}
        className="h-9 rounded-ctl border border-line-strong bg-surface px-3.5 text-[0.8125rem] font-medium hover:bg-subtle disabled:opacity-40"
        title="Read every advertiser's Google Sheet again and bring statuses, hidden rows and new offers up to date"
      >
        {run?.busy ? `Syncing ${Math.min(run.at + 1, sheets.length)} of ${sheets.length}…` : "Sync with sheets"}
      </button>
      {open && run && (
        <div role="status" className="absolute right-0 top-11 z-30 w-[26rem] max-w-[calc(100vw-2rem)] rounded-card border border-line bg-surface p-4 text-[0.8125rem] shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium">
              {run.busy
                ? `Reading ${sheets[run.at]?.advertiser ?? ""}'s sheet…`
                : failed.length
                  ? `Sync finished · ${plural(failed.length, "sheet")} could not be read`
                  : changed.length
                    ? `Sync finished · ${plural(changed.length, "list")} updated`
                    : "Everything was already in sync"}
            </p>
            {!run.busy && (
              <button onClick={() => setOpen(false)} className="-mr-1 -mt-0.5 rounded-ctl px-1.5 text-muted hover:bg-subtle hover:text-ink" aria-label="Close">
                ✕
              </button>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(run.done.length / Math.max(1, sheets.length)) * 100}%` }} />
          </div>
          <p className="mt-2 text-muted">
            {run.done.length} of {sheets.length} sheets checked{run.busy ? "" : same ? ` · ${same} already up to date` : ""}
          </p>
          {changed.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {changed.map((o) => (
                <li key={o.advertiser}>
                  <span className="font-medium">{o.advertiser}</span> <span className="text-muted">· {describe(o)}</span>
                </li>
              ))}
            </ul>
          )}
          {failed.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-[#b42318]">
              {failed.map((o) => (
                <li key={o.advertiser}>
                  <span className="font-medium">{o.advertiser}</span> · {o.error}
                </li>
              ))}
            </ul>
          )}
          {!run.busy && files.length > 0 && (
            <p className="mt-3 text-[0.75rem] text-muted">
              Not synced, uploaded as a file: {files.map((f) => f.advertiser).join(", ")}. Upload a new file to update them.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
