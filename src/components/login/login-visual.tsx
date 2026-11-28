import Image from "next/image";

/** Purely decorative: abstract demand signal. It shows no real data, since this page is public. */
const BARS = Array.from({ length: 34 }, (_, i) => {
  const a = Math.sin(i * 1.7) * 0.5 + 0.5;
  const b = Math.sin(i * 0.61 + 2) * 0.5 + 0.5;
  return { lo: 0.14 + a * 0.3, hi: 0.42 + b * 0.58, dur: 3.2 + ((i * 7) % 11) * 0.34, delay: -((i * 13) % 17) * 0.4 };
});
const CODES = ["US", "IN", "BR", "MX", "ID", "UK", "TR", "DE", "PH", "NG", "AE", "TH"];
// One lane per chip so they never overlap; start times are spread across the loop.
const CHIPS = CODES.map((code, i) => ({ code, left: 4 + ((i * 5) % 12) * 7.7, dur: 15 + (i % 4) * 1.5, delay: -(i * 1.37 + (i % 3) * 2.1) }));
const RINGS = [
  { size: 15, dur: 38, dots: ["#84CC16", "#3B82F6"] },
  { size: 23, dur: 56, dots: ["#8B5CF6", "#F59E0B", "#14B8A6"] },
  { size: 31, dur: 80, dots: ["#F43F5E", "#D946EF", "#F97316", "#C6F432"] },
];

export function LoginVisual() {
  return (
    <div className="lg-stage relative hidden overflow-hidden bg-[#0c0a09] text-white lg:block" aria-hidden>
      <div className="lg-grid absolute inset-0" />
      <div className="lg-glow absolute left-1/2 top-[42%] h-[46rem] w-[46rem] -translate-x-1/2 -translate-y-1/2 rounded-full" />

      <div className="relative z-10 p-12 xl:p-14">
        <p className="lg-in text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-white/55" style={{ animationDelay: "120ms" }}>
          Adsidol · Private workspace
        </p>
        <h2 className="lg-in mt-4 max-w-[26rem] text-[2.125rem] font-semibold leading-[1.12] tracking-tight" style={{ animationDelay: "200ms" }}>
          Know what every publisher wants to run.
        </h2>
        <p className="lg-in mt-3 max-w-[23rem] text-[0.9375rem] leading-relaxed text-white/60" style={{ animationDelay: "280ms" }}>
          Wishlists from every publisher, organised by geo, vertical and date.
        </p>
      </div>

      <div className="absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2">
        {RINGS.map((r, i) => (
          <div
            key={i}
            className="lg-ring absolute left-1/2 top-1/2 rounded-full border border-white/[0.11]"
            style={{ width: `${r.size}rem`, height: `${r.size}rem`, marginLeft: `${-r.size / 2}rem`, marginTop: `${-r.size / 2}rem`, animationDuration: `${r.dur}s`, animationDirection: i % 2 ? "reverse" : "normal" }}
          >
            {r.dots.map((c, k) => (
              <span
                key={k}
                className="absolute left-1/2 top-1/2 -ml-[0.3125rem] -mt-[0.3125rem] h-2.5 w-2.5 rounded-[3px]"
                style={{ background: c, transform: `rotate(${(360 / r.dots.length) * k + i * 40}deg) translateX(${r.size / 2}rem)`, boxShadow: `0 0 18px ${c}99` }}
              />
            ))}
          </div>
        ))}
        <div className="lg-core relative flex h-[6.5rem] w-[6.5rem] items-center justify-center rounded-full border border-white/15 bg-white/[0.04] backdrop-blur-sm">
          <Image src="/brand/adsidol-mark-white.png" alt="" width={46} height={40} className="h-10 w-auto" priority />
        </div>
      </div>

      {CHIPS.map((c) => (
        <span
          key={c.code}
          className="lg-chip num absolute bottom-[20%] rounded-[5px] border border-white/15 bg-white/[0.06] px-2 py-1 text-[0.6875rem] font-medium tracking-wide text-white/80"
          style={{ left: `${c.left}%`, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}
        >
          {c.code}
        </span>
      ))}

      <div className="absolute inset-x-0 bottom-0 flex h-[24%] items-end gap-[0.45%] px-[3%]">
        {BARS.map((b, i) => (
          <span
            key={i}
            className="lg-bar h-full flex-1 origin-bottom rounded-t-[3px]"
            style={{ ["--lo" as string]: b.lo, ["--hi" as string]: b.hi, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[10%] bg-gradient-to-t from-[#0c0a09] to-transparent" />
    </div>
  );
}
