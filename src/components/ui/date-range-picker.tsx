"use client";
import { useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover } from "./popover";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m, d));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
const parts = (s: string) => s.split("-").map(Number) as [number, number, number];
const label = (s: string, year = false) => {
  const [y, m, d] = parts(s);
  return `${SHORT[m - 1]} ${d}${year ? `, ${y}` : ""}`;
};
function todayIso() {
  const n = new Date();
  return iso(n.getFullYear(), n.getMonth(), n.getDate());
}
/** Same day n months back, kept inside that month ("May 31" minus 3 months is "Feb 28"). */
function monthsBack(s: string, n: number) {
  const [y, m, d] = parts(s);
  const last = new Date(Date.UTC(y, m - 1 - n + 1, 0)).getUTCDate();
  return iso(y, m - 1 - n, Math.min(d, last));
}

export interface Preset {
  id: string;
  label: string;
  from: string;
  to: string;
}
/** Calendar presets, worked out from today's date on this computer. "Last 3 months" runs from the same day 3 months ago to today. */
export function presets(dataStart: string, dataEnd: string): Preset[] {
  const t = todayIso();
  const [y, m] = parts(t);
  return [
    { id: "this-month", label: "This month", from: iso(y, m - 1, 1), to: t },
    { id: "last-month", label: "Last month", from: iso(y, m - 2, 1), to: iso(y, m - 1, 0) },
    { id: "last-3", label: "Last 3 months", from: monthsBack(t, 3), to: t },
    { id: "last-6", label: "Last 6 months", from: monthsBack(t, 6), to: t },
    { id: "all", label: "All time", from: dataStart, to: dataEnd },
  ];
}

