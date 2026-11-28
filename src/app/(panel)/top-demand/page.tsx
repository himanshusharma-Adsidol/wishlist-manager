import { Suspense } from "react";
import { FilterBar } from "@/components/overview/filter-bar";
import { OffersTable } from "@/components/offers/offers-table";
import { PageHead } from "@/components/pages/page-head";
import { loadFiltered, type SearchParams } from "@/lib/page-data";

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const d = await loadFiltered(searchParams);
  const rows = d.filtered.filter((o) => o.publisherCount >= 2);
  return (
    <div className="space-y-5">
      <PageHead title="Top demand">
        Apps requested by two or more publishers, ranked by how many asked. <span className="num">{rows.length}</span> of{" "}
        <span className="num">{d.filtered.length}</span> offers qualify.
      </PageHead>
      <Suspense>
        <FilterBar options={d.options} range={d.f.range} span={d.span} active={d.active} />
        <OffersTable rows={rows} defaultSort="publishers" rank />
      </Suspense>
    </div>
  );
}
