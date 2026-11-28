import type { ReactNode } from "react";
import { fmtNum } from "@/lib/format";

/** A compact row of headline numbers, matching the Overview's cards. */
export function StatRow({ items }: { items: { label: string; value: number; caption: ReactNode }[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {items.map((s, i) => (
        <section key={s.label} data-results className="rise rounded-card border border-line bg-surface px-5 py-4" style={{ animationDelay: `${i * 40}ms` }}>
          <p className="label-caps">{s.label}</p>
          <p className="num mt-2 text-[1.875rem] font-medium leading-none tracking-tight">{fmtNum(s.value)}</p>
          <p className="mt-2.5 truncate text-[0.75rem] text-muted">{s.caption}</p>
        </section>
      ))}
    </div>
  );
}
