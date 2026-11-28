"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Loader2, Pencil } from "lucide-react";
import { Popover } from "@/components/ui/popover";
import type { Offer } from "@/lib/types";

const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/**
 * LinkedIn in the offers table: a link when the page is known, a dash when it
 * is not. Clicking the dash (or the pencil next to a link) opens a small box
 * to paste, confirm or remove the page.
 */
export function LinkedinCell({ o }: { o: Offer }) {
  const router = useRouter();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const suggested = o.linkedinStatus === "suggested";
  const who = o.developer ?? o.appName.split(/[:\-–|]/)[0].trim();
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${who} LinkedIn company page`)}`;

  const toggle = () => {
    setValue(o.linkedin ?? "");
    setMsg(null);
    setOpen((v) => !v);
  };
  const save = async (url: string) => {
    setBusy("save");
    setMsg(null);
    const res = await post("/api/linkedin/set", { id: o.id, url });
    setBusy(null);
    if (!res.ok) return setMsg(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not save. Try again.");
    setOpen(false);
    start(() => router.refresh());
  };
  const find = async () => {
    setBusy("find");
    setMsg(null);
    const res = await post("/api/linkedin/find", { ids: [o.id] });
    const j = (await res.json().catch(() => ({}))) as { found?: number };
    setBusy(null);
    if (res.ok && j.found) {
      setOpen(false);
      start(() => router.refresh());
    } else setMsg("Nothing found on the developer's website. Use Search the web and paste the page here.");
  };

  return (
    <span ref={anchor} className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {o.linkedin ? (
        <>
          <a
            href={o.linkedin}
            target="_blank"
            rel="noreferrer"
            title={suggested ? "Found automatically. Open it to check, then confirm with the pencil." : "Open the LinkedIn page"}
            className={`text-[0.75rem] font-medium text-ink underline underline-offset-4 transition-colors hover:decoration-ink ${suggested ? "decoration-dashed decoration-line-strong" : "decoration-line-strong"}`}
          >
            LinkedIn
          </a>
          {suggested && <span className="rounded-[4px] bg-accent px-1 text-[0.625rem] font-medium leading-[1.05rem] text-accent-ink" title="Found automatically, not yet checked by a person">check</span>}
          <button onClick={toggle} aria-label={`Edit LinkedIn page for ${o.appName}`} className="rounded-[4px] p-1 text-muted hover:bg-subtle hover:text-ink">
            <Pencil size={11} />
          </button>
        </>
      ) : (
        <button
          onClick={toggle}
          aria-label={`Add a LinkedIn page for ${o.appName}`}
          title="No LinkedIn page yet. Click to add one."
          className="num -ml-2 h-7 rounded-ctl px-2.5 text-[0.875rem] text-muted hover:bg-subtle hover:text-ink"
        >
          —
        </button>
      )}

      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} width={21} want={260} className="p-3">
        <p className="text-[0.8125rem] font-medium">LinkedIn page</p>
        <p className="mt-0.5 truncate text-[0.75rem] text-muted">{who}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) save(value.trim());
          }}
          className="mt-3 flex gap-2"
        >
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="linkedin.com/company/…"
            aria-label="LinkedIn company page address"
            className="h-9 min-w-0 flex-1 rounded-ctl border border-line-strong bg-surface px-2.5 text-[0.8125rem] outline-none placeholder:text-muted focus:border-ink"
          />
          <button type="submit" disabled={!value.trim() || !!busy} className="inline-flex h-9 items-center gap-1.5 rounded-ctl bg-primary px-3 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-35">
            {busy === "save" ? <Loader2 size={13} className="animate-spin" /> : suggested && value === o.linkedin ? <Check size={13} /> : null}
            {suggested && value === o.linkedin ? "Confirm" : "Save"}
          </button>
        </form>
        {msg && <p className="mt-2 text-[0.75rem] text-[#b42318]">{msg}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-[0.75rem]">
          <a href={searchUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            Search the web <ArrowUpRight size={11} />
          </a>
          {!o.linkedin && (o.iosAppId || o.androidPackage) && (
            <button onClick={find} disabled={!!busy} className="inline-flex items-center gap-1 font-medium underline decoration-line-strong underline-offset-4 hover:decoration-ink disabled:opacity-50">
              {busy === "find" && <Loader2 size={11} className="animate-spin" />} Try to find it
            </button>
          )}
          {o.linkedin && (
            <button onClick={() => save("")} disabled={!!busy} className="ml-auto text-muted hover:text-ink disabled:opacity-50">
              Remove
            </button>
          )}
        </div>
      </Popover>
    </span>
  );
}
