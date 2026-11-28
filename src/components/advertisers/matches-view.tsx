"use client";
import { Fragment, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Flag } from "@/components/ui/flag";
import { fmtDate, fmtDateLong, fmtNum } from "@/lib/format";
import { cleanMmp, offerState } from "@/lib/offer-status";
import type { Match, PublisherAsk } from "@/lib/types";

const GEO = {
  same: { label: "Same geo", tone: "bg-accent text-accent-ink", title: "The advertiser runs it in a geo the publishers asked for" },
  other: { label: "Other geo", tone: "bg-subtle text-ink", title: "The advertiser runs it, but not in the geos the publishers asked for" },
  unknown: { label: "Geo not stated", tone: "bg-subtle text-muted", title: "The offer list does not say which geos" },
} as const;

function When({ p }: { p: PublisherAsk }) {
  return (
    <span className="num whitespace-nowrap" title={p.exact ? fmtDateLong(p.date) : `About ${fmtDateLong(p.date)}. The imported history has no per-publisher dates, so this is estimated from that publisher's wishlist messages.`}>
      {p.exact ? "" : "~"}
      {fmtDate(p.date)}
    </span>
  );
}

function csv(rows: Match[]) {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["Advertiser", "Offer ID", "Offer name", "App", "Advertiser geos", "Wishlist geos", "Geo", "Payout", "Model", "Publisher", "Last requested", "Date estimated", "Matched by"];
  const lines = rows.flatMap((m) =>
    m.publishers.map((p) =>
      [m.adv.advertiser, m.adv.offerId, m.adv.name, m.offer.appName, m.adv.geos.join(" "), m.offer.geos.join(" "), GEO[m.geo].label, m.adv.payout, m.adv.model, p.name, p.date, p.exact ? "no" : "yes", m.basis === "store" ? "Store id" : "App name"]
        .map(esc)
        .join(","),
    ),
  );
  return [head.join(","), ...lines].join("\n");
}

type SortKey = "offer" | "advertiser" | "publishers" | "last" | "payout";

