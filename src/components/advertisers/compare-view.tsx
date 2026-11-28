"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Download, ExternalLink } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Flag } from "@/components/ui/flag";
import { fmtNum } from "@/lib/format";
import { fmtUsd } from "@/lib/payout";
import type { Entry, Group } from "@/lib/server/compare";

type SortKey = "gap" | "best" | "app" | "agencies";
const SIZE = 40;

function GeoChips({ geos }: { geos: string[] }) {
  return (
    <span className="inline-flex items-center gap-1">
      {geos.slice(0, 4).map((g) => (
        <Flag key={g} code={g} size={12} />
      ))}
      {geos.length > 4 && <span className="num text-[0.6875rem] text-muted">+{geos.length - 4}</span>}
    </span>
  );
}

function csv(groups: Group[]) {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["App", "Type", "Advertiser", "Payout (USD)", "Payout as written", "Geos", "Best", "Gap to best %"];
  const lines = groups.flatMap((g) => g.entries.map((e) => [g.app, g.kind, e.advertiser, e.usd, e.payout, e.geos.join(" "), e.best ? "yes" : "", e.best ? "" : Math.round(((g.best - e.usd!) / g.best) * 100)].map(esc).join(",")));
  return [head.join(","), ...lines].join("\n");
}

export function CompareView({ groups }: { groups: Group[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "gap", dir: -1 });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const sorted = useMemo(() => {
    const c: Record<SortKey, (a: Group, b: Group) => number> = {
      gap: (a, b) => a.gapPct - b.gapPct,
      best: (a, b) => a.best - b.best,
      app: (a, b) => a.app.localeCompare(b.app),
      agencies: (a, b) => a.advertisers - b.advertisers,
    };
    return [...groups].sort((a, b) => c[sort.key](a, b) * sort.dir || a.app.localeCompare(b.app));
  }, [groups, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / SIZE));
  const cur = Math.min(page, pages - 1);
  const download = () => {
    const url = URL.createObjectURL(new Blob(["﻿" + csv(sorted)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `payout-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const cols: { key: SortKey; label: string }[] = [
    { key: "app", label: "App" },
    { key: "best", label: "Best payout" },
    { key: "agencies", label: "Agencies" },
    { key: "gap", label: "Best vs lowest" },
  ];

  return (
    <section className="rise rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3">
        <p className="text-[0.8125rem] text-muted">
          <span className="num font-medium text-ink">{fmtNum(groups.length)}</span> {groups.length === 1 ? "app" : "apps"} compared
        </p>
        <div className="flex items-center gap-1.5 text-[0.75rem] text-muted">
          <span className="label-caps mr-1">Sort</span>
          {cols.map((c) => {
            const on = sort.key === c.key;
            return (
              <button
                key={c.key}
                onClick={() => {
                  setSort(on ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.key === "app" ? 1 : -1 });
                  setPage(0);
                }}
                className={`inline-flex h-7 items-center gap-1 rounded-ctl border px-2 font-medium ${on ? "border-ink bg-primary text-primary-fg" : "border-line-strong bg-surface text-ink hover:bg-hover"}`}
              >
                {c.label}
                {on && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
              </button>
            );
          })}
        </div>
        <button onClick={download} disabled={!groups.length} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-ink/40 hover:bg-hover disabled:opacity-40">
          <Download size={14} /> Export CSV
        </button>
      </div>

      {!groups.length ? (
        <p className="border-t border-line px-5 py-10 text-center text-[0.875rem] text-muted">No app is offered by two agencies with comparable dollar payouts under these filters.</p>
      ) : (
        <ul className="border-t border-line">
          {sorted.slice(cur * SIZE, cur * SIZE + SIZE).map((g) => {
            const isOpen = open === g.id;
            return (
              <li key={g.id} className="border-b border-line last:border-b-0">
                <button onClick={() => setOpen(isOpen ? null : g.id)} aria-expanded={isOpen} className={`flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-hover ${isOpen ? "bg-hover" : ""}`}>
                  <AppIcon src={g.iconUrl} name={g.app} size={36} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-[0.875rem] font-medium">
                      {g.app}
                      {g.kind === "Install" && <span className="ml-2 rounded-[4px] bg-subtle px-1.5 py-px align-[1px] text-[0.625rem] font-semibold uppercase tracking-wide text-muted">Install</span>}
                    </div>
                    <div className="truncate text-[0.75rem] text-muted">{g.category ?? "—"}</div>
                  </div>
                  <div className="hidden min-w-0 max-w-[26rem] flex-1 flex-wrap items-center gap-1.5 md:flex">
                    {g.entries.slice(0, 4).map((e) => (
                      <span key={e.key} className={`num inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[0.75rem] ${e.best ? "border-ink bg-primary font-medium text-primary-fg" : "border-line-strong text-ink"}`}>
                        {fmtUsd(e.usd!)}
                        <span className={e.best ? "opacity-80" : "text-muted"}>{e.advertiser}</span>
                      </span>
                    ))}
                    {g.entries.length > 4 && <span className="num text-[0.75rem] text-muted">+{g.entries.length - 4}</span>}
                  </div>
                  <div className="w-24 shrink-0 text-right leading-tight">
                    <div className="num text-[0.9375rem] font-medium">{fmtUsd(g.best)}</div>
                    <div className="text-[0.6875rem] text-muted">{g.advertisers} agencies</div>
                  </div>
                  <div className="w-20 shrink-0 text-right">
                    <span className={`num inline-block rounded-[6px] px-2 py-0.5 text-[0.8125rem] font-medium ${g.gapPct >= 20 ? "bg-accent text-accent-ink" : "bg-subtle text-ink"}`}>{g.gapPct < 1 ? "even" : `+${Math.round(g.gapPct)}%`}</span>
                  </div>
                  <ChevronDown size={15} className={`shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="fade border-t border-line bg-page px-5 py-4">
                    <div className="scroll-thin overflow-x-auto">
                      <table className="w-full min-w-[40rem] border-collapse text-[0.8125rem]">
                        <thead>
                          <tr className="text-left">
                            {["Agency", "Payout", "Geos", "Offer as written", "Model / KPI", ""].map((h) => (
                              <th key={h} className="label-caps h-8 pr-4 font-medium">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {g.entries.map((e) => (
                            <Row key={e.key} e={e} best={g.best} />
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <BriefCompare group={g} />
                    {g.other.length > 0 && (
                      <div className="mt-4 border-t border-line pt-3">
                        <p className="label-caps">Not ranked · read the payout yourself</p>
                        <ul className="mt-2 grid gap-x-8 gap-y-2.5 text-[0.8125rem] md:grid-cols-2">
                          {g.other.map((e) => (
                            <li key={e.key}>
                              <span className="font-medium">{e.advertiser}</span> <GeoChips geos={e.geos} />
                              <span className="mt-0.5 block whitespace-pre-line break-words text-muted">{e.payout}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[0.8125rem] text-muted">
          <span className="num">
            Page {cur + 1} of {pages}
          </span>
          <div className="flex gap-2">
            <button disabled={cur === 0} onClick={() => setPage(cur - 1)} className="h-8 rounded-ctl border border-line-strong px-3 font-medium text-ink hover:bg-hover disabled:opacity-40">
              Previous
            </button>
            <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="h-8 rounded-ctl border border-line-strong px-3 font-medium text-ink hover:bg-hover disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Row({ e, best }: { e: Entry; best: number }) {
  const behind = best - e.usd!;
  return (
    <tr className="border-t border-line align-top">
      <td className="max-w-[10rem] truncate py-2 pr-4 font-medium">
        {e.advertiser}
        {e.best && <span className="ml-2 rounded-[4px] bg-primary px-1.5 py-px align-[1px] text-[0.625rem] font-semibold uppercase tracking-wide text-primary-fg">Best</span>}
      </td>
      <td className="num whitespace-nowrap py-2 pr-4">
        <span className="font-medium">{fmtUsd(e.usd!)}</span>
        {e.po.kind === "usd" && e.po.assumed && (
          <span title="The sheet gives a bare number; it is read as dollars." className="ml-1.5 text-[0.6875rem] text-muted">
            assumed $
          </span>
        )}
        {!e.best && <span className="ml-1.5 text-[0.75rem] text-muted">−{fmtUsd(behind)}</span>}
      </td>
      <td className="py-2 pr-4">
        <GeoChips geos={e.geos} />
      </td>
      <td className="max-w-[16rem] truncate py-2 pr-4 text-muted" title={e.name}>
        {e.name}
      </td>
      <td className="max-w-[14rem] truncate py-2 pr-4 text-muted" title={[e.model, e.kpi].filter(Boolean).join(" · ")}>
        {[e.model, e.kpi].filter(Boolean).join(" · ") || "—"}
      </td>
      <td className="py-2 text-right">
        {e.previewUrl && (
          <a href={e.previewUrl} target="_blank" rel="noopener noreferrer" aria-label="Open preview link" className="inline-flex text-muted hover:text-ink">
            <ExternalLink size={14} />
          </a>
        )}
      </td>
    </tr>
  );
}

const norm = (v: string | undefined) => (v ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Two agencies' complete briefs in two equal columns, field by field, so everything can be read
 * and compared. Fields whose text differs are tinted. Any agency of the app can be put on either side.
 */
function BriefCompare({ group }: { group: Group }) {
  const all = useMemo(() => [...group.entries, ...group.other], [group]);
  const [pick, setPick] = useState<[string, string]>(() => {
    const first = group.entries[0];
    const other = [...group.entries].reverse().find((e) => e.advertiser !== first.advertiser) ?? group.entries[1] ?? first;
    return [first.key, other.key];
  });
  const left = all.find((e) => e.key === pick[0]) ?? all[0];
  const right = all.find((e) => e.key === pick[1]) ?? all[1] ?? all[0];
  const label = (e: Entry) => `${e.advertiser}${e.usd !== null ? ` · ${fmtUsd(e.usd)}` : ""} · ${e.geos.slice(0, 3).join(" ")}${e.geos.length > 3 ? "…" : ""}`;
  const fields = useMemo(() => {
    const keys: string[] = [];
    for (const e of [left, right]) for (const [k] of e.brief) if (!keys.includes(k)) keys.push(k);
    return keys;
  }, [left, right]);
  const val = (e: Entry, k: string) => e.brief.find(([x]) => x === k)?.[1];
  const select = (side: 0 | 1, value: string) => setPick((p) => (side === 0 ? [value, p[1]] : [p[0], value]));
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="label-caps">Full briefs side by side</p>
      <div className="mt-3 grid grid-cols-[9rem_1fr_1fr] gap-x-4 gap-y-0">
        <span />
        {[left, right].map((e, i) => (
          <div key={i} className="pb-2">
            <select
              aria-label={i === 0 ? "Left agency" : "Right agency"}
              value={e.key}
              onChange={(ev) => select(i as 0 | 1, ev.target.value)}
              className="h-9 w-full rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.8125rem] font-medium outline-none focus:border-ink"
            >
              {all.map((x) => (
                <option key={x.key} value={x.key}>
                  {label(x)}
                </option>
              ))}
            </select>
          </div>
        ))}
        {fields.map((k) => {
          const a = val(left, k);
          const b = val(right, k);
          const differs = norm(a) !== norm(b);
          const cell = (v: string | undefined) => (
            <div className={`whitespace-pre-line break-words border-t border-line px-3 py-2.5 text-[0.8125rem] leading-relaxed ${differs ? "bg-[#fff6d6]" : ""}`}>
              {v ? (/^https?:\/\/\S+$/.test(v) ? <a href={v} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-muted">{v}</a> : v) : <span className="text-muted">—</span>}
            </div>
          );
          return (
            <div key={k} className="contents">
              <div className="label-caps border-t border-line py-2.5 pr-2">{k}</div>
              {cell(a)}
              {cell(b)}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[0.75rem] text-muted">Highlighted rows differ between the two agencies. Pick any agency on either side.</p>
    </div>
  );
}
