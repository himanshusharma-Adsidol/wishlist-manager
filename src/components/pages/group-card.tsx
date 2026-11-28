import Link from "next/link";
import type { ReactNode } from "react";
import { AppIcon } from "@/components/ui/app-icon";
import { fmtNum, pct } from "@/lib/format";
import type { Offer } from "@/lib/types";

/** A clickable summary card for one geo or one vertical. */
export function GroupCard({
  href,
  lead,
  title,
  sub,
  offers,
  total,
  max,
  facts,
  delay = 0,
}: {
  href: string;
  lead: ReactNode;
  title: string;
  sub?: string;
  offers: Offer[];
  total: number;
  max: number;
  facts: { label: string; value: ReactNode }[];
  delay?: number;
}) {
  const top = [...offers].sort((a, b) => b.publisherCount - a.publisherCount || a.appName.localeCompare(b.appName)).slice(0, 6);
  const pubs = new Set(offers.flatMap((o) => o.publishers)).size;
  return (
    <Link
      href={href}
      className="rise group flex flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-line-strong"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {lead}
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[0.875rem] font-semibold tracking-tight">{title}</p>
            {sub && <p className="num text-[0.6875rem] text-muted">{sub}</p>}
          </div>
        </div>
        <div className="text-right leading-none">
          <p className="num text-[1.5rem] font-medium tracking-tight">{fmtNum(offers.length)}</p>
          <p className="num mt-1 text-[0.6875rem] text-muted">{pct(offers.length, total)} of offers</p>
        </div>
      </div>
      <div className="mt-4 h-[5px] overflow-hidden rounded-full bg-subtle">
        <div className="bar-grow h-full rounded-full bg-accent" style={{ width: `${(offers.length / max) * 100}%`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.08)" }} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-[0.75rem]">
        <div>
          <dt className="text-muted">Publishers</dt>
          <dd className="num mt-0.5 text-[0.8125rem] font-medium">{pubs}</dd>
        </div>
        {facts.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-muted">{f.label}</dt>
            <dd className="mt-0.5 truncate text-[0.8125rem] font-medium">{f.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-center gap-1.5 border-t border-line pt-4">
        {top.map((o) => (
          <span key={o.id} title={`${o.appName} · ${o.publisherCount} publishers`}>
            <AppIcon src={o.iconUrl} name={o.appName} size={28} />
          </span>
        ))}
        {offers.length > top.length && <span className="num ml-1 text-[0.6875rem] text-muted">+{offers.length - top.length}</span>}
        <span className="ml-auto text-[0.75rem] text-muted transition-colors group-hover:text-ink">View offers</span>
      </div>
    </Link>
  );
}

export function topOf<T extends string>(items: T[]): [T, number][] {
  const m = new Map<T, number>();
  items.forEach((i) => m.set(i, (m.get(i) ?? 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
