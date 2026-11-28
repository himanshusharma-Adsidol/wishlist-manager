import { Suspense } from "react";
import { FilterBar } from "@/components/overview/filter-bar";
import { OffersTable } from "@/components/offers/offers-table";
import { PageHead } from "@/components/pages/page-head";
import { loadFiltered, type SearchParams } from "@/lib/page-data";

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const d = await loadFiltered(searchParams);
  return (
    <div className="space-y-5">
      <PageHead title="Wishlist offers">Every app publishers have asked for. Click a row for its publishers, geos and store links.</PageHead>
      <Suspense>
        <FilterBar options={d.options} range={d.f.range} span={d.span} active={d.active} />
        <OffersTable rows={d.filtered} />
      </Suspense>
    </div>
  );
}
