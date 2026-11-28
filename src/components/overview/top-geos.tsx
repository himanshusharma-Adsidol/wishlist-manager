import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { Flag } from "@/components/ui/flag";
import { fmtNum, pct } from "@/lib/format";
import type { Overview } from "@/lib/stats";

export function TopGeos({ o }: { o: Overview }) {
  const max = Math.max(...o.topGeos.map((g) => g.count), 1);
  return (
    <Card
      title="Top geos"
      subtitle={o.geoTotalDistinct ? `Top ${o.topGeos.length} of ${o.geoTotalDistinct} requested geos` : undefined}
      delay={60}
      className="h-full"
    >
      {o.topGeos.length === 0 ? (
        <EmptyState height={248} />
      ) : (
        <ol className="space-y-[0.6875rem]">
          {o.topGeos.map((g, i) => (
            <li key={g.code} className="grid grid-cols-[18px_24px_1fr_auto] items-center gap-x-2.5">
              <span className="num text-[0.6875rem] text-muted">{i + 1}</span>
              <Flag code={g.code} size={14} />
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[0.8125rem]">
                    {g.country}
                    <span className="num ml-1.5 text-[0.6875rem] text-muted">{g.code}</span>
                  </span>
                </div>
                <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-subtle">
                  <div
                    className="bar-grow h-full rounded-full bg-accent"
                    style={{
                      width: `${(g.count / max) * 100}%`,
                      animationDelay: `${150 + i * 40}ms`,
                      boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.08)",
                    }}
                  />
                </div>
              </div>
              <div className="num w-[4.625rem] text-right leading-tight">
                <span className="text-[0.8125rem] font-medium">{fmtNum(g.count)}</span>
                <span className="ml-1.5 text-[0.6875rem] text-muted">{pct(g.count, o.total)}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
