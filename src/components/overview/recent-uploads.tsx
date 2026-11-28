import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { fmtDate } from "@/lib/format";
import type { Upload } from "@/lib/types";

export function RecentUploads({ rows }: { rows: Upload[] }) {
  return (
    <Card
      title="Recent uploads"
      subtitle="Latest wishlists logged"
      delay={260}
      className="h-full"
      action={
        <Link href="/uploads" className="inline-flex items-center gap-1 text-[0.75rem] text-muted hover:text-ink">
          All uploads <ArrowUpRight size={12} />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="py-10 text-center text-[0.75rem] text-muted">No uploads yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((u, i) => (
            <li key={i} className="flex items-center gap-3 py-[0.5625rem] first:pt-0 last:pb-0">
              <span className="num w-[2.875rem] shrink-0 text-[0.75rem] text-muted">{fmtDate(u.date)}</span>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[0.8125rem] font-medium">{u.publisher}</div>
                <div className="truncate text-[0.75rem] text-muted">posted by {u.postedBy}</div>
              </div>
              <span className="num shrink-0 rounded-[4px] bg-subtle px-1.5 py-0.5 text-[0.75rem]">
                {u.lines} <span className="text-muted">lines</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
