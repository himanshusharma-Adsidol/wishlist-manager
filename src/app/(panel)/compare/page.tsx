import { Suspense } from "react";
import { CompareView } from "@/components/advertisers/compare-view";
import { StatRow } from "@/components/advertisers/stat-row";
import { UrlFilters } from "@/components/advertisers/url-filters";
import { PageHead } from "@/components/pages/page-head";
import { loadCompare } from "@/lib/server/compare";
import type { SP } from "@/lib/server/adv-page";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const d = await loadCompare(searchParams);
  const wide = d.groups.filter((g) => g.gapPct >= 20).length;
  return (
    <div className="space-y-5">
      <PageHead title="Compare payouts">
        The same app offered by more than one agency, side by side, so you can see who pays most. Only plain dollar payouts are ranked. Open an app to check the KPI event and geos first, since two agencies may pay for different events. Tiered and non-dollar payouts are listed for you to read.
      </PageHead>
      <StatRow
        items={[
          { label: "Apps compared", value: d.groups.length, caption: `Offered by two or more agencies${d.f.status ? "" : " · live only"}` },
          { label: "Gap of 20% or more", value: wide, caption: "Best agency pays at least a fifth more" },
          { label: "Agencies in comparison", value: d.advertisers, caption: "Sharing at least one app" },
          { label: "Offers in the lists", value: d.totalOffers, caption: "Across every current advertiser list" },
        ]}
      />
      <Suspense>
        <UrlFilters advertisers={d.facets.advertisers} geos={d.facets.geos} toggle={{ key: "same", label: "Same geo only" }} status={d.facets.status} />
        <CompareView groups={d.groups} />
      </Suspense>
    </div>
  );
}
