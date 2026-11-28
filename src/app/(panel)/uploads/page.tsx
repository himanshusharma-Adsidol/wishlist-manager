import { PageHead } from "@/components/pages/page-head";
import { UploadsTable } from "@/components/pages/uploads-table";
import { getUploads } from "@/lib/data";
import { fmtNum } from "@/lib/format";

export default async function Page() {
  const uploads = await getUploads();
  const rows = [...uploads].sort(
    (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || b.date.localeCompare(a.date) || a.publisher.localeCompare(b.publisher),
  );
  const lines = uploads.reduce((s, u) => s + u.lines, 0);
  return (
    <div className="space-y-5">
      <PageHead title="Uploads">
        Every wishlist that was logged: <span className="num">{fmtNum(uploads.length)}</span> uploads, <span className="num">{fmtNum(lines)}</span> lines. Uploads made in the panel can be undone.
      </PageHead>
      <UploadsTable rows={rows} />
    </div>
  );
}
