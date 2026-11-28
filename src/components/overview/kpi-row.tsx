import { Card } from "@/components/ui/card";
import { CountUp } from "@/components/ui/count-up";
import { Ring } from "@/components/ui/ring";
import { MiniBars, Sparkline } from "@/components/ui/sparkline";
import { fmtNum, pct } from "@/lib/format";
import type { Overview } from "@/lib/stats";

function Kpi({
  label,
  value,
  caption,
  visual,
  delay,
}: {
  label: string;
  value: number;
  caption: string;
  visual: React.ReactNode;
  delay: number;
}) {
  return (
    <Card delay={delay} bodyClass="!pt-4 !pb-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-caps">{label}</p>
          <p className="num mt-2 text-[2.25rem] font-medium leading-none tracking-tight">
            <CountUp value={value} />
          </p>
        </div>
        <div className="flex h-[2.75rem] shrink-0 items-center">{visual}</div>
      </div>
      <p className="mt-3 truncate text-[0.75rem] text-muted">{caption}</p>
    </Card>
  );
}

export function KpiRow({ o, totalAll, uploadsInRange }: { o: Overview; totalAll: number; uploadsInRange: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi
        label="Total offers"
        value={o.total}
        delay={0}
        caption={
          o.total === totalAll
            ? `${fmtNum(uploadsInRange)} uploads logged`
            : `${pct(o.total, totalAll)} of all ${fmtNum(totalAll)} offers`
        }
        visual={<Sparkline values={o.sparkTotal} width={92} height={40} />}
      />
      <Kpi
        label="Active publishers"
        value={o.activePublishers}
        delay={40}
        caption={o.publishers[0] ? `Most active: ${o.publishers[0].name}` : "No publishers in range"}
        visual={<MiniBars values={o.publishers.map((p) => p.count)} width={72} height={36} />}
      />
      <Kpi
        label="Geos covered"
        value={o.geosCovered}
        delay={80}
        caption={o.topGeos[0] ? `Most requested: ${o.topGeos[0].country}` : "No geos in range"}
        visual={<MiniBars values={o.topGeos.map((g) => g.count)} width={72} height={36} />}
      />
      <Kpi
        label="Multi-publisher offers"
        value={o.multiPublisher}
        delay={120}
        caption={`${pct(o.multiPublisher, o.total)} requested by 2+ publishers`}
        visual={<Ring value={o.total ? o.multiPublisher / o.total : 0} size={44} stroke={5} />}
      />
    </div>
  );
}
