import { AppShell } from "@/components/shell/app-shell";
import { getPublishers, getReviewItems } from "@/lib/data";
import { requireUser } from "@/lib/server/auth";
import { getMatches } from "@/lib/server/match";
import { readAdvertisers } from "@/lib/server/store";
import { offerState } from "@/lib/offer-status";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [review, pubs, matches, lists] = await Promise.all([getReviewItems(), getPublishers(), getMatches(), readAdvertisers()]);
  const advertisers = [...new Set(lists.map((l) => l.advertiser))].sort((a, b) => a.localeCompare(b));
  return (
    <AppShell reviewCount={review.length} matchCount={matches.filter((m) => offerState(m.adv) === "live").length} publishers={pubs.map((p) => p.name).sort()} advertisers={advertisers} user={user}>
      {children}
    </AppShell>
  );
}
