"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Flag } from "@/components/ui/flag";
import { PlatformLinks } from "@/components/ui/platform-links";
import { LinkedinCell } from "./linkedin-cell";
import { VerticalChip } from "@/components/ui/vertical-chip";
import { fmtDate, fmtDateLong, fmtNum } from "@/lib/format";
import { countryName } from "@/lib/geo";
import { VERTICALS } from "@/lib/verticals";
import type { Offer } from "@/lib/types";

type SortKey = "app" | "geos" | "vertical" | "platform" | "linkedin" | "publishers" | "first" | "last";
const PLATFORM_LABEL = { both: "iOS + Android", ios: "iOS", android: "Android" } as const;
const COLS: { key: SortKey; label: string; right?: boolean }[] = [
  { key: "app", label: "App" },
  { key: "geos", label: "Geos" },
  { key: "vertical", label: "Vertical" },
  { key: "platform", label: "Platform" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "publishers", label: "Publishers" },
  { key: "first", label: "First seen", right: true },
  { key: "last", label: "Last seen", right: true },
];
const cmp: Record<SortKey, (a: Offer, b: Offer) => number> = {
  app: (a, b) => a.appName.localeCompare(b.appName),
  geos: (a, b) => a.geos.length - b.geos.length || (a.geos[0] ?? "").localeCompare(b.geos[0] ?? ""),
  vertical: (a, b) => a.vertical.localeCompare(b.vertical),
  platform: (a, b) => a.platform.localeCompare(b.platform),
  linkedin: (a, b) => Number(!!a.linkedin) - Number(!!b.linkedin) || Number(a.linkedinStatus === "confirmed") - Number(b.linkedinStatus === "confirmed"),
  publishers: (a, b) => a.publisherCount - b.publisherCount,
  first: (a, b) => a.firstRequested.localeCompare(b.firstRequested),
  last: (a, b) => a.lastRequested.localeCompare(b.lastRequested),
};

function toCsv(rows: Offer[]) {
  const esc = (v: string | number | null) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["App", "Developer", "Geos", "Countries", "Vertical", "Store category", "Platform", "Publishers", "Publisher count", "First requested", "Last requested", "Play Store", "App Store", "LinkedIn", "LinkedIn status"];
  const body = rows.map((o) =>
    [o.appName, o.developer, o.geos.join(" "), o.countries.join("; "), o.vertical, o.storeCategory, PLATFORM_LABEL[o.platform], o.publishers.join("; "), o.publisherCount, o.firstRequested, o.lastRequested, o.androidUrl, o.iosUrl, o.linkedin, o.linkedin ? (o.linkedinStatus === "suggested" ? "Found automatically, not checked" : "Confirmed") : ""]
      .map(esc)
      .join(","),
  );
  return [head.join(","), ...body].join("\n");
}

