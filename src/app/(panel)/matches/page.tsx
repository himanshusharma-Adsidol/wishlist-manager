import { Suspense } from "react";
import { MatchesView } from "@/components/advertisers/matches-view";
import { StatRow } from "@/components/advertisers/stat-row";
import { UrlFilters } from "@/components/advertisers/url-filters";
import { PageHead } from "@/components/pages/page-head";
import { loadAdvertiserView, type SP } from "@/lib/server/adv-page";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const d = await loadAdvertiserView(searchParams);
  const rows = d.shownMatches;
  const pubs = new Set(rows.flatMap((m) => m.publishers.map((p) => p.name)));
  return (
    <div className="space-y-5">
      <PageHead title="Match offers">
        Advertiser offers that publishers have asked for in their wishlists, with each publisher and when they last asked.
      </PageHead>
      <StatRow
        items={[
          { label: "Matched offers", value: rows.length, caption: `Out of ${d.live.length} advertiser offers${d.f.status ? "" : " · live only"}` },
          { label: "Publishers to contact", value: pubs.size, caption: "Asked for at least one of them" },
          { label: "Same geo", value: rows.filter((m) => m.geo === "same").length, caption: "Advertiser runs it where publishers asked" },
          { label: "Advertisers", value: new Set(rows.map((m) => m.adv.advertiser)).size, caption: "With at least one match" },
        ]}
      />
      <Suspense>
        <UrlFilters
          advertisers={d.matchFacets.advertisers}
          geos={d.matchFacets.geos}
          publishers={d.matchFacets.publishers}
          toggle={{ key: "same", label: "Same geo only" }}
          status={d.matchFacets.status}
          attribution={d.matchFacets.attribution}
          mmp={d.matchFacets.mmp}
          view={{ key: "view", options: [{ value: "offer", label: "By offer" }, { value: "publisher", label: "By publisher" }] }}
        />
        <MatchesView rows={rows} byPublisher={d.f.view === "publisher"} />
      </Suspense>
    </div>
  );
}
