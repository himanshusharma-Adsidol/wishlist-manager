"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import { Popover } from "@/components/ui/popover";

/** A publisher's name with a rename control. Renaming to a name that already exists merges the two. */
export function PublisherName({ name, href, others }: { name: string; href: string; others: string[] }) {
  const router = useRouter();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = value.trim().replace(/\s+/g, " ");
  const mergeInto = others.find((o) => o.toLowerCase() === clean.toLowerCase() && o !== name);
  const suggestions = clean.length >= 2 && clean !== name ? others.filter((o) => o !== name && o.toLowerCase().includes(clean.toLowerCase()) && o !== mergeInto).slice(0, 4) : [];

  const save = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/publishers/rename", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: name, to: clean }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError(((await res?.json().catch(() => ({}))) as { error?: string } | undefined)?.error ?? "That did not save. Try again.");
      return;
    }
    setOpen(false);
    router.refresh();
  };

  return (
    <span ref={anchor} className="relative z-10 inline-flex items-center gap-1.5">
      <Link href={href} className="hover:underline">
        {name}
      </Link>
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setValue(name);
          setError(null);
          setOpen((v) => !v);
        }}
        aria-label={`Rename ${name}`}
        title="Rename"
        className="rounded-[4px] p-1 text-muted opacity-60 transition-opacity hover:bg-subtle hover:text-ink hover:opacity-100 focus-visible:opacity-100"
      >
        <Pencil size={12} />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} width={22} want={260} className="p-3">
        <p className="text-[0.8125rem] font-medium">Rename publisher</p>
        <p className="mt-0.5 text-[0.75rem] text-muted">Changes the name everywhere: wishlists, uploads, matches and filters.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (clean && clean !== name) save();
          }}
          className="mt-3 flex gap-2"
        >
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label="New publisher name"
            className="h-9 min-w-0 flex-1 rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.8125rem] outline-none focus:border-ink"
          />
          <button type="submit" disabled={busy || !clean || clean === name || clean.length < 2} className="inline-flex h-9 items-center gap-1.5 rounded-ctl bg-primary px-3 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-35">
            {busy && <Loader2 size={13} className="animate-spin" />}
            {mergeInto ? "Merge" : "Save"}
          </button>
        </form>
        {mergeInto && (
          <p className="mt-2 rounded-[5px] bg-[#fef3c7] px-2 py-1.5 text-[0.75rem] text-[#92400e]">
            &ldquo;{mergeInto}&rdquo; already exists. Saving merges {name} into it: their wishlists and uploads are combined under one name.
          </p>
        )}
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.75rem]">
            <span className="text-muted">Existing:</span>
            {suggestions.map((s) => (
              <button key={s} onClick={() => setValue(s)} className="rounded-full border border-line px-2 py-0.5 hover:border-line-strong hover:bg-hover">
                {s}
              </button>
            ))}
          </div>
        )}
        {error && <p className="mt-2 text-[0.75rem] text-[#b42318]">{error}</p>}
      </Popover>
    </span>
  );
}
