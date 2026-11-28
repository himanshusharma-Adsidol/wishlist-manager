import { Suspense } from "react";
import { loadFiltered, type SearchParams } from "@/lib/page-data";
import { computeOverview } from "@/lib/stats";
import { FilterBar } from "@/components/overview/filter-bar";
import { KpiRow } from "@/components/overview/kpi-row";
import { DemandChart } from "@/components/overview/demand-chart";
import { TopGeos } from "@/components/overview/top-geos";
import { VerticalsCard } from "@/components/overview/verticals-card";
import { TopDemandTable } from "@/components/overview/top-demand-table";
import { PublishersCard } from "@/components/overview/publishers-card";
import { RecentUploads } from "@/components/overview/recent-uploads";
import { fmtDateLong } from "@/lib/format";

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { offers, uploads, geoTable, filtered, filteredUploads, f, span, options, end, active } = await loadFiltered(searchParams);
  const o = computeOverview(filtered, uploads, filteredUploads, geoTable, f, span);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-[1.25rem] font-semibold tracking-tight">Wishlist demand</h2>
          <p className="mt-0.5 text-[0.8125rem] text-muted">
            What publishers want to run, across <span className="num">{offers.length}</span> logged offers. Data through{" "}
            <span className="num">{fmtDateLong(end)}</span>.
          </p>
        </div>
      </div>

      <Suspense>
        <FilterBar options={options} range={f.range} span={span} active={active} />
      </Suspense>

      <KpiRow o={o} totalAll={offers.length} uploadsInRange={o.uploadsInRange} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <DemandChart series={o.series} total={o.total} uploads={o.uploadsInRange} lines={o.linesInRange} />
        </div>
        <div className="xl:col-span-4">
          <TopGeos o={o} />
        </div>
      </div>

      <TopDemandTable rows={o.topDemand} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <VerticalsCard data={o.verticals} total={o.total} />
        <PublishersCard rows={o.publishers} />
        <RecentUploads rows={o.recentUploads} />
      </div>
    </div>
  );
}
