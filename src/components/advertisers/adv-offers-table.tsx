"use client";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Flag } from "@/components/ui/flag";
import { fmtDate, fmtNum } from "@/lib/format";
import { countryName } from "@/lib/geo";
import { offerState } from "@/lib/offer-status";
import { verticalFor } from "@/lib/classify";
import { normName } from "@/lib/keys";

/** The vertical shown under the app name: the sheet's own category, else one worked out from the store category and name. */
const verticalOf = (o: AdvOffer) => o.category || verticalFor(null, `${o.appName} ${o.name}`);
/** The agency's offer name only adds information when it is not just the app name again. */
const sameName = (agency: string, app: string) => {
  // Hidden when every word the agency wrote is already in the app name ("AZTECA" under "Banco Azteca");
  // shown when it adds something ("AZTECA RMKT", "INTER INFLR").
  const appWords = new Set(normName(app).split(" "));
  return normName(agency).split(" ").filter(Boolean).every((w) => appWords.has(w));
};
import type { AdvOffer, Match } from "@/lib/types";

export type AdvRow = AdvOffer & { advertiser: string; listId: string; listDate: string; match: Match | null };
type SortKey = "offer" | "advertiser" | "geos" | "payout" | "demand" | "added";
const PLATFORM = { both: "iOS + Android", ios: "iOS", android: "Android" } as const;
const num = (p: string | null) => {
  const v = parseFloat((p ?? "").replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(v) ? v : -1;
};
const cmp: Record<SortKey, (a: AdvRow, b: AdvRow) => number> = {
  offer: (a, b) => a.appName.localeCompare(b.appName),
  advertiser: (a, b) => a.advertiser.localeCompare(b.advertiser),
  geos: (a, b) => (a.geos[0] ?? "zz").localeCompare(b.geos[0] ?? "zz"),
  payout: (a, b) => num(a.payout) - num(b.payout),
  demand: (a, b) => (a.match?.publishers.length ?? 0) - (b.match?.publishers.length ?? 0),
  added: (a, b) => a.listDate.localeCompare(b.listDate),
};
const COLS: { key: SortKey; label: string; right?: boolean }[] = [
  { key: "offer", label: "Offer" },
  { key: "advertiser", label: "Advertiser" },
  { key: "geos", label: "Geos" },
  { key: "payout", label: "Payout" },
  { key: "demand", label: "Publisher demand" },
  { key: "added", label: "Added", right: true },
];

function csv(rows: AdvRow[]) {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["Advertiser", "Offer ID", "Offer name", "App", "Geos", "Platform", "MMP", "Attribution", "Payout", "Model", "Cap", "Category", "KPI", "Preview link", "Publishers asking", "Publisher names"];
  return [
    head.join(","),
    ...rows.map((o) =>
      [o.advertiser, o.offerId, o.name, o.appName, o.geos.join(" "), o.platform ? PLATFORM[o.platform] : "", o.mmp, (o.attribution ?? []).join(" "), o.payout, o.model, o.cap, o.category, o.kpi, o.previewUrl, o.match?.publishers.length ?? 0, o.match?.publishers.map((p) => p.name).join("; ")]
        .map(esc)
        .join(","),
    ),
  ].join("\n");
}

export function AdvOffersTable({ rows, total }: { rows: AdvRow[]; total: number }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "demand", dir: -1 });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const SIZE = 50;
  const sorted = useMemo(() => [...rows].sort((a, b) => cmp[sort.key](a, b) * sort.dir || a.appName.localeCompare(b.appName)), [rows, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / SIZE));
  const cur = Math.min(page, pages - 1);
  const download = () => {
    const url = URL.createObjectURL(new Blob(["﻿" + csv(sorted)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `advertiser-offers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rise rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3">
        <p className="text-[0.8125rem] text-muted">
          <span className="num font-medium text-ink">{fmtNum(rows.length)}</span> {rows.length === 1 ? "offer" : "offers"}
          {rows.length !== total && <> of <span className="num">{fmtNum(total)}</span></>}
        </p>
        <button onClick={download} disabled={!rows.length} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-ink/40 hover:bg-hover disabled:opacity-40">
          <Download size={14} /> Export CSV
        </button>
      </div>
      <div className="scroll-thin overflow-x-auto border-t border-line">
        <table className="w-full min-w-[56rem] border-collapse text-[0.8125rem]">
          <thead>
            <tr className="border-b border-line text-left">
              {COLS.map((c) => {
                const on = sort.key === c.key;
                return (
                  <th key={c.key} className={`h-9 whitespace-nowrap px-2.5 font-medium first:pl-5 last:pr-5 ${c.right ? "text-right" : ""}`}>
                    <button
                      onClick={() => {
                        setSort(on ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.key === "offer" || c.key === "advertiser" || c.key === "geos" ? 1 : -1 });
                        setPage(0);
                      }}
                      className={`label-caps inline-flex items-center gap-1 hover:text-ink ${on ? "!text-ink" : ""}`}
                    >
                      {c.label}
                      {on ? sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} /> : <span className="w-[11px]" />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(cur * SIZE, cur * SIZE + SIZE).map((o) => {
              const key = `${o.listId}/${o.id}`;
              const isOpen = open === key;
              const m = o.match;
              return (
                <Fragment key={key}>
                  <tr onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} className={`cursor-pointer border-b border-line hover:bg-hover ${isOpen ? "bg-hover" : ""}`}>
                    <td className="h-[3.25rem] px-2.5 pl-5">
                      <div className="flex items-center gap-3">
                        <AppIcon src={o.iconUrl ?? m?.offer.iconUrl ?? null} name={o.appName} size={32} />
                        <div className="min-w-0 leading-tight">
                          <div className="max-w-[26rem] truncate font-medium">
                            {o.appName}
                            {sameName(o.name, o.appName) ? null : <span className="ml-1.5 font-normal text-muted" title="The offer as the agency wrote it">· {o.name}</span>}
                            {o.linkMismatch && (
                              <span
                                title={`The sheet's store link opens “${o.storeName ?? "another app"}”, which does not match this offer. The link is not used for matching.`}
                                className="ml-2 rounded-[4px] bg-[#fef3c7] px-1.5 py-px align-[1px] text-[0.625rem] font-semibold uppercase tracking-wide text-[#92400e]"
                              >
                                Link mismatch
                              </span>
                            )}
                            {offerState(o) !== "live" && <span className="ml-2 rounded-[4px] bg-subtle px-1.5 py-px align-[1px] text-[0.625rem] font-semibold uppercase tracking-wide text-muted">{({ paused: "Paused", upcoming: "Upcoming", hidden: "Hidden" } as Record<string, string>)[offerState(o)]}</span>}
                          </div>
                          <div className="max-w-[26rem] truncate text-[0.75rem] text-muted" title={`Agency offer: ${o.name}`}>
                            {verticalOf(o)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[10rem] truncate px-2.5">{o.advertiser}</td>
                    <td className="px-2.5">
                      <div className="flex items-center gap-1.5">
                        {o.geos.slice(0, 4).map((g) => (
                          <Flag key={g} code={g} size={13} />
                        ))}
                        {o.geos.length > 4 && <span className="num text-[0.6875rem] text-muted">+{o.geos.length - 4}</span>}
                        {!o.geos.length && <span className="text-[0.75rem] text-muted">Not stated</span>}
                      </div>
                    </td>
                    <td className="max-w-[10rem] truncate px-2.5" title={o.payout ?? undefined}>
                      <span className="num font-medium">{o.payout ?? "—"}</span>
                      {[o.model, ...(o.attribution ?? [])].filter(Boolean).length > 0 && (
                        <span className="ml-1.5 text-[0.75rem] text-muted">{[o.model, ...(o.attribution ?? [])].filter(Boolean).join(" · ")}</span>
                      )}
                    </td>
                    <td className="px-2.5">
                      {m ? (
                        <Link
                          href={`/matches?q=${encodeURIComponent(o.appName)}&advertiser=${encodeURIComponent(o.advertiser)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 rounded-[4px] bg-accent px-1.5 py-0.5 text-[0.75rem] font-medium text-accent-ink hover:opacity-90"
                        >
                          <span className="num">{m.publishers.length}</span> {m.publishers.length === 1 ? "publisher" : "publishers"}
                          <ArrowUpRight size={11} />
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="num whitespace-nowrap px-2.5 pr-5 text-right text-[0.7812rem] text-muted">{fmtDate(o.listDate.slice(0, 10))}</td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-line bg-page">
                      <td colSpan={COLS.length} className="px-5 py-4">
                        <div className="fade grid gap-x-10 gap-y-4 text-[0.8125rem] md:grid-cols-3">
                          <dl className="space-y-2.5">
                            {[
                              ["Offer as written", o.name],
                              ["Store listing", o.storeName && o.storeName !== o.appName ? `${o.storeName}${o.linkMismatch ? " (the sheet's link opens this app, which does not match the offer)" : ""}` : null],
                              ["Developer", o.developer ?? null],
                              ["Offer ID", o.offerId],
                              ["Payout", o.payout],
                              ["Model", o.model],
                              ["Platform", o.platform ? PLATFORM[o.platform] : null],
                              ["MMP", o.mmp ?? null],
                              ["Attribution", o.attribution?.length ? o.attribution.join(", ") : null],
                              ["Category", o.category],
                              ["Daily cap", o.cap],
                              ["Status", o.status],
                              ["In the agency's sheet", o.removed ? "No longer in the agency's sheet (not currently on offer)" : o.hidden ? "Hidden or filtered out by the agency (not currently on offer)" : null],
                            ].map(([k, v]) =>
                              v ? (
                                <div key={k}>
                                  <dt className="label-caps">{k}</dt>
                                  <dd className="mt-0.5 whitespace-pre-line break-words">{v}</dd>
                                </div>
                              ) : null,
                            )}
                          </dl>
                          <div>
                            <p className="label-caps mb-1.5">Geos</p>
                            <ul className="flex flex-wrap gap-x-3 gap-y-1">
                              {o.geos.map((g) => (
                                <li key={g} className="flex items-center gap-1.5">
                                  <Flag code={g} size={11} /> {countryName(g)}
                                </li>
                              ))}
                              {!o.geos.length && <li className="text-muted">Not stated in the list</li>}
                            </ul>
                            {o.kpi && (
                              <>
                                <p className="label-caps mb-1.5 mt-4">KPI</p>
                                <p className="whitespace-pre-line break-words text-[0.8125rem] leading-relaxed">{o.kpi}</p>
                              </>
                            )}
                          </div>
                          <div>
                            <p className="label-caps mb-1.5">Links</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1">
                              {[
                                ["Preview", o.previewUrl],
                                ["Play Store", o.androidPackage ? `https://play.google.com/store/apps/details?id=${o.androidPackage}` : null],
                                ["App Store", o.iosAppId ? `https://apps.apple.com/app/id${o.iosAppId}` : null],
                              ].map(([k, v]) =>
                                v ? (
                                  <a key={k} href={v} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                                    {k} <ArrowUpRight size={12} />
                                  </a>
                                ) : null,
                              )}
                            </div>
                            {Object.keys(o.extra ?? {}).length > 0 && (
                              <dl className="mt-4 space-y-2.5">
                                {Object.entries(o.extra ?? {}).map(([k, v]) => (
                                  <div key={k}>
                                    <dt className="label-caps">{k}</dt>
                                    <dd className="mt-0.5 whitespace-pre-line break-words text-[0.8125rem]">{v}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                            {m && (
                              <>
                                <p className="label-caps mb-1.5 mt-4">Asked for by</p>
                                <ul className="space-y-1">
                                  {m.publishers.slice(0, 8).map((p) => (
                                    <li key={p.name} className="flex justify-between gap-3">
                                      <span>{p.name}</span>
                                      <span className="num text-muted" title={p.exact ? undefined : "Estimated from the imported sheet"}>
                                        {p.exact ? "" : "~"}
                                        {fmtDate(p.date)}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </>
                            )}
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
        {!rows.length && (
          <div className="px-5 py-14 text-center">
            <p className="text-[0.8125rem] font-medium">{total ? "No offers match these filters" : "No offer lists yet"}</p>
            <p className="mt-1 text-[0.75rem] text-muted">{total ? "Remove a filter to see more." : "Upload an advertiser's offer list with the button at the top right."}</p>
          </div>
        )}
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
