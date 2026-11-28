import Link from "next/link";
import { Suspense } from "react";
import { FilterBar } from "@/components/overview/filter-bar";
import { topOf } from "@/components/pages/group-card";
import { PageHead } from "@/components/pages/page-head";
import { EmptyState } from "@/components/ui/empty";
import { PublisherName } from "@/components/pages/publisher-name";
import { Flag } from "@/components/ui/flag";
import { VerticalDot } from "@/components/ui/vertical-chip";
import { fmtDate } from "@/lib/format";
import { loadFiltered, type SearchParams } from "@/lib/page-data";
import type { Offer } from "@/lib/types";

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const d = await loadFiltered(searchParams);
  const sel = new Set(d.f.publishers);
  const by = new Map<string, Offer[]>();
  for (const o of d.filtered) for (const p of o.publishers) if (!sel.size || sel.has(p)) by.set(p, [...(by.get(p) ?? []), o]);
  const uploads = new Map<string, { n: number; last: string }>();
  for (const u of d.filteredUploads) {
    const e = uploads.get(u.publisher) ?? { n: 0, last: u.date };
    uploads.set(u.publisher, { n: e.n + 1, last: u.date > e.last ? u.date : e.last });
  }
  const rows = [...by.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const max = rows[0]?.[1].length ?? 1;
  const allNames = [...new Set(d.offers.flatMap((o) => o.publishers))].sort((x, y) => x.localeCompare(y));
  return (
    <div className="space-y-5">
      <PageHead title="By publisher">
        What each publisher wants to run. <span className="num">{rows.length}</span> publishers; click one to see its offers.
      </PageHead>
      <Suspense>
        <FilterBar options={d.options} range={d.f.range} span={d.span} active={d.active} />
      </Suspense>
      {rows.length === 0 ? (
        <EmptyState height={240} />
      ) : (
        <section className="rise scroll-thin overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-[60rem] border-collapse text-[0.8125rem]">
            <thead>
              <tr className="border-b border-line text-left">
                {["#", "Publisher", "Offers", "Only they asked", "Top geos", "Top verticals", "Uploads", "Last upload"].map((h, i) => (
                  <th key={h} className={`label-caps h-9 whitespace-nowrap px-3 font-medium first:pl-5 last:pr-5 ${i === 7 ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, offers], i) => {
                const geos = topOf(offers.flatMap((o) => o.geos)).slice(0, 5);
                const verts = topOf(offers.map((o) => o.vertical)).slice(0, 3);
                const up = uploads.get(name);
                const href = `/offers?publisher=${encodeURIComponent(name)}`;
                return (
                  <tr key={name} className="relative border-b border-line last:border-0 hover:bg-hover">
                    <td className="num w-12 pl-5 text-[0.75rem] text-muted">{i + 1}</td>
                    <td className="h-12 px-3 font-medium">
                      <Link href={href} aria-hidden tabIndex={-1} className="absolute inset-0" />
                      <PublisherName name={name} href={href} others={allNames} />
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-2.5">
                        <span className="num w-7 text-right font-medium">{offers.length}</span>
                        <div className="h-[5px] w-[6rem] overflow-hidden rounded-full bg-subtle">
                          <div className="bar-grow h-full rounded-full bg-accent" style={{ width: `${(offers.length / max) * 100}%`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.08)" }} />
                        </div>
                      </div>
                    </td>
                    <td className="num px-3">{offers.filter((o) => o.publisherCount === 1).length}</td>
                    <td className="px-3">
                      <div className="flex items-center gap-1.5">
                        {geos.map(([g]) => (
                          <Flag key={g} code={g} size={13} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.75rem]">
                        {verts.map(([v, n]) => (
                          <span key={v} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <VerticalDot name={v} /> {v} <span className="num text-muted">{n}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="num px-3">{up?.n ?? 0}</td>
                    <td className="num px-3 pr-5 text-right text-[0.7812rem] text-muted">{up ? fmtDate(up.last) : "None"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
