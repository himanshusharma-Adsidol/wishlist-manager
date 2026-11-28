import { Suspense } from "react";
import { AdvOffersTable } from "@/components/advertisers/adv-offers-table";
import { StatRow } from "@/components/advertisers/stat-row";
import { SyncSheets } from "@/components/advertisers/sync-sheets";
import { UrlFilters } from "@/components/advertisers/url-filters";
import { PageHead } from "@/components/pages/page-head";
import { loadAdvertiserView, type SP } from "@/lib/server/adv-page";
import { countryName } from "@/lib/geo";
import { offerState } from "@/lib/offer-status";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const d = await loadAdvertiserView(searchParams);
  const advertisers = new Set(d.live.map((o) => o.advertiser));
  const geoCount = [...d.live.flatMap((o) => o.geos).filter((g) => g !== "WW").reduce((m, g) => m.set(g, (m.get(g) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const matchedOffers = d.live.filter((o) => d.matches.some((m) => m.adv.listId === o.listId && m.adv.id === o.id)).length;
  return (
    <div className="space-y-5">
      <PageHead title="Advertiser offers" action={<SyncSheets lists={d.lists.filter((l) => l.active).map((l) => ({ id: l.id, advertiser: l.advertiser, url: /^https:\/\/docs\.google\.com\//.test(l.fileName ?? "") ? l.fileName : null }))} />}>
        Every campaign from the advertisers&apos; current offer lists. Click a row for its KPI, links and the publishers who asked for it.
      </PageHead>
      <StatRow
        items={[
          { label: "Advertisers", value: advertisers.size, caption: `${d.lists.length} offer ${d.lists.length === 1 ? "list" : "lists"} uploaded` },
          { label: "Offers", value: d.live.length, caption: (() => { const n = (st: string) => d.live.filter((o) => offerState(o) === st).length; const p = n("paused"), u = n("upcoming"), h = n("hidden"); return p || u || h ? `${n("live")} live · ${p} paused${u ? ` · ${u} upcoming` : ""}${h ? ` · ${h} hidden in sheet` : ""}` : "From current lists, all live"; })() },
          { label: "In publisher demand", value: matchedOffers, caption: "Offers some publisher has asked for" },
          { label: "Geos covered", value: geoCount.length, caption: geoCount[0] ? `Most offers in ${countryName(geoCount[0][0])}` : "No geos yet" },
        ]}
      />
      <Suspense>
        <UrlFilters advertisers={d.offerFacets.advertisers} geos={d.offerFacets.geos} toggle={{ key: "matched", label: "In demand only" }} status={d.offerFacets.status} attribution={d.offerFacets.attribution} mmp={d.offerFacets.mmp} />
        <AdvOffersTable rows={d.offers} total={d.live.length} />
      </Suspense>
    </div>
  );
}
