"use client";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { VerticalDot } from "@/components/ui/vertical-chip";
import { fmtNum, pct } from "@/lib/format";
import { verticalColor } from "@/lib/verticals";

export function VerticalsCard({ data, total }: { data: { name: string; count: number }[]; total: number }) {
  return (
    <Card title="Verticals" subtitle="Share of offers" delay={140} className="h-full">
      {data.length === 0 ? (
        <EmptyState height={240} />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="relative mx-auto h-[10.5rem] w-[10.5rem]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={80}
                  paddingAngle={2}
                  cornerRadius={3}
                  stroke="var(--surface)"
                  strokeWidth={0}
                  startAngle={90}
                  endAngle={-270}
                  animationDuration={800}
                >
                  {data.map((d) => (
                    <Cell key={d.name} fill={verticalColor(d.name)} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as { name: string; count: number };
                    return (
                      <div className="rounded-card border border-line bg-surface px-3 py-2 text-[0.75rem] shadow-[0_8px_24px_-8px_rgb(0_0_0/0.25)]">
                        <p className="flex items-center gap-2">
                          <VerticalDot name={d.name} />
                          {d.name}
                        </p>
                        <p className="num mt-0.5 text-muted">
                          {fmtNum(d.count)} offers · {pct(d.count, total)}
                        </p>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="num text-[1.5rem] font-medium leading-none">{fmtNum(total)}</span>
              <span className="mt-1 text-[0.6875rem] text-muted">offers</span>
            </div>
          </div>
          <ul className="space-y-1.5">
            {data.slice(0, 7).map((d) => (
              <li key={d.name} className="flex items-center gap-2 text-[0.8125rem]">
                <VerticalDot name={d.name} size={9} />
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <span className="num w-9 text-right text-[0.75rem] text-muted">{pct(d.count, total)}</span>
                <span className="num w-9 text-right font-medium">{fmtNum(d.count)}</span>
              </li>
            ))}
            {data.length > 7 && (
              <li className="flex items-center gap-2 text-[0.75rem] text-muted">
                <span className="h-[0.5625rem] w-[0.5625rem] rounded-[2px] border border-line-strong" />
                <span className="flex-1">{data.length - 7} more</span>
                <span className="num">{fmtNum(data.slice(7).reduce((s, d) => s + d.count, 0))}</span>
              </li>
            )}
          </ul>
        </div>
      )}
    </Card>
  );
}
