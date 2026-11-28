"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, Check, ChevronDown, FileSpreadsheet, ImagePlus, Loader2, Plus, X } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { Segmented } from "@/components/ui/segmented";
import { geoFromToken } from "@/lib/geo";
import { Popover } from "@/components/ui/popover";
import { readSheet, type SheetResult } from "@/lib/excel";
import { TEAM } from "@/lib/team";
import { VERTICALS } from "@/lib/verticals";
import type { ParsedItem, Platform } from "@/lib/types";

interface Shot {
  id: string;
  name: string;
  size: number;
  url: string;
  file: File;
}
type Row = ParsedItem & { review: boolean; geoText: string; publishers?: string[]; date?: string | null; firstDate?: string | null };
type Mode = "text" | "image" | "excel";

const fmtSize = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const OK = ["image/png", "image/jpeg", "image/webp"];
const field =
  "h-9 w-full rounded-ctl border border-line bg-surface px-3 text-[0.8125rem] outline-none transition-colors placeholder:text-muted hover:border-line-strong focus:border-ink";
const cell = "h-8 w-full rounded-ctl border border-transparent bg-transparent px-2 shadow-none text-[0.8125rem] outline-none hover:border-line focus:border-ink focus:bg-surface";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const parseGeoText = (t: string) => [...new Set(t.split(/[,/\s]+/).map((x) => geoFromToken(x.trim().toUpperCase()) ?? geoFromToken(x)).filter((g): g is string => !!g))];

const MATCH: Record<ParsedItem["match"], { label: string; tone: string; title: string }> = {
  existing: { label: "In wishlist", tone: "bg-subtle text-ink", title: "Already requested before. This adds the publisher and date to it." },
  store: { label: "Store link", tone: "bg-subtle text-ink", title: "Identified from the store link." },
  search: { label: "Found", tone: "bg-subtle text-ink", title: "Found in the App Store by name. Check it is the right app." },
  none: { label: "No match", tone: "bg-accent text-accent-ink", title: "Not found in any store." },
};