export function MatchesView({ rows, byPublisher }: { rows: Match[]; byPublisher: boolean }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "publishers", dir: -1 });
  const [open, setOpen] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const SIZE = 40;

  const sorted = useMemo(() => {
    const pay = (m: Match) => parseFloat((m.adv.payout ?? "").replace(",", ".").replace(/[^\d.]/g, "")) || -1;
    const f: Record<SortKey, (a: Match, b: Match) => number> = {
      offer: (a, b) => a.offer.appName.localeCompare(b.offer.appName),
      advertiser: (a, b) => a.adv.advertiser.localeCompare(b.adv.advertiser),
      publishers: (a, b) => a.publishers.length - b.publishers.length,
      last: (a, b) => a.last.localeCompare(b.last),
      payout: (a, b) => pay(a) - pay(b),
    };
    return [...rows].sort((a, b) => f[sort.key](a, b) * sort.dir || b.last.localeCompare(a.last));
  }, [rows, sort]);

  const groups = useMemo(() => {
    if (!byPublisher) return [];
    const m = new Map<string, { m: Match; p: PublisherAsk }[]>();
    for (const x of rows) for (const p of x.publishers) m.set(p.name, [...(m.get(p.name) ?? []), { m: x, p }]);
    return [...m.entries()]
      .map(([name, items]) => ({ name, items: items.sort((a, b) => b.p.date.localeCompare(a.p.date)) }))
      .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
  }, [rows, byPublisher]);

  const download = () => {
    const url = URL.createObjectURL(new Blob(["﻿" + csv(sorted)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `matched-offers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pairs = rows.reduce((s, m) => s + m.publishers.length, 0);
  const toolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-3">
      <p className="text-[0.8125rem] text-muted">
        <span className="num font-medium text-ink">{fmtNum(rows.length)}</span> matched {rows.length === 1 ? "offer" : "offers"} ·{" "}
        <span className="num font-medium text-ink">{fmtNum(pairs)}</span> publisher {pairs === 1 ? "request" : "requests"}
      </p>
      <p className="hidden text-[0.75rem] text-muted lg:block">~ marks a date estimated from the imported history</p>
      <button onClick={download} disabled={!rows.length} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-ink/40 hover:bg-hover disabled:opacity-40">
        <Download size={14} /> Export CSV
      </button>
    </div>
  );
  const empty = (
    <div className="px-5 py-14 text-center">
      <p className="text-[0.8125rem] font-medium">No matches</p>
      <p className="mt-1 text-[0.75rem] text-muted">Upload an advertiser&apos;s offer list, or remove a filter. Matches appear as soon as an offer is something a publisher has asked for.</p>
    </div>
  );

  if (byPublisher) {
    return (
      <section className="rise rounded-card border border-line bg-surface">
        {toolbar}
        {!groups.length && <div className="border-t border-line">{empty}</div>}
        <div className="divide-y divide-line border-t border-line">
          {groups.map((g) => (
            <div key={g.name} className="px-5 py-4">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-[0.9375rem] font-semibold tracking-tight">{g.name}</p>
                <p className="text-[0.75rem] text-muted">
                  <span className="num font-medium text-ink">{g.items.length}</span> {g.items.length === 1 ? "offer" : "offers"} they asked for are available
                </p>
              </div>
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[46rem] table-fixed border-collapse text-[0.8125rem]">
                  <tbody>
                    {g.items.map(({ m, p }) => (
                      <tr key={`${m.adv.listId}/${m.adv.id}`} className="border-t border-line first:border-0">
                        <td className="h-11 w-[40%] pr-3">
                          <div className="flex items-center gap-2.5">
                            <AppIcon src={m.offer.iconUrl} name={m.offer.appName} size={26} />
                            <span className="truncate font-medium">{m.offer.appName}</span>
                          </div>
                        </td>
                        <td className="w-[16%] truncate px-3">{m.adv.advertiser}</td>
                        <td className="max-w-[14rem] truncate px-3" title={[m.adv.payout, m.adv.model].filter(Boolean).join(" · ")}>
                          <span className="num font-medium">{m.adv.payout ?? "—"}</span> {m.adv.model && <span className="text-[0.75rem] text-muted">{m.adv.model}</span>}
                        </td>
                        <td className="px-3">
                          <span title={GEO[m.geo].title} className={`whitespace-nowrap rounded-[4px] px-1.5 py-0.5 text-[0.6875rem] font-medium ${GEO[m.geo].tone}`}>{GEO[m.geo].label}</span>
                        </td>
                        <td className="pl-3 text-right text-[0.7812rem]">
                          <span className="text-muted">asked </span>
                          <When p={p} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const pages = Math.max(1, Math.ceil(sorted.length / SIZE));
  const cur = Math.min(page, pages - 1);
  const COLS: { key: SortKey | null; label: string; right?: boolean }[] = [
    { key: "offer", label: "Offer" },
    { key: "advertiser", label: "Advertiser" },
    { key: "payout", label: "Payout" },
    { key: null, label: "Geo" },
    { key: "publishers", label: "Publishers who asked" },
    { key: "last", label: "Last asked", right: true },
  ];
  return (
    <section className="rise rounded-card border border-line bg-surface">
      {toolbar}
      <div className="scroll-thin overflow-x-auto border-t border-line">
        <table className="w-full min-w-[60rem] border-collapse text-[0.8125rem]">
          <thead>
            <tr className="border-b border-line text-left">
              {COLS.map((c) => {
                const on = c.key && sort.key === c.key;
                return (
                  <th key={c.label} className={`h-9 whitespace-nowrap px-2.5 font-medium first:pl-5 last:pr-5 ${c.right ? "text-right" : ""}`}>
                    {c.key ? (
                      <button
                        onClick={() => {
                          setSort(on ? { key: c.key!, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key!, dir: c.key === "offer" || c.key === "advertiser" ? 1 : -1 });
                          setPage(0);
                        }}
                        className={`label-caps inline-flex items-center gap-1 hover:text-ink ${on ? "!text-ink" : ""}`}
                      >
                        {c.label}
                        {on ? sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} /> : <span className="w-[11px]" />}
                      </button>
                    ) : (
                      <span className="label-caps">{c.label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(cur * SIZE, cur * SIZE + SIZE).map((m) => {
              const key = `${m.adv.listId}/${m.adv.id}`;
              const isOpen = open === key;
              return (
                <Fragment key={key}>
                  <tr onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} className={`cursor-pointer border-b border-line align-top hover:bg-hover ${isOpen ? "bg-hover" : ""}`}>
                    <td className="px-2.5 py-3 pl-5">
                      <div className="flex items-center gap-3">
                        <AppIcon src={m.offer.iconUrl} name={m.offer.appName} size={32} />
                        <div className="min-w-0 leading-tight">
                          <div className="max-w-[14rem] truncate font-medium">
                            {m.offer.appName}
                            {offerState(m.adv) !== "live" && <span className="ml-2 rounded-[4px] bg-subtle px-1.5 py-px align-[1px] text-[0.625rem] font-semibold uppercase tracking-wide text-muted">{({ paused: "Paused", upcoming: "Upcoming", hidden: "Hidden" } as Record<string, string>)[offerState(m.adv)]}</span>}
                          </div>
                          <div className="max-w-[14rem] truncate text-[0.75rem] text-muted" title={m.adv.name}>
                            {[m.adv.offerId && `#${m.adv.offerId}`, m.adv.name].filter(Boolean).join(" · ")}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[9rem] truncate px-2.5 py-3">{m.adv.advertiser}</td>
                    <td className="max-w-[9rem] px-2.5 py-3" title={m.adv.payout ?? undefined}>
                      <span className="num block truncate font-medium">{m.adv.payout ?? "—"}</span>
                      {[m.adv.model, ...(m.adv.attribution ?? [])].filter(Boolean).length > 0 && (
                        <span className="block text-[0.75rem] text-muted">{[m.adv.model, ...(m.adv.attribution ?? [])].filter(Boolean).join(" · ")}</span>
                      )}
                    </td>
                    <td className="px-2.5 py-3">
                      <span title={GEO[m.geo].title} className={`whitespace-nowrap rounded-[4px] px-1.5 py-0.5 text-[0.6875rem] font-medium ${GEO[m.geo].tone}`}>{GEO[m.geo].label}</span>
                      <div className="mt-1.5 flex items-center gap-1">
                        {(m.geoOverlap.length ? m.geoOverlap : m.adv.geos).slice(0, 4).map((g) => (
                          <Flag key={g} code={g} size={11} />
                        ))}
                      </div>
                    </td>
                    <td className="px-2.5 py-3">
                      <ul className="space-y-1">
                        {m.publishers.slice(0, 3).map((p) => (
                          <li key={p.name} className="flex max-w-[16rem] items-baseline justify-between gap-3">
                            <span className="truncate">{p.name}</span>
                            <span className="text-[0.75rem] text-muted">
                              <When p={p} />
                            </span>
                          </li>
                        ))}
                        {m.publishers.length > 3 && <li className="text-[0.75rem] font-medium text-muted">+{m.publishers.length - 3} more</li>}
                      </ul>
                    </td>
                    <td className="px-2.5 py-3 pr-5 text-right text-[0.7812rem]">
                      <When p={m.publishers[0] ?? { name: "", date: m.last, exact: false }} />
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-line bg-page">
                      <td colSpan={COLS.length} className="px-5 py-4">
                        <div className="fade grid gap-x-10 gap-y-4 text-[0.8125rem] md:grid-cols-[1.3fr_1fr_1fr]">
                          <div>
                            <p className="label-caps mb-2">All {m.publishers.length} publishers who asked</p>
                            <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                              {m.publishers.map((p) => (
                                <li key={p.name} className="flex justify-between gap-3">
                                  <span className="truncate">{p.name}</span>
                                  <span className="text-muted">
                                    <When p={p} />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="label-caps mb-1.5">Advertiser runs it in</p>
                            <p className="flex flex-wrap gap-x-2.5 gap-y-1">
                              {m.adv.geos.length ? m.adv.geos.map((g) => (
                                <span key={g} className={`inline-flex items-center gap-1 ${m.geoOverlap.includes(g) ? "font-medium" : "text-muted"}`}>
                                  <Flag code={g} size={11} /> {g}
                                </span>
                              )) : <span className="text-muted">Not stated</span>}
                            </p>
                            <p className="label-caps mb-1.5 mt-3">Publishers asked for</p>
                            <p className="flex flex-wrap gap-x-2.5 gap-y-1">
                              {m.offer.geos.map((g) => (
                                <span key={g} className={`inline-flex items-center gap-1 ${m.geoOverlap.includes(g) ? "font-medium" : "text-muted"}`}>
                                  <Flag code={g} size={11} /> {g}
                                </span>
                              ))}
                            </p>
                            {m.adv.kpi && (
                              <>
                                <p className="label-caps mb-1.5 mt-3">KPI</p>
                                <p className="whitespace-pre-line break-words text-[0.8125rem] leading-relaxed">{m.adv.kpi}</p>
                              </>
                            )}
                          </div>
                          <div className="space-y-2">
                            <p>
                              <span className="label-caps block">Matched by</span>
                              {m.basis === "store" ? "Same store id (Play package or App Store id)" : "Same app name. Worth a quick check."}
                            </p>
                            <p>
                              <span className="label-caps block">Payout</span>
                              <span className="whitespace-pre-line break-words">{[m.adv.payout, m.adv.model].filter(Boolean).join(" · ") || "Not stated"}</span>
                            </p>
                            {Object.entries(m.adv.extra ?? {}).map(([k, v]) => (
                              <p key={k}>
                                <span className="label-caps block">{k}</span>
                                <span className="whitespace-pre-line break-words">{v}</span>
                              </p>
                            ))}
                            {cleanMmp(m.adv.mmp) && (
                              <p>
                                <span className="label-caps block">MMP</span>
                                {cleanMmp(m.adv.mmp)}
                              </p>
                            )}
                            {m.adv.cap && (
                              <p>
                                <span className="label-caps block">Daily cap</span>
                                <span className="whitespace-pre-line break-words">{m.adv.cap}</span>
                              </p>
                            )}
                            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                              {[
                                ["Preview", m.adv.previewUrl],
                                ["Play Store", m.offer.androidUrl],
                                ["App Store", m.offer.iosUrl],
                                ["LinkedIn", m.offer.linkedin],
                              ].map(([k, v]) =>
                                v ? (
                                  <a key={k} href={v} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                                    {k} <ArrowUpRight size={12} />
                                  </a>
                                ) : null,
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {!rows.length && empty}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between px-5 py-3 text-[0.8125rem] text-muted">
          <span className="num">
            {cur * SIZE + 1}–{Math.min(sorted.length, (cur + 1) * SIZE)} of {fmtNum(sorted.length)}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(cur - 1)} disabled={cur === 0} aria-label="Previous page" className="flex h-8 w-8 items-center justify-center rounded-ctl border border-line-strong hover:text-ink disabled:opacity-35">
              <ChevronLeft size={15} />
            </button>
            <span className="num px-2">
              {cur + 1} / {pages}
            </span>
            <button onClick={() => setPage(cur + 1)} disabled={cur >= pages - 1} aria-label="Next page" className="flex h-8 w-8 items-center justify-center rounded-ctl border border-line-strong hover:text-ink disabled:opacity-35">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
