"use client";
import { useUrlParams } from "@/lib/use-url-params";
import { Building2, Gauge, Globe, MousePointerClick, SlidersHorizontal, Users } from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";
import { Flag } from "@/components/ui/flag";
import { Segmented } from "@/components/ui/segmented";
import { ATTRIBUTION_LABEL, type Attribution } from "@/lib/offer-status";

interface Opt {
  value: string;
  label: string;
  count: number;
}

/** Filter bar for the advertiser and matching pages. Everything lives in the address, so a filtered view can be shared. */
export function UrlFilters({
  advertisers,
  geos,
  publishers,
  toggle,
  view,
  status,
  attribution,
  mmp,
}: {
  /** MMP options with counts. */
  mmp?: Opt[];
  /** CTA / VTA / CTV options with counts. */
  attribution?: Opt[];
  /** Live / Paused counts; the control only shows when the lists hold paused offers. */
  status?: { live: number; paused: number; upcoming: number; hidden?: number; any: boolean; fallback: "all" | "live" };
  advertisers: Opt[];
  geos: Opt[];
  publishers?: Opt[];
  toggle?: { key: string; label: string };
  view?: { key: string; options: { value: string; label: string }[] };
}) {
  const { sp, pending, push, reset } = useUrlParams();
  const get = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  const active = ["advertiser", "geo", "publisher", "q", "status", "attr", "mmp", toggle?.key ?? "_"].some((k) => sp.get(k));

  return (
    <div data-filterbar className={`fade relative z-10 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface px-3 py-2.5 transition-opacity ${pending ? "opacity-70" : ""}`}>
      <span className="label-caps mr-1 hidden items-center gap-1.5 pl-1 xl:inline-flex">
        <SlidersHorizontal size={13} /> Filters
      </span>
      {view && (
        <>
          <Segmented ariaLabel="View" value={sp.get(view.key) ?? view.options[0].value} options={view.options} onChange={(v) => push({ [view.key]: v === view.options[0].value ? null : v })} />
          <span className="mx-1 hidden h-6 w-px bg-line-strong md:block" />
        </>
      )}
      <MultiSelect
        label="Advertiser"
        icon={<Building2 size={14} />}
        selected={get("advertiser")}
        onChange={(v) => push({ advertiser: v.join(",") })}
        options={advertisers.map((a) => ({ value: a.value, label: a.label, hint: String(a.count) }))}
      />
      {publishers && (
        <MultiSelect
          label="Publisher"
          icon={<Users size={14} />}
          selected={get("publisher")}
          onChange={(v) => push({ publisher: v.join(",") })}
          options={publishers.map((a) => ({ value: a.value, label: a.label, hint: String(a.count) }))}
        />
      )}
      <MultiSelect
        label="Geo"
        icon={<Globe size={14} />}
        selected={get("geo")}
        onChange={(v) => push({ geo: v.join(",") })}
        searchPlaceholder="Search country or code"
        options={geos.map((g) => ({ value: g.value, label: g.label, hint: String(g.count), prefix: <Flag code={g.value} size={12} /> }))}
      />
      {attribution && (
        <MultiSelect
          label="Attribution"
          icon={<MousePointerClick size={14} />}
          selected={get("attr")}
          onChange={(v) => push({ attr: v.join(",") })}
          width={300}
          searchPlaceholder="Search CTA, VTA, CTV"
          options={attribution.map((a) => ({ value: a.value, label: ATTRIBUTION_LABEL[a.value as Attribution] ?? a.label, hint: String(a.count) }))}
        />
      )}
      {mmp && (
        <MultiSelect
          label="MMP"
          icon={<Gauge size={14} />}
          selected={get("mmp")}
          onChange={(v) => push({ mmp: v.join(",") })}
          searchPlaceholder="Search MMP"
          options={mmp.map((a) => ({ value: a.value, label: a.label, hint: String(a.count) }))}
        />
      )}
      {status && status.any && (
        <>
          <span className="mx-1 hidden h-6 w-px bg-line-strong md:block" />
          <Segmented
            ariaLabel="Offer status"
            value={sp.get("status") ?? status.fallback}
            onChange={(v) => push({ status: v === status.fallback ? null : v })}
            options={[
              { value: "all", label: `All ${status.live + status.paused + status.upcoming + (status.hidden ?? 0)}` },
              { value: "live", label: `Live ${status.live}` },
              { value: "paused", label: `Paused ${status.paused}` },
              ...(status.upcoming ? [{ value: "upcoming", label: `Upcoming ${status.upcoming}` }] : []),
              ...(status.hidden ? [{ value: "hidden", label: `Hidden ${status.hidden}` }] : []),
            ]}
          />
        </>
      )}
      {toggle && (
        <button
          onClick={() => push({ [toggle.key]: sp.get(toggle.key) ? null : "1" })}
          aria-pressed={!!sp.get(toggle.key)}
          className={`inline-flex h-9 items-center rounded-ctl border px-3 text-[0.8125rem] font-medium transition-colors ${
            sp.get(toggle.key) ? "border-ink bg-primary text-primary-fg" : "border-line-strong bg-surface hover:border-ink/40 hover:bg-hover"
          }`}
        >
          {toggle.label}
        </button>
      )}
      {active && (
        <button
          onClick={() => reset(view ? [view.key] : [])}
          className="ml-auto h-8 rounded-ctl px-2.5 text-[0.8125rem] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:bg-hover hover:decoration-ink"
        >
          Clear
        </button>
      )}
    </div>
  );
}
