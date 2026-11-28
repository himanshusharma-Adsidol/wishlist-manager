"use client";
import { usePathname, useRouter } from "next/navigation";

export function EmptyState({ title = "No offers match these filters", height = 180 }: { title?: string; height?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div
      className="flex flex-col items-center justify-center gap-1 rounded-[6px] border border-dashed border-line text-center"
      style={{ minHeight: height }}
    >
      <p className="text-[0.8125rem] font-medium">{title}</p>
      <p className="text-[0.75rem] text-muted">Widen the date range or remove a filter.</p>
      <button
        onClick={() => router.replace(pathname, { scroll: false })}
        className="mt-2 text-[0.75rem] font-medium underline underline-offset-4 decoration-line-strong hover:decoration-ink"
      >
        Clear all filters
      </button>
    </div>
  );
}
