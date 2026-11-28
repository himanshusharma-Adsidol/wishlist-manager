import { ListsTable } from "@/components/advertisers/lists-table";
import { SyncSheets } from "@/components/advertisers/sync-sheets";
import { PageHead } from "@/components/pages/page-head";
import { getMatches } from "@/lib/server/match";
import { readAdvertisers } from "@/lib/server/store";

export default async function Page() {
  const [lists, matches] = await Promise.all([readAdvertisers(), getMatches()]);
  const perList = new Map<string, number>();
  for (const m of matches) perList.set(m.adv.listId, (perList.get(m.adv.listId) ?? 0) + 1);
  const rows = [...lists]
    .sort((a, b) => a.advertiser.localeCompare(b.advertiser) || Number(b.active) - Number(a.active) || b.createdAt.localeCompare(a.createdAt))
    .map((l) => ({ id: l.id, advertiser: l.advertiser, fileName: l.fileName, createdAt: l.createdAt, active: l.active, postedBy: l.postedBy, source: l.source, count: l.count, matches: perList.get(l.id) ?? 0 }));
  return (
    <div className="space-y-5">
      <PageHead title="Offer lists" action={<SyncSheets lists={lists.filter((l) => l.active).map((l) => ({ id: l.id, advertiser: l.advertiser, url: /^https:\/\/docs\.google\.com\//.test(l.fileName ?? "") ? l.fileName : null }))} />}>
        Every offer list uploaded, per advertiser. Only lists marked Current are matched against publisher wishlists; a new upload can replace the current one.
      </PageHead>
      <ListsTable rows={rows} />
    </div>
  );
}
