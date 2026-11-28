import { Suspense } from "react";
import { FilterBar } from "@/components/overview/filter-bar";
import { GroupCard, topOf } from "@/components/pages/group-card";
import { PageHead } from "@/components/pages/page-head";
import { EmptyState } from "@/components/ui/empty";
import { Flag } from "@/components/ui/flag";
import { fmtNum, pct } from "@/lib/format";
import { loadFiltered, type SearchParams } from "@/lib/page-data";
import { verticalColor } from "@/lib/verticals";
import type { Offer } from "@/lib/types";

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const d = await loadFiltered(searchParams);
  const by = new Map<string, Offer[]>();
  for (const o of d.filtered) by.set(o.vertical, [...(by.get(o.vertical) ?? []), o]);
  const groups = [...by.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const total = d.filtered.length;
  const max = groups[0]?.[1].length ?? 1;
  return (
    <div className="space-y-5">
      <PageHead title="By vertical">
        How demand splits across verticals. A vertical comes from the app&apos;s store category and can be changed on any offer.
      </PageHead>
      <Suspense>
        <FilterBar options={d.options} range={d.f.range} span={d.span} active={d.active} />
      </Suspense>
      {groups.length === 0 ? (
        <EmptyState height={240} />
      ) : (
        <>
          <section className="rise rounded-card border border-line bg-surface p-5">
            <div className="flex h-3 overflow-hidden rounded-full">
              {groups.map(([v, offers]) => (
                <div key={v} title={`${v}: ${offers.length}`} style={{ width: `${(offers.length / total) * 100}%`, background: verticalColor(v) }} className="border-r-2 border-surface last:border-0" />
              ))}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[0.8125rem]">
              {groups.map(([v, offers]) => (
                <li key={v} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: verticalColor(v) }} />
                  {v}
                  <span className="num text-muted">
                    {fmtNum(offers.length)} · {pct(offers.length, total)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {groups.map(([v, offers], i) => {
              const geos = topOf(offers.flatMap((o) => o.geos)).slice(0, 4);
              return (
                <GroupCard
                  key={v}
                  href={`/offers?vertical=${encodeURIComponent(v)}`}
                  lead={<span className="h-5 w-5 shrink-0 rounded-[5px]" style={{ background: verticalColor(v) }} />}
                  title={v}
                  offers={offers}
                  total={total}
                  max={max}
                  delay={i * 20}
                  facts={[
                    {
                      label: "Top geos",
                      value: (
                        <span className="flex items-center gap-1.5 pt-0.5">
                          {geos.map(([g]) => (
                            <Flag key={g} code={g} size={12} />
                          ))}
                        </span>
                      ),
                    },
                    { label: "Multi-publisher", value: <span className="num">{offers.filter((o) => o.publisherCount >= 2).length}</span> },
                  ]}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
