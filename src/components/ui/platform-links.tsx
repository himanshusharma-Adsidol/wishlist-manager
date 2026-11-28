"use client";
import type { Offer } from "@/lib/types";

/** "iOS" and "Android" as links to the app's store pages; plain text when no link is on file. */
export function PlatformLinks({ o }: { o: Pick<Offer, "platform" | "iosUrl" | "androidUrl" | "appName"> }) {
  const parts: { label: string; url: string | null; store: string }[] = [];
  if (o.platform !== "android") parts.push({ label: "iOS", url: o.iosUrl, store: "App Store" });
  if (o.platform !== "ios") parts.push({ label: "Android", url: o.androidUrl, store: "Play Store" });
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[0.75rem]">
      {parts.map((p, i) => (
        <span key={p.label} className="inline-flex items-center gap-1.5">
          {i > 0 && <span className="text-muted">+</span>}
          {p.url ? (
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Open ${o.appName} on the ${p.store}`}
              className="font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink"
            >
              {p.label}
            </a>
          ) : (
            <span className="text-muted" title={`No ${p.store} link on file`}>
              {p.label}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
