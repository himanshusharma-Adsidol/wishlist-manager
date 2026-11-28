"use client";
import { Check, ChevronDown, Search } from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { Popover } from "./popover";

export interface Option {
  value: string;
  label: string;
  hint?: string;
  prefix?: ReactNode;
}

export function MultiSelect({
  label,
  options,
  selected: selectedProp,
  onChange,
  searchPlaceholder,
  width = 264,
  icon,
}: {
  icon?: ReactNode;
  label: string;
  options: Option[];
  selected: string[];
  onChange: (v: string[]) => void;
  searchPlaceholder?: string;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState(selectedProp);
  const key = selectedProp.join("\u0000");
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    // The address changed (Clear, back button, another filter): follow it.
    setSeen(key);
    setSelected(selectedProp);
  }
  const ref = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => (o.label + " " + o.value).toLowerCase().includes(s)) : options;
  }, [q, options]);

  const toggle = (v: string) => {
    // Work from the latest local choice, not the address (which updates a moment later),
    // so several quick clicks all count.
    const next = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
    setSelected(next);
    onChange(next);
  };
  const active = selected.length > 0;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex h-9 items-center gap-2 rounded-ctl border bg-surface px-3 text-[0.8125rem] font-medium text-ink transition-colors duration-150 hover:border-ink/40 ${
          active || open ? "border-ink/55" : "border-line-strong"
        }`}
      >
        {icon && <span className="text-muted">{icon}</span>}
        <span>{label}</span>
        {active && (
          <span className="num rounded-[4px] bg-accent px-1.5 text-[0.6875rem] font-medium leading-[1.125rem] text-accent-ink">
            {selected.length}
          </span>
        )}
        <ChevronDown size={14} className="text-muted" />
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={width / 16} want={420}>
        {(room) => (
          <>
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search size={14} className="text-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder ?? `Search ${label.toLowerCase()}`}
              className="h-9 w-full bg-transparent text-[0.8125rem] outline-none placeholder:text-muted"
            />
          </div>
          <ul role="listbox" aria-multiselectable className="scroll-thin overflow-y-auto p-1" style={{ maxHeight: Math.max(96, Math.min(350, room - 90)) }}>
            {shown.length === 0 && <li className="px-3 py-6 text-center text-[0.75rem] text-muted">No matches</li>}
            {shown.map((o) => {
              const on = selected.includes(o.value);
              return (
                <li key={o.value}>
                  <button
                    role="option"
                    aria-selected={on}
                    onClick={() => toggle(o.value)}
                    className="flex w-full items-center gap-2.5 rounded-[5px] px-2 py-1.5 text-left text-[0.8125rem] hover:bg-hover"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
                        on ? "border-transparent bg-primary text-primary-fg" : "border-line-strong"
                      }`}
                    >
                      {on && <Check size={11} strokeWidth={3} />}
                    </span>
                    {o.prefix}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="num text-[0.75rem] text-muted">{o.hint}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {active && (
            <div className="border-t border-line p-1">
              <button
                onClick={() => onChange([])}
                className="w-full rounded-[5px] px-2 py-1.5 text-left text-[0.75rem] text-muted hover:bg-hover hover:text-ink"
              >
                Clear selection
              </button>
            </div>
          )}
          </>
        )}
      </Popover>
    </div>
  );
}
