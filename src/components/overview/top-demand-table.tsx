import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { Flag } from "@/components/ui/flag";
import { PlatformLinks } from "@/components/ui/platform-links";
import { VerticalChip } from "@/components/ui/vertical-chip";
import { fmtDate } from "@/lib/format";
import type { Offer } from "@/lib/types";

function storeUrl(o: Offer) {
  return o.iosUrl || o.androidUrl || null;
}

export function TopDemandTable({ rows }: { rows: Offer[] }) {
  const max = Math.max(...rows.map((r) => r.publisherCount), 1);
  return (
    <Card
      title="Top demand"
      subtitle="Apps requested by the most publishers"
      delay={180}
      bodyClass="!px-0 !pb-1"
      action={
        <Link href="/top-demand" className="inline-flex items-center gap-1 text-[0.75rem] text-muted hover:text-ink">
          View all <ArrowUpRight size={12} />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <div className="px-5 pb-4">
          <EmptyState height={200} />
        </div>
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[53.75rem] border-collapse text-[0.8125rem]">
            <thead>
              <tr className="border-y border-line text-left">
                {["App", "Geos", "Vertical", "Platform", "Publishers", "Last requested"].map((h, i) => (
                  <th
                    key={h}
                    className={`label-caps h-8 whitespace-nowrap px-3 font-medium first:pl-5 last:pr-5 ${i === 5 ? "text-right" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const url = storeUrl(o);
                const shown = o.geos.slice(0, 4);
                const extra = o.geos.length - shown.length;
                return (
                  <tr key={o.id} className="group border-b border-line last:border-0 hover:bg-hover">
                    <td className="h-[3.25rem] px-3 pl-5">
                      <div className="flex items-center gap-3">
                        <AppIcon src={o.iconUrl} name={o.appName} size={32} />
                        <div className="min-w-0 leading-tight">
                          {url ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium hover:underline decoration-line-strong underline-offset-4"
                            >
                              <span className="truncate">{o.appName}</span>
                              <ArrowUpRight size={12} className="shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                            </a>
                          ) : (
                            <span className="font-medium">{o.appName}</span>
                          )}
                          <div className="max-w-[13.75rem] truncate text-[0.75rem] text-muted">{o.developer ?? "Unknown developer"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-1.5">
                        {shown.map((g) => (
                          <Flag key={g} code={g} size={13} />
                        ))}
                        {extra > 0 && <span className="num text-[0.6875rem] text-muted">+{extra}</span>}
                      </div>
                    </td>
                    <td className="px-3">
                      <VerticalChip name={o.vertical} />
                    </td>
                    <td className="px-3">
                      <PlatformLinks o={o} />
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-2.5">
                        <span className="num w-4 text-right font-medium">{o.publisherCount}</span>
                        <div className="h-[5px] w-[4.5rem] overflow-hidden rounded-full bg-subtle">
                          <div
                            className="bar-grow h-full rounded-full bg-accent"
                            style={{ width: `${(o.publisherCount / max) * 100}%`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.08)" }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="num px-3 pr-5 text-right text-[0.7812rem] text-muted">{fmtDate(o.lastRequested)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
