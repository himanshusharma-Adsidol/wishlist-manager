"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronDown, FileSpreadsheet, Link2, Loader2, Plus, X } from "lucide-react";
import { Popover } from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";
import { Flag } from "@/components/ui/flag";
import { loadGrid, type Grid } from "@/lib/excel";
import { offersFromGrid, offersFromPaste, type OfferSheet } from "@/lib/offer-sheet";
import { loadCsv } from "@/lib/excel";
import { TEAM } from "@/lib/team";
import type { AdvOffer } from "@/lib/types";

type Source = "excel" | "paste" | "gsheet";
type Preview = Record<string, { publishers: number; app: string; geo: "same" | "other" | "unknown" }>;
const field =
  "h-9 w-full rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] outline-none transition-colors placeholder:text-muted hover:border-ink/40 focus:border-ink";
const PLATFORM = { both: "iOS + Android", ios: "iOS", android: "Android" } as const;
const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export function OfferListSheet({ onClose, advertisers, username }: { onClose: () => void; advertisers: string[]; username: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"input" | "preview" | "done">("input");
  const [source, setSource] = useState<Source>("excel");
  const [adv, setAdv] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [postedBy, setPostedBy] = useState("");
  const [replace, setReplace] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [paste, setPaste] = useState("");
  const [url, setUrl] = useState("");
  const [sheet, setSheet] = useState<OfferSheet | null>(null);
  const [grid, setGrid] = useState<{ grid: Grid; sheet: string; sheets: string[] } | null>(null);
  const [withPaused, setWithPaused] = useState(false);
  const [offers, setOffers] = useState<AdvOffer[]>([]);
  const [readOffers, setReadOffers] = useState<AdvOffer[]>([]);
  const [readGrid, setReadGrid] = useState<Grid | null>(null);
  const [preview, setPreview] = useState<Preview>({});
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<{ advertiser: string; saved: number; matches: number; publishers: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("wm-user") ?? "";
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPostedBy(TEAM.find((n) => n.toLowerCase() === saved.toLowerCase()) ?? TEAM.find((n) => username.toLowerCase().includes(n.toLowerCase())) ?? "");
    } catch {}
  }, [username]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !busy && !open && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose, busy, open]);

  const shown = useMemo(() => advertisers.filter((p) => p.toLowerCase().includes(q.trim().toLowerCase())), [advertisers, q]);
  const canAdd = q.trim().length > 1 && !advertisers.some((p) => p.toLowerCase() === q.trim().toLowerCase());
  const known = advertisers.some((a) => a.toLowerCase() === adv.toLowerCase());
  const hasInput = source === "excel" ? !!sheet : source === "paste" ? !!paste.trim() : !!url.trim();
  const hint = !adv ? "Choose the advertiser" : !postedBy ? "Choose who is posting this" : !hasInput ? (source === "excel" ? "Add an offer list file" : source === "paste" ? "Paste the cells" : "Paste the sheet link") : "";

  async function pickFile(f: File | undefined, wanted?: string) {
    if (!f) return;
    setError(null);
    setBusy("Reading the file");
    try {
      const g = await loadGrid(f, wanted, /offer|active|in-?app|campaign/i);
      setFile(f);
      setGrid(g);
      setSheet(offersFromGrid(g.grid, g.sheet, g.sheets, withPaused));
    } catch (e) {
      setSheet(null);
      setError(e instanceof Error ? e.message : "That file could not be read.");
    } finally {
      setBusy(null);
    }
  }

  async function next() {
    setError(null);
    try {
      let s = sheet;
      let g: Grid | null = null;
      if (source === "excel" && grid) {
        g = grid.grid;
        s = offersFromGrid(grid.grid, grid.sheet, grid.sheets, withPaused);
      }
      if (source === "paste") {
        g = loadCsv(paste);
        s = offersFromPaste(paste, withPaused);
      }
      if (source === "gsheet") {
        setBusy("Opening the Google Sheet");
        const res = await post("/api/advertisers/gsheet", { url });
        const j = (await res.json().catch(() => ({}))) as { text?: string; hidden?: number[]; error?: string };
        if (!res.ok || !j.text) throw new Error(j.error ?? "The sheet could not be opened.");
        g = loadCsv(j.text);
        // Rows the sheet's owner hid or filtered out stay in the list, marked Hidden.
        if (j.hidden?.length) g.hidden = j.hidden;
        s = offersFromGrid(g, "Google Sheet", ["Google Sheet"], withPaused);
      }
      if (!s) return;
      setSheet(s);
      setReadGrid(g);
      setReadOffers(s.offers);
      // Real app names, icons and developers from the store listings, a few at a time.
      let list = s.offers;
      const withIds = list.filter((o) => o.androidPackage || o.iosAppId);
      for (let i = 0; i < withIds.length; i += 25) {
        setBusy(`Looking up app names in the stores · ${Math.min(i + 25, withIds.length)} of ${withIds.length}`);
        const res = await post("/api/advertisers/names", { offers: withIds.slice(i, i + 25) }).catch(() => null);
        const j = res?.ok ? ((await res.json().catch(() => ({}))) as { names?: Record<string, Partial<AdvOffer>> }) : {};
        const names = j.names ?? {};
        list = list.map((o) => (names[o.id] ? { ...o, ...names[o.id], appName: names[o.id].appName || o.appName, category: o.category ?? names[o.id].category ?? null } : o));
      }
      setOffers(list);
      s = { ...s, offers: list };
      setBusy("Checking against publisher wishlists");
      const res = await post("/api/advertisers/preview", { offers: s.offers.map((o) => (o.linkMismatch ? { ...o, androidPackage: null, iosAppId: null } : o)) });
      const j = (await res.json().catch(() => ({}))) as { matches?: Preview };
      setPreview(j.matches ?? {});
      setStep("preview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setError(null);
    setBusy("Saving");
    try {
      try {
        localStorage.setItem("wm-user", postedBy);
      } catch {}
      // The sheet as read, with the preview choices, so the panel can re-read it later without a new upload.
      const keyOf = (o: AdvOffer) => (o.offerId ? `id:${o.offerId}` : `n:${o.name}|${o.geos.join(",")}`).toLowerCase();
      const kept = new Set(offers.map((o) => o.id));
      const before = new Map(readOffers.map((o) => [o.id, o]));
      const raw = readGrid
        ? {
            rows: readGrid
              .slice(0, 7000)
              // Blank rows are kept so the numbers of hidden rows still line up when the sheet is read again.
              .map((row) => (row ?? []).slice(0, 80).map((c) => [c?.text ?? "", c?.link ?? ""])),
            sheet: sheet?.sheet ?? "Sheet",
            includePaused: withPaused,
            removed: readOffers.filter((o) => !kept.has(o.id)).map(keyOf),
            renamed: Object.fromEntries(offers.filter((o) => o.nameLocked && before.get(o.id)).map((o) => [keyOf(o), o.appName])),
            hidden: readGrid.hidden ?? [],
          }
        : null;
      let body: Record<string, unknown> = { advertiser: adv, postedBy, source, fileName: source === "excel" ? file?.name : source === "gsheet" ? url.trim().slice(0, 300) || "Google Sheet" : "Pasted cells", replace, offers, raw };
      if (JSON.stringify(body).length > 4_000_000) body = { ...body, raw: null };
      if (JSON.stringify(body).length > 4_000_000) throw new Error("This list is too large to save in one go (over 4 MB of text). Split it into two files and upload the second with “Add to it”.");
      const res = await post("/api/advertisers/lists", body);
      const j = (await res.json().catch(() => ({}))) as { advertiser?: string; saved?: number; matches?: number; publishers?: number; error?: string };
      if (!res.ok) throw new Error(j.error ?? "The offer list could not be saved.");
      setResult({ advertiser: j.advertiser ?? adv, saved: j.saved ?? 0, matches: j.matches ?? 0, publishers: j.publishers ?? 0 });
      setStep("done");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const matchedCount = offers.filter((o) => preview[o.id]).length;
  const rows = onlyMatched ? offers.filter((o) => preview[o.id]) : offers;
  const patch = (id: string, appName: string) => setOffers((cur) => cur.map((o) => (o.id === id ? { ...o, appName, nameLocked: true } : o)));

  return (
    <div className="fixed inset-0 z-50">
      <div className="fade absolute inset-0 bg-black/40" onClick={() => !busy && onClose()} />
      <aside
        role="dialog"
        aria-label="Upload offer list"
        className={`sheet-in absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-surface shadow-[-24px_0_60px_-24px_rgb(0_0_0/0.3)] transition-[max-width] duration-200 ${step === "preview" ? "max-w-[76rem]" : "max-w-[34rem]"}`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 className="text-[0.9375rem] font-semibold tracking-tight">{step === "preview" ? "Review the offer list" : step === "done" ? "Offer list saved" : "Upload offer list"}</h2>
            <p className="mt-0.5 text-[0.7812rem] text-muted">
              {step === "preview"
                ? `${adv} · ${offers.length} offers read. Fix any app name that looks wrong; matching uses it.`
                : step === "done"
                  ? "Its offers are now matched against publisher wishlists."
                  : "An advertiser's campaign list from Excel, copied cells, or a Google Sheet link."}
            </p>
          </div>
          <button onClick={onClose} disabled={!!busy} aria-label="Close" className="rounded-ctl p-1.5 text-muted hover:bg-hover hover:text-ink disabled:opacity-40">
            <X size={16} />
          </button>
        </header>

        {step === "done" && result && (
          <div className="flex flex-1 flex-col items-start gap-4 px-6 py-8">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-ink">
              <Check size={20} strokeWidth={2.5} />
            </span>
            <div>
              <p className="text-[1.125rem] font-semibold tracking-tight">
                <span className="num">{result.saved}</span> offers saved for {result.advertiser}
              </p>
              <p className="mt-1 text-[0.8125rem] text-muted">
                {result.matches ? (
                  <>
                    <span className="num font-medium text-ink">{result.matches}</span> of them match what{" "}
                    <span className="num font-medium text-ink">{result.publishers}</span> {result.publishers === 1 ? "publisher has" : "publishers have"} asked for.
                  </>
                ) : (
                  "None of them match a publisher wishlist yet. New wishlists are checked against this list automatically."
                )}
              </p>
            </div>
            <div className="flex gap-2">
              {result.matches > 0 && (
                <button
                  onClick={() => {
                    onClose();
                    router.push(`/matches?advertiser=${encodeURIComponent(result.advertiser)}`);
                  }}
                  className="h-9 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90"
                >
                  View matches
                </button>
              )}
              <button
                onClick={() => {
                  onClose();
                  router.push(`/advertisers?advertiser=${encodeURIComponent(result.advertiser)}`);
                }}
                className="h-9 rounded-ctl border border-line-strong bg-surface px-4 text-[0.8125rem] font-medium hover:border-ink/40 hover:bg-hover"
              >
                View offers
              </button>
            </div>
          </div>
        )}

        {step === "input" && (
          <div className="scroll-thin flex-1 space-y-6 overflow-y-auto px-6 py-6">
            <div className="grid grid-cols-2 gap-4">
              <div ref={box}>
                <label className="mb-1.5 block text-[0.8125rem] font-medium">Advertiser</label>
                <button onClick={() => setOpen((o) => !o)} className="flex h-9 w-full items-center justify-between rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] hover:border-ink/40">
                  <span className={`truncate ${adv ? "" : "text-muted"}`}>{adv || "Select or add advertiser"}</span>
                  <ChevronDown size={14} className="shrink-0 text-muted" />
                </button>
                <Popover anchor={box} open={open} onClose={() => setOpen(false)} width="anchor" want={320}>
                  {(room) => (
                    <>
                      <input
                        autoFocus
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (canAdd || shown.length === 1)) {
                            setAdv(canAdd ? q.trim() : shown[0]);
                            setOpen(false);
                            setQ("");
                          }
                        }}
                        placeholder="Search or add new"
                        className="h-9 w-full border-b border-line bg-transparent px-3 text-[0.8125rem] outline-none placeholder:text-muted"
                      />
                      <ul className="scroll-thin overflow-y-auto p-1" style={{ maxHeight: Math.max(96, Math.min(260, room - 60)) }}>
                        {canAdd && (
                          <li>
                            <button
                              onClick={() => {
                                setAdv(q.trim());
                                setOpen(false);
                                setQ("");
                              }}
                              className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[0.8125rem] font-medium hover:bg-hover"
                            >
                              <Plus size={13} /> Add &ldquo;{q.trim()}&rdquo;
                            </button>
                          </li>
                        )}
                        {shown.map((p) => (
                          <li key={p}>
                            <button
                              onClick={() => {
                                setAdv(p);
                                setOpen(false);
                                setQ("");
                              }}
                              className="flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left text-[0.8125rem] hover:bg-hover"
                            >
                              {p}
                              {adv === p && <Check size={13} />}
                            </button>
                          </li>
                        ))}
                        {!shown.length && !canAdd && <li className="px-2 py-3 text-[0.75rem] text-muted">Type the advertiser&apos;s name to add it</li>}
                      </ul>
                    </>
                  )}
                </Popover>
              </div>
              <div>
                <label htmlFor="adv-by" className="mb-1.5 block text-[0.8125rem] font-medium">Posted by</label>
                <select id="adv-by" value={postedBy} onChange={(e) => setPostedBy(e.target.value)} className={`${field} ${postedBy ? "" : "text-muted"}`}>
                  <option value="" disabled>
                    Select your name
                  </option>
                  {TEAM.map((n) => (
                    <option key={n} value={n} className="text-ink">
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {known && (
              <fieldset className="fade rounded-card border border-line bg-page p-3">
                <legend className="sr-only">How to treat this list</legend>
                <p className="mb-2 text-[0.8125rem] font-medium">{adv} already has an offer list</p>
                {[
                  { v: true, t: "Replace it", d: "Use this as the advertiser's current list. The old one is kept in history but no longer matched." },
                  { v: false, t: "Add to it", d: "Keep the current list and add these offers alongside it." },
                ].map((o) => (
                  <label key={String(o.v)} className="flex cursor-pointer items-start gap-2.5 rounded-[5px] px-1 py-1.5 text-[0.8125rem]">
                    <input type="radio" name="mode" checked={replace === o.v} onChange={() => setReplace(o.v)} className="mt-0.5 accent-[var(--ink)]" />
                    <span>
                      <span className="font-medium">{o.t}</span>
                      <span className="block text-[0.75rem] text-muted">{o.d}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}

            <div>
              <div className="mb-2">
                <Segmented
                  size="sm"
                  ariaLabel="Where the offer list comes from"
                  value={source}
                  onChange={(v) => {
                    setSource(v);
                    setError(null);
                  }}
                  options={[
                    { value: "excel", label: "Excel / CSV" },
                    { value: "paste", label: "Paste cells" },
                    { value: "gsheet", label: "Google Sheet link" },
                  ]}
                />
              </div>
              {source === "excel" && (
                <>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDrag(true);
                    }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDrag(false);
                      pickFile(e.dataTransfer.files[0]);
                    }}
                    onClick={() => fileInput.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInput.current?.click()}
                    className={`flex h-[9.5rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border border-dashed text-center transition-colors ${drag ? "border-ink bg-accent-soft" : "border-line-strong bg-page hover:bg-hover"}`}
                  >
                    <FileSpreadsheet size={20} strokeWidth={1.5} className="text-muted" />
                    <p className="text-[0.8125rem] font-medium">{sheet && file ? "Drop another file to replace it" : "Drop the offer list here, or click to browse"}</p>
                    <p className="text-[0.75rem] text-muted">.xlsx or .csv, with a header row</p>
                    <input
                      ref={fileInput}
                      type="file"
                      accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        pickFile(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  {sheet && file && (
                    <div className="fade mt-3 rounded-card border border-line bg-page p-3 text-[0.8125rem]">
                      <p className="truncate font-medium">{file.name}</p>
                      <p className="num mt-0.5 text-[0.75rem] text-muted">
                        {sheet.offers.length} live offers{sheet.skipped ? ` · ${sheet.skipped} paused or inactive left out` : ""}{sheet.offers.some((o) => o.hidden) ? ` · ${sheet.offers.filter((o) => o.hidden).length} hidden in the sheet (kept under the Hidden filter)` : ""}
                      </p>
                      {sheet.sheets.length > 1 && (
                        <label className="mt-3 flex items-center gap-2 text-[0.75rem]">
                          <span className="text-muted">Sheet</span>
                          <select value={sheet.sheet} onChange={(e) => pickFile(file, e.target.value)} className="h-8 min-w-0 flex-1 rounded-ctl border border-line-strong bg-surface px-2 text-[0.8125rem] outline-none focus:border-ink">
                            {sheet.sheets.map((n) => (
                              <option key={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <p className="mt-2 text-[0.75rem] text-muted">
                        Columns found: <span className="text-ink">{sheet.found.join(", ")}</span>
                      </p>
                    </div>
                  )}
                </>
              )}
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[0.8125rem]">
                <input
                  type="checkbox"
                  checked={withPaused}
                  onChange={(e) => {
                    setWithPaused(e.target.checked);
                    if (grid) setSheet(offersFromGrid(grid.grid, grid.sheet, grid.sheets, e.target.checked));
                  }}
                  className="mt-0.5 accent-[var(--ink)]"
                />
                <span>
                  Include paused and upcoming offers
                  <span className="block text-[0.75rem] text-muted">Off: offers the list marks paused, not active, upcoming or similar are left out. On: they are kept, marked, and can be filtered.</span>
                </span>
              </label>
              {source === "paste" && (
                <>
                  <textarea
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                    aria-label="Pasted cells"
                    placeholder={"In Google Sheets or Excel, select the whole table including the header row, copy it, and paste it here."}
                    className="num h-[13rem] w-full resize-none rounded-card border border-line bg-page p-3 text-[0.75rem] leading-relaxed outline-none placeholder:font-sans placeholder:text-muted focus:border-ink"
                  />
                  <p className="mt-1.5 text-[0.75rem] text-muted">Include the header row so the columns can be recognised.</p>
                </>
              )}
              {source === "gsheet" && (
                <>
                  <div className="relative">
                    <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Google Sheet link" className={`${field} pl-8`} />
                  </div>
                  <p className="mt-1.5 text-[0.75rem] text-muted">
                    The sheet must be shared as &ldquo;Anyone with the link can view&rdquo;. To read a specific tab, open that tab first and copy the link. For a private sheet, use Paste cells instead.
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="scroll-thin flex-1 overflow-y-auto">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-6 py-3 text-[0.8125rem]">
              <span>
                <span className="num font-medium">{offers.length}</span> <span className="text-muted">offers</span>
              </span>
              <span>
                <span className="num font-medium">{matchedCount}</span> <span className="text-muted">match a publisher wishlist</span>
              </span>
              <label className="ml-auto flex cursor-pointer items-center gap-2 text-[0.8125rem]">
                <input type="checkbox" checked={onlyMatched} onChange={(e) => setOnlyMatched(e.target.checked)} className="accent-[var(--ink)]" />
                Show matches only
              </label>
            </div>
            <table className="w-full min-w-[66rem] border-collapse text-[0.8125rem]">
              <thead>
                <tr className="border-b border-line text-left">
                  {["Offer as written", "App (used for matching)", "Geos", "Platform", "Payout", "Wishlist", ""].map((h, i) => (
                    <th key={i} className="label-caps h-8 whitespace-nowrap px-2 font-medium first:pl-6 last:pr-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 1500).map((o) => {
                  const m = preview[o.id];
                  return (
                    <tr key={o.id} className="border-b border-line">
                      <td className="max-w-[16rem] py-1.5 pl-6 pr-2">
                        <p className="truncate font-medium" title={o.name}>{o.name}</p>
                        {o.linkMismatch ? (
                          <p className="truncate text-[0.6875rem] font-medium text-[#92400e]" title="The link is kept but not used for matching">
                            Link opens “{o.storeName}”, not this offer
                          </p>
                        ) : (
                          <p className="truncate text-[0.6875rem] text-muted">{[o.offerId && `#${o.offerId}`, o.category, o.androidPackage ?? (o.iosAppId && `id${o.iosAppId}`)].filter(Boolean).join(" · ") || " "}</p>
                        )}
                      </td>
                      <td className="w-[15rem] px-2">
                        <input
                          value={o.appName}
                          onChange={(e) => patch(o.id, e.target.value)}
                          aria-label="App name"
                          className="h-8 w-full rounded-ctl border border-transparent bg-transparent px-2 text-[0.8125rem] outline-none hover:border-line focus:border-ink focus:bg-surface"
                        />
                      </td>
                      <td className="px-2">
                        <div className="flex items-center gap-1">
                          {o.geos.slice(0, 4).map((g) => (
                            <Flag key={g} code={g} size={12} />
                          ))}
                          {o.geos.length > 4 && <span className="num text-[0.6875rem] text-muted">+{o.geos.length - 4}</span>}
                          {!o.geos.length && <span className="text-[0.75rem] text-muted">Not stated</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 text-[0.75rem]">{o.platform ? PLATFORM[o.platform] : <span className="text-muted">Not stated</span>}</td>
                      <td className="whitespace-nowrap px-2 text-[0.75rem]">
                        {o.payout ?? "—"} {o.model && <span className="text-muted">{o.model}</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 text-[0.75rem]">
                        {m ? (
                          <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-accent px-1.5 py-0.5 font-medium text-accent-ink" title={`Matches “${m.app}” in the wishlist`}>
                            <span className="num">{m.publishers}</span> {m.publishers === 1 ? "publisher" : "publishers"}
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="pr-4 text-right">
                        <button onClick={() => setOffers((cur) => cur.filter((x) => x.id !== o.id))} aria-label={`Leave out ${o.name}`} className="rounded-ctl p-1.5 text-muted hover:bg-hover hover:text-ink">
                          <X size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length > 1500 && <p className="px-6 py-4 text-[0.75rem] text-muted">Showing the first 1,500 rows here; all {rows.length} will be saved.</p>}
          </div>
        )}

        {step !== "done" && (
          <footer className="flex items-center gap-3 border-t border-line px-6 py-4">
            {step === "preview" ? (
              <button onClick={() => setStep("input")} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-ctl px-3 text-[0.8125rem] text-muted hover:bg-hover hover:text-ink disabled:opacity-40">
                <ArrowLeft size={14} /> Back
              </button>
            ) : (
              <button onClick={onClose} disabled={!!busy} className="h-9 rounded-ctl px-3 text-[0.8125rem] text-muted hover:bg-hover hover:text-ink disabled:opacity-40">
                Cancel
              </button>
            )}
            <p role="status" className={`min-w-0 flex-1 truncate text-right text-[0.75rem] ${error ? "text-[#b42318]" : "text-muted"}`} title={error ?? undefined}>
              {error ?? (busy ? `${busy}…` : step === "input" ? hint : "")}
            </p>
            {step === "input" ? (
              <button onClick={next} disabled={!!hint || !!busy} className="inline-flex h-9 items-center gap-2 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35">
                {busy && <Loader2 size={14} className="animate-spin" />} Read &amp; preview
              </button>
            ) : (
              <button onClick={save} disabled={!!busy || !offers.length} className="inline-flex h-9 items-center gap-2 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35">
                {busy && <Loader2 size={14} className="animate-spin" />} Save {offers.length} offers
              </button>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
}
