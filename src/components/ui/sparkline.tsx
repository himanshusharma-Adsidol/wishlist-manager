export function Sparkline({
  values,
  width = 96,
  height = 32,
  fill = true,
}: {
  values: number[];
  width?: number;
  height?: number;
  fill?: boolean;
}) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const range = max - min || 1;
  const pad = 2;
  const pts = values.map((v, i) => [
    pad + (i / (values.length - 1)) * (width - pad * 2),
    height - pad - ((v - min) / range) * (height - pad * 2 - 2) - 1,
  ]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const area = `${d} L${pts[pts.length - 1][0].toFixed(1)} ${height} L${pts[0][0].toFixed(1)} ${height} Z`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="overflow-visible">
      {fill && <path d={area} fill="var(--accent)" opacity="0.28" className="fade" />}
      <path
        d={d}
        fill="none"
        stroke="var(--spark)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        pathLength={1}
        className="spark-line"
      />
    </svg>
  );
}

/** Tiny bar activity strip. */
export function MiniBars({ values, width = 64, height = 20 }: { values: number[]; width?: number; height?: number }) {
  const max = Math.max(...values, 1);
  const gap = 2;
  const bw = (width - gap * (values.length - 1)) / values.length;
  return (
    <svg width={width} height={height} aria-hidden>
      {values.map((v, i) => {
        const h = Math.max(v ? 2 : 1, (v / max) * height);
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={height - h}
            width={bw}
            height={h}
            rx={1}
            fill={v ? "var(--spark)" : "var(--line-strong)"}
            opacity={v ? 0.85 : 0.6}
          />
        );
      })}
    </svg>
  );
}
