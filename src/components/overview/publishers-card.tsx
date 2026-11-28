import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { MiniBars } from "@/components/ui/sparkline";
import { fmtNum } from "@/lib/format";
import type { Overview } from "@/lib/stats";

export function PublishersCard({ rows }: { rows: Overview["publishers"] }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <Card title="Most active publishers" subtitle="Offers requested, with activity over the period" delay={220} className="h-full">
      {rows.length === 0 ? (
        <EmptyState height={240} />
      ) : (
        <ol className="divide-y divide-line">
          {rows.map((p, i) => (
            <li key={p.name} className="grid grid-cols-[16px_1fr_auto_64px] items-center gap-x-3 py-[0.5625rem] first:pt-0 last:pb-0">
              <span className="num text-[0.6875rem] text-muted">{i + 1}</span>
              <div className="min-w-0">
                <div className="truncate text-[0.8125rem]">{p.name}</div>
                <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-subtle">
                  <div className="bar-grow h-full rounded-full bg-accent" style={{ width: `${(p.count / max) * 100}%` }} />
                </div>
              </div>
              <span className="num w-8 text-right text-[0.8125rem] font-medium">{fmtNum(p.count)}</span>
              <MiniBars values={p.activity} width={64} height={22} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
