"use client";

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  size?: "sm" | "md";
  ariaLabel?: string;
}) {
  const h = size === "sm" ? "h-7 text-[0.75rem]" : "h-[1.875rem] text-[0.8125rem]";
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex rounded-ctl border border-line bg-subtle p-[3px] shadow-[inset_0_1px_2px_rgb(12_10_9/0.05)]"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`${h} rounded-[4px] px-3 font-medium transition-colors duration-150 ${
              active
                ? "bg-primary text-primary-fg shadow-[0_1px_2px_rgb(12_10_9/0.25)]"
                : "text-muted hover:bg-surface/70 hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
