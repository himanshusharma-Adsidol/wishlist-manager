"use client";
import { useState } from "react";

export function AppIcon({ src, size = 32, name }: { src: string | null; size?: number; name: string }) {
  const [failed, setFailed] = useState(false);
  const r = Math.round(size * 0.225);
  if (!src || failed) {
    return (
      <span
        aria-label={name}
        className="inline-block shrink-0 border border-line bg-subtle"
        style={{ width: size, height: size, borderRadius: r }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="shrink-0 bg-subtle object-cover ring-1 ring-black/10 dark:ring-white/10"
      style={{ width: size, height: size, borderRadius: r }}
    />
  );
}
