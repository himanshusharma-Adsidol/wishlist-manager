"use client";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Popover } from "@/components/ui/popover";

const KEY = "wm-accent";
export const DEFAULT_ACCENT = "#c6f432";
const PRESETS = [
  { name: "Lime", hex: "#c6f432" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Indigo", hex: "#6366f1" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "Green", hex: "#22c55e" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Orange", hex: "#f97316" },
  { name: "Rose", hex: "#f43f5e" },
  { name: "Ink", hex: "#0c0a09" },
];

/** Black or white text, whichever reads better on the given colour. */
function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0c0a09" : "#ffffff";
}

function apply(hex: string) {
  const el = document.documentElement;
  el.style.setProperty("--accent", hex);
  el.style.setProperty("--accent-ink", inkOn(hex));
}

export function AccentPicker() {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState(DEFAULT_ACCENT);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved && /^#[0-9a-f]{6}$/i.test(saved)) setHex(saved.toLowerCase());
    } catch {}
  }, []);

  const choose = (next: string) => {
    const v = next.toLowerCase();
    setHex(v);
    apply(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {}
  };

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Change chart colour"
        aria-expanded={open}
        title="Chart colour"
        className="flex h-9 items-center gap-2 rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] font-medium text-ink transition-colors hover:border-ink/40"
      >
        <span className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10" style={{ background: hex }} />
        <span className="hidden xl:inline">Colour</span>
      </button>
      <Popover anchor={box} open={open} onClose={() => setOpen(false)} width={14.5} want={260} align="right" className="p-3">
          <p className="text-[0.8125rem] font-medium">Chart colour</p>
          <p className="mt-0.5 text-[0.75rem] text-muted">Used for bars, highlights and badges.</p>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.hex}
                onClick={() => choose(p.hex)}
                aria-label={p.name}
                title={p.name}
                className="flex h-8 items-center justify-center rounded-ctl ring-1 ring-black/10 transition-transform hover:scale-105"
                style={{ background: p.hex, color: inkOn(p.hex) }}
              >
                {hex === p.hex && <Check size={14} strokeWidth={2.5} />}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-[0.8125rem]">
            <span>Custom</span>
            <span className="flex items-center gap-2">
              <span className="num text-[0.75rem] uppercase text-muted">{hex}</span>
              <input
                type="color"
                value={hex}
                onChange={(e) => choose(e.target.value)}
                className="h-7 w-9 cursor-pointer rounded-[5px] border border-line bg-surface p-0.5"
              />
            </span>
          </label>
          {hex !== DEFAULT_ACCENT && (
            <button onClick={() => choose(DEFAULT_ACCENT)} className="mt-2 text-[0.75rem] text-muted underline-offset-2 hover:text-ink hover:underline">
              Reset to default
            </button>
          )}
      </Popover>
    </div>
  );
}
