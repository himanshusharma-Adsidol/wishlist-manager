import { PageHead } from "@/components/pages/page-head";
import { ReviewList } from "@/components/pages/review-list";
import { getReviewItems } from "@/lib/data";

export default async function Page() {
  const rows = await getReviewItems();
  return (
    <div className="space-y-5">
      <PageHead title="Needs review">
        Lines that could not be matched to a store listing. Give each one a store link or the right name to add it, or dismiss it.
      </PageHead>
      <ReviewList rows={rows} />
    </div>
  );
}
