import { Suspense } from "react";
import { FilterBar } from "@/components/overview/filter-bar";
import { GroupCard, topOf } from "@/components/pages/group-card";
import { PageHead } from "@/components/pages/page-head";
import { EmptyState } from "@/components/ui/empty";
import { Flag } from "@/components/ui/flag";
import { countryName } from "@/lib/geo";
import { loadFiltered, type SearchParams } from "@/lib/page-data";
import type { Offer } from "@/lib/types";

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const d = await loadFiltered(searchParams);
  const sel = new Set(d.f.geos);
  const by = new Map<string, Offer[]>();
  for (const o of d.filtered) for (const g of o.geos) if (!sel.size || sel.has(g)) by.set(g, [...(by.get(g) ?? []), o]);
  const groups = [...by.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const max = groups[0]?.[1].length ?? 1;
  return (
    <div className="space-y-5">
      <PageHead title="By geo">
        Which markets publishers are asking for. <span className="num">{groups.length}</span> geos across{" "}
        <span className="num">{d.filtered.length}</span> offers; an offer counts once in each of its geos.
      </PageHead>
      <Suspense>
        <FilterBar options={d.options} range={d.f.range} span={d.span} active={d.active} />
      </Suspense>
      {groups.length === 0 ? (
        <EmptyState height={240} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {groups.map(([code, offers], i) => {
            const ios = offers.filter((o) => o.platform !== "android").length;
            return (
              <GroupCard
                key={code}
                href={`/offers?geo=${code}`}
                lead={<Flag code={code} size={20} />}
                title={countryName(code)}
                sub={code}
                offers={offers}
                total={d.filtered.length}
                max={max}
                delay={Math.min(i, 12) * 20}
                facts={[
                  { label: "Top vertical", value: topOf(offers.map((o) => o.vertical))[0]?.[0] ?? "None" },
                  { label: "On iOS", value: <span className="num">{Math.round((ios / offers.length) * 100)}%</span> },
                ]}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