export function UploadSheet({ onClose, publishers, username }: { onClose: () => void; publishers: string[]; username: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"input" | "preview" | "done">("input");
  const [text, setText] = useState("");
  const [pub, setPub] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayIso);
  const [postedBy, setPostedBy] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("text");
  const [sheet, setSheet] = useState<{ file: File; info: SheetResult } | null>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [source, setSource] = useState<Mode>("text");
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<{ saved: number; review: number; publishers: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const shotsRef = useRef<Shot[]>([]);
  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("wm-user") ?? "";
      const guess = TEAM.find((n) => n.toLowerCase() === saved.toLowerCase()) ?? TEAM.find((n) => username.toLowerCase().includes(n.toLowerCase()));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPostedBy(guess ?? "");
    } catch {}
  }, [username]);

  async function pickSheet(file: File | undefined, wanted?: string) {
    if (!file) return;
    setError(null);
    setBusy("Reading the file");
    try {
      setSheet({ file, info: await readSheet(file, wanted) });
    } catch (e) {
      setSheet(null);
      setError(e instanceof Error ? e.message : "That file could not be read.");
    } finally {
      setBusy(null);
    }
  }

  const addFiles = (files: File[]) => {
    const ok = files.filter((f) => OK.includes(f.type));
    if (!ok.length) return;
    setError(null);
    setShots((cur) => [
      ...cur,
      ...ok.map((f) => ({ id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`, name: f.name || "Pasted screenshot", size: f.size, url: URL.createObjectURL(f), file: f })),
    ]);
  };
  const removeShot = (id: string) =>
    setShots((cur) => {
      const g = cur.find((x) => x.id === id);
      if (g) URL.revokeObjectURL(g.url);
      return cur.filter((x) => x.id !== id);
    });
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => OK.includes(f.type));
      if (files.length) {
        e.preventDefault();
        setMode("image");
        addFiles(files);
      }
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);
  useEffect(() => () => shotsRef.current.forEach((x) => URL.revokeObjectURL(x.url)), []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose, busy]);
  const shown = useMemo(() => publishers.filter((p) => p.toLowerCase().includes(q.trim().toLowerCase())), [publishers, q]);
  const canAdd = q.trim().length > 1 && !publishers.some((p) => p.toLowerCase() === q.trim().toLowerCase());
  const lines = text.split("\n").filter((l) => l.trim()).length;
  const fromFile = mode === "excel" && !!sheet?.info.hasPublisher;
  const hasInput = mode === "text" ? lines > 0 : mode === "image" ? shots.length > 0 : !!sheet;
  const ready = (!!pub || fromFile) && !!date && !!postedBy && hasInput;
  const hint = !hasInput ? "Add a wishlist to continue" : !pub && !fromFile ? "Choose a publisher to continue" : !postedBy ? "Choose who is posting this" : "";

  async function parseText(t: string, from: "text" | "image") {
    setBusy("Matching apps to the stores");
    const res = await fetch("/api/parse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: t }) });
    const j = (await res.json().catch(() => ({}))) as { items?: ParsedItem[]; error?: string };
    if (!res.ok) throw new Error(j.error ?? "The wishlist could not be read.");
    if (!j.items?.length) throw new Error(from === "image" ? "No apps could be read from the image. Check the text below, or paste the wishlist instead." : "No apps were found in that text.");
    setRows(j.items.map((it) => ({ ...it, review: it.match === "none", geoText: it.geos.join(", ") })));
    setSource(from);
    setStep("preview");
  }

  async function readImages(): Promise<string> {
    setBusy("Reading the images");
    const fd = new FormData();
    shots.forEach((s) => fd.append("images", s.file));
    const res = await fetch("/api/parse-image", { method: "POST", body: fd });
    const j = (await res.json().catch(() => ({}))) as { text?: string; fallback?: boolean; error?: string };
    if (!res.ok) throw new Error(j.error ?? "The images could not be read.");
    if (!j.fallback) return j.text ?? "";
    // No AI key on the server: read the text in the browser instead.
    const { createWorker } = await import("tesseract.js");
    let done = 0;
    const worker = await createWorker("eng", 1, {
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") setBusy(`Reading image ${done + 1} of ${shots.length} · ${Math.round(m.progress * 100)}%`);
      },
    });
    const parts: string[] = [];
    try {
      for (const s of shots) {
        const { data } = await worker.recognize(s.file);
        parts.push(data.text);
        done++;
      }
    } finally {
      await worker.terminate();
    }
    setNote("Read with basic on-device text recognition. Check names and geos carefully.");
    return parts.join("\n");
  }

  async function parseSheet() {
    const all = sheet!.info.rows;
    const out: Row[] = [];
    const SIZE = 100;
    for (let i = 0; i < all.length; i += SIZE) {
      setBusy(`Matching apps to the stores · ${Math.min(i + SIZE, all.length)} of ${all.length}`);
      const part = all.slice(i, i + SIZE);
      const res = await fetch("/api/parse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rows: part }) });
      const j = (await res.json().catch(() => ({}))) as { items?: (ParsedItem & { row: number })[]; error?: string };
      if (!res.ok || !j.items) throw new Error(j.error ?? "The file could not be read.");
      for (const it of j.items) {
        const src = part[it.row];
        const vertical = (VERTICALS as readonly string[]).find((v) => v.toLowerCase() === src.vertical.toLowerCase()) ?? it.vertical;
        out.push({ ...it, rid: `x${i + it.row}`, vertical, review: it.match === "none", geoText: it.geos.join(", "), publishers: src.publishers, date: src.date, firstDate: src.firstDate });
      }
    }
    if (!out.length) throw new Error("No apps were found in that file.");
    setRows(out);
    setSource("excel");
    setStep("preview");
  }

  async function go() {
    setError(null);
    setNote(null);
    try {
      if (mode === "excel") await parseSheet();
      else if (mode === "image") {
        const t = (await readImages()).trim();
        setText(t);
        if (!t) throw new Error("No text could be read from the image. Try a sharper screenshot, or paste the wishlist instead.");
        await parseText(t, "image");
      } else await parseText(text, "text");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      if (mode === "image" && text) setMode("text");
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
      const items = rows.filter((r) => r.appName.trim()).map(({ geoText, ...r }) => ({ ...r, geos: parseGeoText(geoText) }));
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publisher: pub, date, postedBy, source, items }),
      });
      const j = (await res.json().catch(() => ({}))) as { saved?: number; review?: number; publishers?: number; error?: string };
      if (!res.ok) throw new Error(j.error ?? "The upload could not be saved.");
      setResult({ saved: j.saved ?? 0, review: j.review ?? 0, publishers: j.publishers ?? 1 });
      setStep("done");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const patch = (rid: string, p: Partial<Row>) => setRows((cur) => cur.map((r) => (r.rid === rid ? { ...r, ...p } : r)));
  const multi = rows.some((r) => r.publishers?.length);
  const toSave = rows.filter((r) => !r.review && r.appName.trim()).length;
  const toReview = rows.filter((r) => r.review).length;
  const wide = step === "preview";

  return (
    <div className="fixed inset-0 z-50">
      <div className="fade absolute inset-0 bg-black/40" onClick={() => !busy && onClose()} />
      <aside
        role="dialog"
        aria-label="New upload"
        className={`sheet-in absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-surface shadow-[-24px_0_60px_-24px_rgb(0_0_0/0.3)] transition-[max-width] duration-200 ${wide ? (multi ? "max-w-[80rem]" : "max-w-[68rem]") : "max-w-[32.5rem]"}`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 className="text-[0.9375rem] font-semibold tracking-tight">
              {step === "preview" ? "Review before saving" : step === "done" ? "Upload saved" : "New upload"}
            </h2>
            <p className="mt-0.5 text-[0.7812rem] text-muted">
              {step === "preview"
                ? `${multi ? `${new Set(rows.flatMap((r) => r.publishers ?? [])).size} publishers from the file` : `${pub} · ${date}`}. Fix anything that looks wrong, then save.`
                : step === "done"
                  ? "The wishlist is now part of the panel."
                  : "Paste a wishlist, add screenshots or upload an Excel file. Nothing is saved until you confirm the preview."}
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
                <span className="num">{result.saved}</span> {result.saved === 1 ? "request" : "requests"} saved{" "}
                {result.publishers > 1 ? <>across <span className="num">{result.publishers}</span> publishers</> : <>for {pub || "the publisher in the file"}</>}
              </p>
              <p className="mt-1 text-[0.8125rem] text-muted">
                {result.publishers > 1 ? "Each publisher has its own entry under Uploads." : <>Logged for <span className="num">{date}</span>.</>}
                {result.review > 0 && (
                  <>
                    {" "}
                    <span className="num">{result.review}</span> {result.review === 1 ? "line was" : "lines were"} sent to Needs Review.
                  </>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setText("");
                  shots.forEach((s) => URL.revokeObjectURL(s.url));
                  setShots([]);
                  setRows([]);
                  setSheet(null);
                  setPub("");
                  setStep("input");
                }}
                className="h-9 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90"
              >
                Upload another
              </button>
              <button
                onClick={() => {
                  onClose();
                  router.push("/uploads");
                }}
                className="h-9 rounded-ctl border border-line px-4 text-[0.8125rem] font-medium hover:border-line-strong hover:bg-hover"
              >
                View uploads
              </button>
            </div>
          </div>
        )}

        {step === "input" && (
          <div className="scroll-thin flex-1 space-y-6 overflow-y-auto px-6 py-6">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Segmented
                  size="sm"
                  ariaLabel="Input type"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "text", label: "Paste text" },
                    { value: "image", label: "Upload image" },
                    { value: "excel", label: "Upload Excel" },
                  ]}
                />
                <span className="num text-[0.75rem] text-muted">
                  {mode === "text" ? `${lines} ${lines === 1 ? "line" : "lines"}` : mode === "image" ? `${shots.length} ${shots.length === 1 ? "image" : "images"}` : sheet ? `${sheet.info.rows.length} rows` : "No file"}
                </span>
              </div>
              {mode === "text" ? (
                <>
                  <textarea
                    id="paste"
                    aria-label="Wishlist text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={"Paste the wishlist exactly as the publisher sent it.\n\nTikTok — US, UK, IN\nRevolut — UK, DE\nhttps://play.google.com/store/apps/details?id=…"}
                    className="num h-[18.75rem] w-full resize-none rounded-card border border-line bg-page p-3 text-[0.7812rem] leading-relaxed outline-none placeholder:font-sans placeholder:text-muted focus:border-ink"
                  />
                  <p className="mt-1.5 text-[0.75rem] text-muted">One app per line. Geos, store links and app names are detected for you.</p>
                </>
              ) : mode === "excel" ? (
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
                      pickSheet(e.dataTransfer.files[0]);
                    }}
                    onClick={() => sheetInput.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && sheetInput.current?.click()}
                    className={`flex h-[11rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border border-dashed text-center transition-colors ${
                      drag ? "border-ink bg-accent-soft" : "border-line-strong bg-page hover:bg-hover"
                    }`}
                  >
                    <FileSpreadsheet size={20} strokeWidth={1.5} className="text-muted" />
                    <p className="text-[0.8125rem] font-medium">{sheet ? "Drop another file to replace it" : "Drop an Excel file here, or click to browse"}</p>
                    <p className="text-[0.75rem] text-muted">.xlsx or .csv · one app per row, with a header row</p>
                    <input
                      ref={sheetInput}
                      type="file"
                      accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        pickSheet(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  {sheet && (
                    <div className="fade mt-3 rounded-card border border-line bg-page p-3 text-[0.8125rem]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{sheet.file.name}</p>
                          <p className="num mt-0.5 text-[0.75rem] text-muted">
                            {sheet.info.rows.length} apps · {fmtSize(sheet.file.size)}
                          </p>
                        </div>
                        <button onClick={() => setSheet(null)} aria-label="Remove file" className="rounded-ctl p-1 text-muted hover:bg-hover hover:text-ink">
                          <X size={14} />
                        </button>
                      </div>
                      {sheet.info.sheets.length > 1 && (
                        <label className="mt-3 flex items-center gap-2 text-[0.75rem]">
                          <span className="text-muted">Sheet</span>
                          <select
                            value={sheet.info.sheet}
                            onChange={(e) => pickSheet(sheet.file, e.target.value)}
                            className="h-8 min-w-0 flex-1 rounded-ctl border border-line-strong bg-surface px-2 text-[0.8125rem] outline-none focus:border-ink"
                          >
                            {sheet.info.sheets.map((n) => (
                              <option key={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <p className="mt-3 text-[0.75rem] text-muted">
                        Columns found: <span className="text-ink">{sheet.info.found.join(", ")}</span>
                      </p>
                      <p className="mt-1 text-[0.75rem] text-muted">
                        {sheet.info.hasPublisher
                          ? `Publishers are taken from the file (${new Set(sheet.info.rows.flatMap((r) => r.publishers)).size} found).`
                          : "No publisher column, so every row is saved for the publisher you choose below."}{" "}
                        {sheet.info.hasDate ? "Dates are taken from the file; rows without one use the date below." : "No date column, so every row uses the date below."}
                      </p>
                    </div>
                  )}
                </>
              ) : (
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
                      addFiles(Array.from(e.dataTransfer.files));
                    }}
                    onClick={() => fileInput.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInput.current?.click()}
                    className={`flex h-[11rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border border-dashed text-center transition-colors ${
                      drag ? "border-ink bg-accent-soft" : "border-line-strong bg-page hover:bg-hover"
                    }`}
                  >
                    <ImagePlus size={20} strokeWidth={1.5} className="text-muted" />
                    <p className="text-[0.8125rem] font-medium">Drop screenshots here, or click to browse</p>
                    <p className="text-[0.75rem] text-muted">
                      or press <kbd className="num rounded-[4px] border border-line bg-surface px-1 py-px">⌘V</kbd> to paste · PNG, JPG, WebP
                    </p>
                    <input
                      ref={fileInput}
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        addFiles(Array.from(e.target.files ?? []));
                        e.target.value = "";
                      }}
                    />
                  </div>
                  {shots.length > 0 && (
                    <ul className="scroll-thin mt-3 max-h-[8.25rem] space-y-1.5 overflow-y-auto">
                      {shots.map((x) => (
                        <li key={x.id} className="flex items-center gap-3 rounded-ctl border border-line p-1.5 pr-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={x.url} alt="" className="h-10 w-10 shrink-0 rounded-[4px] border border-line object-cover" />
                          <div className="min-w-0 flex-1 leading-tight">
                            <p className="truncate text-[0.8125rem]">{x.name}</p>
                            <p className="num text-[0.75rem] text-muted">{fmtSize(x.size)}</p>
                          </div>
                          <button onClick={() => removeShot(x.id)} aria-label={`Remove ${x.name}`} className="rounded-ctl p-1 text-muted hover:bg-hover hover:text-ink">
                            <X size={14} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1.5 text-[0.75rem] text-muted">We read the apps, geos and platforms out of the image for you to review.</p>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div ref={box} className="relative">
                <label className="mb-1.5 block text-[0.8125rem] font-medium">Publisher</label>
                <button
                  onClick={() => setOpen((o) => !o)}
                  disabled={fromFile}
                  className="flex h-9 w-full items-center justify-between rounded-ctl border border-line-strong bg-surface px-3 text-[0.8125rem] hover:border-ink/40 disabled:cursor-not-allowed disabled:bg-subtle"
                >
                  <span className={`truncate ${pub && !fromFile ? "" : "text-muted"}`}>{fromFile ? "Taken from the file" : pub || "Select publisher"}</span>
                  <ChevronDown size={14} className="shrink-0 text-muted" />
                </button>
                <Popover anchor={box} open={open} onClose={() => setOpen(false)} width="anchor" want={330}>
                  {(room) => (
                    <>
                    <input
                      autoFocus
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (canAdd || shown.length === 1)) {
                          setPub(canAdd ? q.trim() : shown[0]);
                          setOpen(false);
                          setQ("");
                        }
                      }}
                      placeholder="Search or add new"
                      className="h-9 w-full border-b border-line bg-transparent px-3 text-[0.8125rem] outline-none placeholder:text-muted"
                    />
                    <ul className="scroll-thin overflow-y-auto p-1" style={{ maxHeight: Math.max(96, Math.min(275, room - 60)) }}>
                      {canAdd && (
                        <li>
                          <button
                            onClick={() => {
                              setPub(q.trim());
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
                              setPub(p);
                              setOpen(false);
                              setQ("");
                            }}
                            className="flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left text-[0.8125rem] hover:bg-hover"
                          >
                            {p}
                            {pub === p && <Check size={13} />}
                          </button>
                        </li>
                      ))}
                      {shown.length === 0 && !canAdd && <li className="px-2 py-3 text-[0.75rem] text-muted">No matching publisher</li>}
                    </ul>
                    </>
                  )}
                </Popover>
              </div>
              <div>
                <label htmlFor="date" className="mb-1.5 block text-[0.8125rem] font-medium">Wishlist date</label>
                <div className="relative">
                  <Calendar size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input id="date" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} className={`num ${field} pl-8 pr-2`} />
                </div>
              </div>
              <p className="col-span-2 -mt-2 text-[0.75rem] text-muted">The date defaults to today. Uploading a wishlist from an earlier day? Change it to the day it was sent.</p>
              <div className="col-span-2">
                <label htmlFor="by" className="mb-1.5 block text-[0.8125rem] font-medium">Posted by</label>
                <select id="by" value={postedBy} onChange={(e) => setPostedBy(e.target.value)} className={`${field} ${postedBy ? "" : "text-muted"}`}>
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
          </div>
        )}

        {step === "preview" && (
          <div className="scroll-thin flex-1 overflow-y-auto">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line px-6 py-3 text-[0.8125rem]">
              <span>
                <span className="num font-medium">{rows.length}</span> <span className="text-muted">apps read</span>
              </span>
              <span>
                <span className="num font-medium">{toSave}</span> <span className="text-muted">will be saved</span>
              </span>
              <span>
                <span className="num font-medium">{toReview}</span> <span className="text-muted">to Needs Review</span>
              </span>
              {note && <span className="text-[0.75rem] text-muted">{note}</span>}
            </div>
            <div className="overflow-x-auto">
              <table className={`w-full border-collapse text-[0.8125rem] ${multi ? "min-w-[74rem]" : "min-w-[62rem]"}`}>
                <thead>
                  <tr className="border-b border-line text-left">
                    {["App", "Match", "Geos", "Platform", "Vertical", ...(multi ? ["Publishers"] : []), "Save as", ""].map((h, i) => (
                      <th key={i} className="label-caps h-8 whitespace-nowrap px-2 font-medium first:pl-6 last:pr-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.rid} className={`border-b border-line align-middle ${r.review ? "bg-page" : ""}`}>
                      <td className="py-1.5 pl-6 pr-2">
                        <div className="flex items-center gap-2.5">
                          <AppIcon src={r.iconUrl} name={r.appName} size={28} />
                          <div className="min-w-0 flex-1">
                            <input value={r.appName} onChange={(e) => patch(r.rid, { appName: e.target.value })} aria-label="App name" className={`${cell} font-medium`} />
                            <p className="truncate px-2 text-[0.6875rem] text-muted" title={r.raw}>{r.developer ?? r.raw}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2">
                        <span title={MATCH[r.match].title} className={`whitespace-nowrap rounded-[4px] px-1.5 py-0.5 text-[0.6875rem] font-medium ${MATCH[r.match].tone}`}>
                          {MATCH[r.match].label}
                        </span>
                      </td>
                      <td className="w-[9.5rem] px-2">
                        <input
                          value={r.geoText}
                          onChange={(e) => patch(r.rid, { geoText: e.target.value })}
                          onBlur={() => patch(r.rid, { geoText: parseGeoText(r.geoText).join(", ") })}
                          placeholder="US, UK"
                          aria-label="Geos"
                          className={`num ${cell} placeholder:text-muted`}
                        />
                      </td>
                      <td className="w-[11.5rem] px-2">
                        <select value={r.platform} onChange={(e) => patch(r.rid, { platform: e.target.value as Platform })} aria-label="Platform" className={cell}>
                          <option value="both">iOS + Android</option>
                          <option value="ios">iOS</option>
                          <option value="android">Android</option>
                        </select>
                      </td>
                      <td className="w-[12.5rem] px-2">
                        <select value={r.vertical} onChange={(e) => patch(r.rid, { vertical: e.target.value })} aria-label="Vertical" className={cell}>
                          {VERTICALS.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </td>
                      {multi && (
                        <td className="w-[8.5rem] whitespace-nowrap px-2 text-[0.75rem]" title={(r.publishers ?? []).join(", ")}>
                          <span className="num font-medium">{r.publishers?.length ?? 0}</span>{" "}
                          <span className="text-muted">{r.publishers?.length === 1 ? r.publishers[0] : "publishers"}</span>
                        </td>
                      )}
                      <td className="w-[9rem] px-2">
                        <select value={r.review ? "review" : "offer"} onChange={(e) => patch(r.rid, { review: e.target.value === "review" })} aria-label="Save as" className={cell}>
                          <option value="offer">Offer</option>
                          <option value="review">Needs review</option>
                        </select>
                      </td>
                      <td className="pr-4 text-right">
                        <button onClick={() => setRows((cur) => cur.filter((x) => x.rid !== r.rid))} aria-label={`Remove ${r.appName}`} className="rounded-ctl p-1.5 text-muted hover:bg-hover hover:text-ink">
                          <X size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && <p className="px-6 py-10 text-center text-[0.8125rem] text-muted">Every line was removed. Go back to change the wishlist.</p>}
          </div>
        )}

        {step !== "done" && (
          <footer className="flex items-center gap-3 border-t border-line px-6 py-4">
            {step === "preview" ? (
              <button onClick={() => { setStep("input"); setMode("text"); setError(null); }} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-ctl px-3 text-[0.8125rem] text-muted hover:bg-hover hover:text-ink disabled:opacity-40">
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
              <button onClick={go} disabled={!ready || !!busy} className="inline-flex h-9 items-center gap-2 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35">
                {busy && <Loader2 size={14} className="animate-spin" />}
                {mode === "text" ? "Parse & preview" : "Read & preview"}
              </button>
            ) : (
              <button onClick={save} disabled={!!busy || toSave + toReview === 0} className="inline-flex h-9 items-center gap-2 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35">
                {busy && <Loader2 size={14} className="animate-spin" />}
                Save {toSave} {toSave === 1 ? "offer" : "offers"}
              </button>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
}