function Month({
  year,
  month,
  start,
  end,
  hover,
  today,
  dataStart,
  dataEnd,
  onPick,
  onHover,
}: {
  year: number;
  month: number;
  start: string | null;
  end: string | null;
  hover: string | null;
  today: string;
  dataStart: string;
  dataEnd: string;
  onPick: (d: string) => void;
  onHover: (d: string | null) => void;
}) {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lo = start && !end && hover ? (hover < start ? hover : start) : start;
  const hi = start && !end && hover ? (hover < start ? start : hover) : end;
  return (
    <div className="w-[15.75rem]">
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {DAYS.map((d) => (
          <span key={d} className="label-caps pb-1 text-[0.625rem]">{d}</span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = iso(year, month, i + 1);
          const future = d > today;
          const edge = d === lo || d === hi;
          const inside = !!lo && !!hi && d > lo && d < hi;
          const hasData = d >= dataStart && d <= dataEnd;
          return (
            <span key={d} className={`relative flex h-9 items-center justify-center ${inside ? "bg-accent-soft" : ""} ${d === lo && hi && hi !== lo ? "rounded-l-full bg-accent-soft" : ""} ${d === hi && lo && hi !== lo ? "rounded-r-full bg-accent-soft" : ""}`}>
              <button
                type="button"
                disabled={future}
                onClick={() => onPick(d)}
                onMouseEnter={() => onHover(d)}
                aria-label={`${MONTHS[month]} ${i + 1}, ${year}`}
                aria-pressed={edge}
                className={`num relative h-8 w-8 rounded-full text-[0.8125rem] transition-colors ${
                  edge ? "bg-primary font-semibold text-primary-fg" : future ? "cursor-not-allowed text-line-strong" : "text-ink hover:bg-hover"
                } ${d === today && !edge ? "font-semibold underline decoration-2 underline-offset-4" : ""}`}
              >
                {i + 1}
                {hasData && !edge && <span className="absolute bottom-[3px] left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-muted/60" aria-hidden />}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Date range control: presets on the left (This month, Last month, Last 3 and
 * 6 months, All time) and two months of calendar to pick any start and end.
 * Days that hold wishlist data carry a small dot.
 */
export function DateRangePicker({
  from,
  to,
  dataStart,
  dataEnd,
  highlight,
  onApply,
}: {
  from: string;
  to: string;
  dataStart: string;
  dataEnd: string;
  /** Draw the trigger as active (a range other than the default is applied). */
  highlight?: boolean;
  /** `null` means all time. */
  onApply: (range: { from: string; to: string } | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<string | null>(from);
  const [end, setEnd] = useState<string | null>(to);
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState(() => {
    const [y, m] = parts(to);
    return { y, m: m - 2 }; // left month; the right one is the month of `to`
  });
  const today = todayIso();
  const list = useMemo(() => presets(dataStart, dataEnd), [dataStart, dataEnd]);
  const current = list.find((p) => p.from === from && p.to === to);
  const [customMode, setCustomMode] = useState(false);
  const isCustom = customMode || !current;
  const sameYear = parts(from)[0] === parts(to)[0] && parts(to)[0] === parts(today)[0];

  const openIt = () => {
    setStart(from);
    setEnd(to);
    setHover(null);
    const [y, m] = parts(to);
    setView({ y, m: m - 2 });
    setCustomMode(false);
    setOpen((o) => !o);
  };
  const pick = (d: string) => {
    setCustomMode(true);
    if (!start || end) {
      setStart(d);
      setEnd(null);
    } else if (d < start) {
      setEnd(start);
      setStart(d);
    } else setEnd(d);
  };
  const apply = (p?: Preset) => {
    if (p?.id === "all") onApply(null);
    else if (p) onApply({ from: p.from, to: p.to });
    else if (start) onApply({ from: start, to: end ?? start });
    setOpen(false);
  };
  const left = new Date(Date.UTC(view.y, view.m, 1));
  const right = new Date(Date.UTC(view.y, view.m + 1, 1));
  const shift = (n: number) => setView((v) => ({ y: v.y, m: v.m + n }));

  return (
    <div ref={ref} className="relative">
      <button
        onClick={openIt}
        aria-expanded={open}
        title={`${label(from, true)} – ${label(to, true)}`}
        className={`inline-flex h-9 items-center gap-2 rounded-ctl border bg-surface px-3 text-[0.8125rem] font-medium text-ink transition-colors hover:border-ink/40 ${highlight || open ? "border-ink/55" : "border-line-strong"}`}
      >
        <Calendar size={14} className="text-muted" />
        {current && current.id !== "all" ? (
          // A preset shows its name only; the dates are in the tooltip, so the filter bar stays on one line.
          <span suppressHydrationWarning>{current.label}</span>
        ) : (
          <span className="num text-[0.7812rem]" suppressHydrationWarning>
            {label(from, !sameYear)} – {label(to, !sameYear)}
          </span>
        )}
        <ChevronDown size={14} className="text-muted" />
      </button>

      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={45} want={420}>
        <div className="flex">
          <ul className="w-[11.5rem] shrink-0 space-y-0.5 border-r border-line p-2">
            {list.map((p) => {
              const on = !customMode && p.from === from && p.to === to;
              return (
                <li key={p.id}>
                  <button
                    onClick={() => apply(p)}
                    className={`flex w-full flex-col rounded-ctl px-2.5 py-1.5 text-left transition-colors ${on ? "bg-primary text-primary-fg" : "hover:bg-hover"}`}
                  >
                    <span className="text-[0.8125rem] font-medium">{p.label}</span>
                    <span className={`num text-[0.6875rem] ${on ? "opacity-75" : "text-muted"}`} suppressHydrationWarning>
                      {label(p.from, true)} – {label(p.to)}
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="mt-1 border-t border-line pt-1.5">
              <button
                onClick={() => {
                  setCustomMode(true);
                  setStart(null);
                  setEnd(null);
                }}
                className={`flex w-full flex-col rounded-ctl px-2.5 py-1.5 text-left transition-colors ${isCustom ? "bg-primary text-primary-fg" : "hover:bg-hover"}`}
              >
                <span className="text-[0.8125rem] font-medium">Custom</span>
                <span className={`text-[0.6875rem] ${isCustom ? "opacity-75" : "text-muted"}`}>Pick any start and end on the calendar</span>
              </button>
            </li>
          </ul>
          <div className="min-w-0 flex-1 p-3" onMouseLeave={() => setHover(null)}>
            <div className="mb-2 flex items-center justify-between">
              <button onClick={() => shift(-1)} aria-label="Previous month" className="flex h-8 w-8 items-center justify-center rounded-ctl border border-line-strong hover:bg-hover">
                <ChevronLeft size={15} />
              </button>
              <div className="flex flex-1 justify-around text-[0.8125rem] font-semibold">
                <span>
                  {MONTHS[left.getUTCMonth()]} {left.getUTCFullYear()}
                </span>
                <span className="hidden sm:inline">
                  {MONTHS[right.getUTCMonth()]} {right.getUTCFullYear()}
                </span>
              </div>
              <button onClick={() => shift(1)} aria-label="Next month" className="flex h-8 w-8 items-center justify-center rounded-ctl border border-line-strong hover:bg-hover">
                <ChevronRight size={15} />
              </button>
            </div>
            <div className="flex justify-around gap-4">
              <Month year={left.getUTCFullYear()} month={left.getUTCMonth()} start={start} end={end} hover={hover} today={today} dataStart={dataStart} dataEnd={dataEnd} onPick={pick} onHover={setHover} />
              <div className="hidden sm:block">
                <Month year={right.getUTCFullYear()} month={right.getUTCMonth()} start={start} end={end} hover={hover} today={today} dataStart={dataStart} dataEnd={dataEnd} onPick={pick} onHover={setHover} />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
              <p className="min-w-0 flex-1 text-[0.75rem] text-muted">
                {start ? (
                  <span className="num font-medium text-ink">
                    {label(start, true)} – {end ? label(end, true) : "pick an end date"}
                  </span>
                ) : (
                  "Pick a start date"
                )}
                <span className="block">Dotted days have wishlist data ({label(dataStart)} – {label(dataEnd)}).</span>
              </p>
              <button onClick={() => setOpen(false)} className="h-8 rounded-ctl px-3 text-[0.8125rem] text-muted hover:bg-hover hover:text-ink">
                Cancel
              </button>
              <button onClick={() => apply()} disabled={!start} className="h-8 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-35">
                Apply
              </button>
            </div>
          </div>
        </div>
      </Popover>
    </div>
  );
}
