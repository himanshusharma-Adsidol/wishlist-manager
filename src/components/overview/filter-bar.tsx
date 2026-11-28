"use client";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { useUrlParams } from "@/lib/use-url-params";
import { Globe, Layers, SlidersHorizontal, Users } from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";
import { Segmented } from "@/components/ui/segmented";
import { Flag } from "@/components/ui/flag";
import { VerticalDot } from "@/components/ui/vertical-chip";

export interface FilterOptions {
  geos: { code: string; country: string; count: number }[];
  verticals: { name: string; count: number }[];
  publishers: { name: string; count: number }[];
  dataStart: string;
  dataEnd: string;
}

const RANGES = [
  { value: "7d", label: "7d" },
  { value: "14d", label: "14d" },
  { value: "30d", label: "30d" },
  { value: "all", label: "All" },
] as const;

export function FilterBar({
  options,
  range,
  span,
  active,
}: {
  options: FilterOptions;
  range: string;
  span: { from: string; to: string };
  active: boolean;
}) {
  const { sp, pending, push, reset } = useUrlParams();

  const get = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  const setList = (k: string) => (v: string[]) => push({ [k]: v.join(",") });
  const platform = (sp.get("platform") as "ios" | "android" | "both" | null) ?? "all";

  return (
    <div data-filterbar className={`fade relative z-10 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface px-3 py-2.5 transition-opacity ${pending ? "opacity-70" : ""}`}>
      <span className="label-caps mr-1 hidden items-center gap-1.5 pl-1 xl:inline-flex">
        <SlidersHorizontal size={13} /> Filters
      </span>
      <Segmented
        ariaLabel="Date range"
        value={range === "custom" ? ("" as never) : (range as "7d")}
        options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
        onChange={(v) => push({ range: v === "all" ? null : v, from: null, to: null })}
      />
      <DateRangePicker
        from={span.from}
        to={span.to}
        dataStart={options.dataStart}
        dataEnd={options.dataEnd}
        highlight={range === "custom"}
        onApply={(r) => push(r ? { range: null, from: r.from, to: r.to } : { range: null, from: null, to: null })}
      />

      <span className="mx-1 hidden h-6 w-px bg-line-strong md:block" />

      <MultiSelect
        label="Geo"
        icon={<Globe size={14} />}
        selected={get("geo")}
        onChange={setList("geo")}
        searchPlaceholder="Search country or code"
        options={options.geos.map((g) => ({
          value: g.code,
          label: g.country,
          hint: String(g.count),
          prefix: <Flag code={g.code} size={12} />,
        }))}
      />
      <MultiSelect
        label="Vertical"
        icon={<Layers size={14} />}
        selected={get("vertical")}
        onChange={setList("vertical")}
        options={options.verticals.map((v) => ({
          value: v.name,
          label: v.name,
          hint: String(v.count),
          prefix: <VerticalDot name={v.name} />,
        }))}
      />
      <MultiSelect
        label="Publisher"
        icon={<Users size={14} />}
        selected={get("publisher")}
        onChange={setList("publisher")}
        options={options.publishers.map((p) => ({ value: p.name, label: p.name, hint: String(p.count) }))}
      />

      <span className="mx-1 hidden h-6 w-px bg-line-strong md:block" />

      <Segmented
        ariaLabel="Platform"
        value={platform}
        options={[
          { value: "all", label: "All" },
          { value: "ios", label: "iOS" },
          { value: "android", label: "Android" },
          { value: "both", label: "Both" },
        ]}
        onChange={(v) => push({ platform: v === "all" ? null : v })}
      />

      {active && (
        <button
          onClick={() => reset()}
          className="ml-auto h-8 rounded-ctl px-2.5 text-[0.8125rem] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:bg-hover hover:decoration-ink"
        >
          Clear
        </button>
      )}
    </div>
  );
}
