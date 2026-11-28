"use client";
import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Filter state lives in the address. Every change is built on the newest address that was asked for,
 * not on the last one that finished loading, so two quick clicks (an advertiser, then a status) can
 * never overwrite each other. While results are loading the page is marked `data-filtering`, which
 * blurs the results and shows an "Updating" note instead of leaving old rows looking final.
 */
export function useUrlParams() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const latest = useRef(sp.toString());

  useEffect(() => {
    if (!pending) latest.current = sp.toString();
  }, [sp, pending]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-filtering", pending);
    return () => document.documentElement.removeAttribute("data-filtering");
  }, [pending]);

  const go = (qs: string) => {
    latest.current = qs;
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  /** Sets or clears the given parameters, keeping every other one. */
  const push = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(latest.current);
    for (const [k, v] of Object.entries(patch)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    go(next.toString());
  };

  /** Clears everything except the parameters named in `keep`. */
  const reset = (keep: string[] = []) => {
    const next = new URLSearchParams();
    for (const k of keep) {
      const v = new URLSearchParams(latest.current).get(k);
      if (v) next.set(k, v);
    }
    go(next.toString());
  };

  return { sp, pending, push, reset, pathname };
}
