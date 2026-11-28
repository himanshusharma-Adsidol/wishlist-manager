import { Globe } from "lucide-react";

const ALIAS: Record<string, string> = { UK: "gb" };

export function Flag({ code, size = 16, className = "" }: { code: string; size?: number; className?: string }) {
  if (code === "WW") {
    return <Globe size={size} strokeWidth={1.6} className={`shrink-0 text-muted ${className}`} aria-label="Worldwide" />;
  }
  const c = (ALIAS[code] ?? code).toLowerCase();
  return (
    <span
      className={`fi fi-${c} shrink-0 rounded-[2px] ${className}`}
      style={{ width: size * 1.333, height: size, boxShadow: "0 0 0 1px rgb(0 0 0 / 0.1)", backgroundSize: "cover" }}
      title={code}
      role="img"
      aria-label={code}
    />
  );
}
