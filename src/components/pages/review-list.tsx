"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Flag } from "@/components/ui/flag";
import { VerticalChip } from "@/components/ui/vertical-chip";
import { fmtDateLong } from "@/lib/format";
import type { ParsedItem, ReviewItem } from "@/lib/types";

const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function Row({ r }: { r: ReviewItem }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [found, setFound] = useState<ParsedItem | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const working = busy || pending;

  const find = async (text: string) => {
    setBusy(true);
    setMsg(null);
    setFound(null);
    try {
      const res = await post("/api/parse", { text });
      const j = (await res.json().catch(() => ({}))) as { items?: ParsedItem[]; error?: string };
      const it = j.items?.[0];
      if (!res.ok || !it) setMsg(j.error ?? "Nothing could be read from that. Paste a Play Store or App Store link, or the app's exact name.");
      else setFound(it);
    } finally {
      setBusy(false);
    }
  };
  const close = (action: "add" | "dismiss", item?: ParsedItem) =>
    start(async () => {
      setMsg(null);
      const res = await post("/api/review", { id: r.id, action, item });
      if (!res.ok) setMsg(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not save. Try again.");
      router.refresh();
    });

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="num text-[0.9375rem] font-medium">{r.item}</p>
          <p className="mt-0.5 text-[0.75rem] text-muted">
            {r.publisher} · <span className="num">{fmtDateLong(r.date)}</span> · {r.issue}
          </p>
        </div>
        <button onClick={() => close("dismiss")} disabled={working} className="h-8 rounded-ctl px-2.5 text-[0.75rem] text-muted hover:bg-hover hover:text-ink disabled:opacity-40">
          Dismiss
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) find(value.trim());
        }}
        className="mt-3 flex flex-wrap items-center gap-2"
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste a store link, or type the correct app name"
          aria-label={`Store link or name for ${r.item}`}
          className="h-8 min-w-[16rem] flex-1 rounded-ctl border border-line bg-surface px-3 text-[0.8125rem] outline-none placeholder:text-muted hover:border-line-strong focus:border-ink"
        />
        <button type="submit" disabled={working || !value.trim()} className="inline-flex h-8 items-center gap-1.5 rounded-ctl bg-primary px-3 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-35">
          {busy && <Loader2 size={13} className="animate-spin" />} Find app
        </button>
        <button type="button" onClick={() => find(r.item)} disabled={working} className="h-8 rounded-ctl border border-line px-3 text-[0.8125rem] font-medium hover:border-line-strong hover:bg-hover disabled:opacity-40">
          Keep the name as written
        </button>
      </form>

      {msg && <p className="mt-2 text-[0.75rem] text-[#b42318]">{msg}</p>}
      {found && (
        <div className="fade mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-page p-3">
          <AppIcon src={found.iconUrl} name={found.appName} size={36} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[0.8125rem] font-medium">{found.appName}</p>
            <p className="truncate text-[0.75rem] text-muted">
              {found.match === "none" ? "Not found in a store. It will be saved by name only." : (found.developer ?? "Found in the store")}
            </p>
          </div>
          <span className="flex items-center gap-1.5">{found.geos.map((g) => <Flag key={g} code={g} size={12} />)}</span>
          <VerticalChip name={found.vertical} />
          <button onClick={() => close("add", found)} disabled={working} className="inline-flex h-8 items-center gap-1.5 rounded-ctl bg-primary px-3 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-40">
            {pending && <Loader2 size={13} className="animate-spin" />} Add to wishlist
          </button>
        </div>
      )}
    </li>
  );
}

export function ReviewList({ rows }: { rows: ReviewItem[] }) {
  if (!rows.length) {
    return (
      <div className="rise rounded-card border border-dashed border-line px-5 py-16 text-center">
        <p className="text-[0.875rem] font-medium">Nothing needs review</p>
        <p className="mt-1 text-[0.8125rem] text-muted">Lines the parser cannot match to a store land here after an upload.</p>
      </div>
    );
  }
  return (
    <ul className="rise divide-y divide-line rounded-card border border-line bg-surface">
      {rows.map((r) => (
        <Row key={r.id} r={r} />
      ))}
    </ul>
  );
}