export function OffersTable({
  rows,
  defaultSort = "last",
  rank = false,
  pageSize = 50,
}: {
  rows: Offer[];
  defaultSort?: SortKey;
  rank?: boolean;
  pageSize?: number;
}) {
  const sp = useSearchParams();
  const router = useRouter();
  const urlQ = sp.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: defaultSort, dir: defaultSort === "app" ? 1 : -1 });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [finding, setFinding] = useState<string | null>(null);
  const missing = useMemo(() => rows.filter((o) => !o.linkedin), [rows]);
  const findable = useMemo(() => missing.filter((o) => !o.linkedinSearched && (o.iosAppId || o.androidPackage)), [missing]);

  async function findAll() {
    let found = 0;
    for (let i = 0; i < findable.length; i += 8) {
      setFinding(`Looking up ${Math.min(i + 8, findable.length)} of ${findable.length} · ${found} found`);
      const res = await fetch("/api/linkedin/find", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: findable.slice(i, i + 8).map((o) => o.id) }),
      }).catch(() => null);
      if (!res?.ok) break;
      found += ((await res.json().catch(() => ({}))) as { found?: number }).found ?? 0;
      if (i % 24 === 16) router.refresh();
    }
    setFinding(null);
    router.refresh();
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setQ(urlQ), [urlQ]);

  const shown = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = (o: Offer) => {
      if (!terms.length) return true;
      const hay = `${o.appName} ${o.developer ?? ""} ${o.publishers.join(" ")} ${o.geos.join(" ")} ${o.countries.join(" ")} ${o.vertical} ${o.androidPackage ?? ""}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    };
    const out = rows.filter((o) => hit(o) && (!onlyMissing || !o.linkedin));
    out.sort((a, b) => cmp[sort.key](a, b) * sort.dir || b.publisherCount - a.publisherCount || a.appName.localeCompare(b.appName));
    return out;
  }, [rows, q, sort, onlyMissing]);

  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const slice = shown.slice(cur * pageSize, cur * pageSize + pageSize);
  const maxPubs = Math.max(...rows.map((r) => r.publisherCount), 1);

  const download = () => {
    const url = URL.createObjectURL(new Blob(["﻿" + toCsv(shown)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `wishlist-offers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const setVertical = (id: string, vertical: string) =>
    startSave(async () => {
      await fetch("/api/offers/vertical", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, vertical }) });
      router.refresh();
    });

  return (
    <section className="rise rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3">
        <label className="relative block w-full max-w-[22rem]">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder="Search app, publisher, geo or package"
            aria-label="Search this list"
            className="h-9 w-full rounded-ctl border border-line-strong bg-surface pl-8 pr-3 text-[0.8125rem] outline-none placeholder:text-muted hover:border-ink/40 focus:border-ink"
          />
        </label>
        <p className="text-[0.8125rem] text-muted">
          <span className="num font-medium text-ink">{fmtNum(shown.length)}</span> {shown.length === 1 ? "offer" : "offers"}
          {shown.length !== rows.length && <> of <span className="num">{fmtNum(rows.length)}</span></>}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {missing.length > 0 && (
            <button
              onClick={() => {
                setOnlyMissing((v) => !v);
                setPage(0);
              }}
              aria-pressed={onlyMissing}
              className={`inline-flex h-9 items-center gap-1.5 rounded-ctl border px-3 text-[0.8125rem] font-medium transition-colors ${
                onlyMissing ? "border-ink bg-primary text-primary-fg" : "border-line-strong bg-surface hover:border-ink/40 hover:bg-hover"
              }`}
            >
              No LinkedIn <span className="num opacity-70">{missing.length}</span>
            </button>
          )}
          {(findable.length > 0 || finding) && (
            <button
              onClick={findAll}
              disabled={!!finding}
              title="Reads each developer's own website for its LinkedIn link. LinkedIn itself is never contacted."
              className="inline-flex h-9 items-center gap-1.5 rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-ink/40 hover:bg-hover disabled:opacity-60"
            >
              {finding ?? (
                <>
                  Find LinkedIn <span className="num text-muted">{findable.length}</span>
                </>
              )}
            </button>
          )}
        <button
          onClick={download}
          disabled={!shown.length}
          className="inline-flex h-9 items-center gap-1.5 rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-ink/40 hover:bg-hover disabled:opacity-40"
        >
          <Download size={14} /> Export CSV
        </button>
        </div>
      </div>

      <div className="scroll-thin overflow-x-auto border-t border-line">
        <table className="w-full min-w-[56rem] border-collapse text-[0.8125rem]">
          <thead>
            <tr className="border-b border-line text-left">
              {rank && <th className="label-caps h-9 w-12 pl-5 font-medium">#</th>}
              {COLS.map((c) => {
                const on = sort.key === c.key;
                return (
                  <th key={c.key} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={`h-9 whitespace-nowrap px-2.5 font-medium first:pl-5 last:pr-5 ${c.right ? "text-right" : ""}`}>
                    <button
                      onClick={() => {
                        setSort(on ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.key === "app" || c.key === "vertical" ? 1 : -1 });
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
            {slice.map((o, i) => {
              const shownGeos = o.geos.slice(0, 4);
              const isOpen = open === o.id;
              return (
                <Fragment key={o.id}>
                  <tr
                    onClick={() => setOpen(isOpen ? null : o.id)}
                    aria-expanded={isOpen}
                    className={`cursor-pointer border-b border-line hover:bg-hover ${isOpen ? "bg-hover" : ""}`}
                  >
                    {rank && <td className="num pl-5 text-[0.75rem] text-muted">{cur * pageSize + i + 1}</td>}
                    <td className="h-[3.25rem] px-3 pl-5">
                      <div className="flex items-center gap-3">
                        <AppIcon src={o.iconUrl} name={o.appName} size={32} />
                        <div className="min-w-0 leading-tight">
                          <div className={`${rank ? "max-w-[9.75rem]" : "max-w-[11.5rem]"} truncate font-medium`}>{o.appName}</div>
                          <div className={`${rank ? "max-w-[9.75rem]" : "max-w-[11.5rem]"} truncate text-[0.75rem] text-muted`}>{o.developer ?? "Unknown developer"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-1.5">
                        {shownGeos.map((g) => (
                          <Flag key={g} code={g} size={13} />
                        ))}
                        {o.geos.length > 4 && <span className="num text-[0.6875rem] text-muted">+{o.geos.length - 4}</span>}
                        {o.geos.length === 0 && <span className="text-[0.75rem] text-muted">Not set</span>}
                      </div>
                    </td>
                    <td className="px-3"><VerticalChip name={o.vertical} /></td>
                    <td className="px-3"><PlatformLinks o={o} /></td>
                    <td className="px-3">
                      <LinkedinCell o={o} />
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-2.5">
                        <span className="num w-5 text-right font-medium">{o.publisherCount}</span>
                        <div className="h-[5px] w-[2.75rem] overflow-hidden rounded-full bg-subtle">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${(o.publisherCount / maxPubs) * 100}%`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.08)" }} />
                        </div>
                      </div>
                    </td>
                    <td className="num whitespace-nowrap px-3 text-right text-[0.7812rem] text-muted">{fmtDate(o.firstRequested)}</td>
                    <td className="num whitespace-nowrap px-3 pr-5 text-right text-[0.7812rem] text-muted">{fmtDate(o.lastRequested)}</td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-line bg-page">
                      <td colSpan={COLS.length + (rank ? 1 : 0)} className="px-5 py-4">
                        <div className="fade grid gap-x-10 gap-y-4 md:grid-cols-[1.4fr_1fr_1fr]">
                          <div>
                            <p className="label-caps mb-2">Requested by {o.publisherCount} {o.publisherCount === 1 ? "publisher" : "publishers"}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {o.publishers.map((p) => (
                                <Link key={p} href={`/offers?publisher=${encodeURIComponent(p)}`} onClick={(e) => e.stopPropagation()} className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.75rem] hover:border-line-strong">
                                  {p}
                                </Link>
                              ))}
                            </div>
                          </div>
                          <div>
                            <p className="label-caps mb-2">Geos</p>
                            <ul className="space-y-1">
                              {o.geos.map((g) => (
                                <li key={g} className="flex items-center gap-2 text-[0.8125rem]">
                                  <Flag code={g} size={12} /> {countryName(g)} <span className="num text-[0.6875rem] text-muted">{g}</span>
                                </li>
                              ))}
                              {o.geos.length === 0 && <li className="text-[0.8125rem] text-muted">No geo was given</li>}
                            </ul>
                          </div>
                          <div className="space-y-3">
                            <div>
                              <p className="label-caps mb-1.5">Vertical</p>
                              <select
                                value={o.vertical}
                                disabled={saving}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setVertical(o.id, e.target.value)}
                                aria-label={`Vertical for ${o.appName}`}
                                className="h-8 rounded-ctl border border-line bg-surface px-2 text-[0.8125rem] outline-none hover:border-line-strong focus:border-ink disabled:opacity-50"
                              >
                                {VERTICALS.map((v) => (
                                  <option key={v}>{v}</option>
                                ))}
                              </select>
                              {o.storeCategory && <p className="mt-1 text-[0.75rem] text-muted">Store category: {o.storeCategory}</p>}
                            </div>
                            <div>
                              <p className="label-caps mb-1.5">Links</p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]">
                                {[
                                  ["App Store", o.iosUrl],
                                  ["Play Store", o.androidUrl],
                                  ["LinkedIn", o.linkedin],
                                ].map(([label, url]) =>
                                  url ? (
                                    <a key={label} href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                                      {label} <ArrowUpRight size={12} />
                                    </a>
                                  ) : null,
                                )}
                                {!o.iosUrl && !o.androidUrl && !o.linkedin && <span className="text-muted">No links on file</span>}
                              </div>
                            </div>
                            <p className="text-[0.75rem] text-muted">
                              Requested <span className="num">{fmtDateLong(o.firstRequested)}</span> to <span className="num">{fmtDateLong(o.lastRequested)}</span>
                            </p>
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
        {shown.length === 0 && (
          <div className="px-5 py-14 text-center">
            <p className="text-[0.8125rem] font-medium">No offers match</p>
            <p className="mt-1 text-[0.75rem] text-muted">{q ? "Try a different search, or clear it." : "Widen the date range or remove a filter."}</p>
            {q && (
              <button onClick={() => setQ("")} className="mt-2 text-[0.75rem] font-medium underline underline-offset-4 decoration-line-strong hover:decoration-ink">
                Clear search
              </button>
            )}
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between px-5 py-3 text-[0.8125rem] text-muted">
          <span className="num">
            {cur * pageSize + 1}–{Math.min(shown.length, (cur + 1) * pageSize)} of {fmtNum(shown.length)}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(cur - 1)} disabled={cur === 0} aria-label="Previous page" className="flex h-8 w-8 items-center justify-center rounded-ctl border border-line hover:border-line-strong hover:text-ink disabled:opacity-35">
              <ChevronLeft size={15} />
            </button>
            <span className="num px-2">
              {cur + 1} / {pages}
            </span>
            <button onClick={() => setPage(cur + 1)} disabled={cur >= pages - 1} aria-label="Next page" className="flex h-8 w-8 items-center justify-center rounded-ctl border border-line hover:border-line-strong hover:text-ink disabled:opacity-35">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
