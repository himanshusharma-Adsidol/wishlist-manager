import { verticalColor } from "@/lib/verticals";

export function VerticalDot({ name, size = 8 }: { name: string; size?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-[2px]"
      style={{ width: size, height: size, background: verticalColor(name) }}
      aria-hidden
    />
  );
}

export function VerticalChip({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2 py-[2px] text-[0.75rem] text-ink">
      <VerticalDot name={name} />
      {name}
    </span>
  );
}
