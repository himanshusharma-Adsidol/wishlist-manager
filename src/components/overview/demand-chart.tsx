"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { Segmented } from "@/components/ui/segmented";
import { fmtDateLong, fmtNum } from "@/lib/format";
import type { DayPoint } from "@/lib/stats";

type Mode = "offers" | "lines";

export function DemandChart({ series, total, uploads, lines }: { series: DayPoint[]; total: number; uploads: number; lines: number }) {
  const [mode, setMode] = useState<Mode>("offers");
  const key = mode;
  const sum = mode === "offers" ? series.reduce((s, d) => s + d.offers, 0) : lines;
  const peak = series.reduce((b, d) => (d[key] > b[key] ? d : b), series[0]);
  const empty = total === 0 || series.every((d) => d[key] === 0);

  return (
    <Card
      title="Demand over time"
      subtitle={mode === "offers" ? "Offers first requested, per day" : "Wishlist lines uploaded, per day"}
      action={
        <Segmented
          size="sm"
          ariaLabel="Series"
          value={mode}
          onChange={setMode}
          options={[
            { value: "offers", label: "Offers" },
            { value: "lines", label: "Upload lines" },
          ]}
        />
      }
      className="h-full"
    >
      <div className="mb-3 flex items-baseline gap-6">
        <div>
          <span className="num text-[1.5rem] font-medium tracking-tight">{fmtNum(sum)}</span>
          <span className="ml-2 text-[0.75rem] text-muted">{mode === "offers" ? "new offers" : `lines across ${uploads} uploads`}</span>
        </div>
        {!empty && peak && (
          <div className="text-[0.75rem] text-muted">
            Peak <span className="num text-ink">{peak[key]}</span> on <span className="num text-ink">{peak.label}</span>
          </div>
        )}
      </div>
      {empty ? (
        <EmptyState height={248} />
      ) : (
        <div className="h-[15.5rem] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={series} barCategoryGap="22%" margin={{ top: 6, right: 20, left: -8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 4" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: "var(--line)" }}
                tick={{ fontSize: 14, fill: "var(--muted)", fontFamily: "var(--font-geist-mono)" }}
                interval="preserveStartEnd"
                minTickGap={36}
                tickMargin={8}
              />
              <YAxis
                width={44}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                tickCount={5}
                tick={{ fontSize: 14, fill: "var(--muted)", fontFamily: "var(--font-geist-mono)" }}
              />
              <Tooltip
                cursor={{ fill: "var(--hover)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as DayPoint;
                  return (
                    <div className="rounded-card border border-line bg-surface px-3 py-2 text-[0.75rem] shadow-[0_8px_24px_-8px_rgb(0_0_0/0.25)]">
                      <p className="num mb-1 text-muted">{fmtDateLong(d.date)}</p>
                      <p className="flex items-center justify-between gap-6">
                        <span>New offers</span>
                        <span className="num font-medium">{d.offers}</span>
                      </p>
                      <p className="flex items-center justify-between gap-6">
                        <span>Upload lines</span>
                        <span className="num font-medium">{d.lines}</span>
                      </p>
                    </div>
                  );
                }}
              />
              <Bar
                key={mode}
                dataKey={key}
                fill="var(--accent)"
                stroke="var(--chart-stroke)"
                strokeWidth={0.75}
                radius={[3, 3, 0, 0]}
                maxBarSize={22}
                isAnimationActive
                animationDuration={600}
                animationEasing="ease-out"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
