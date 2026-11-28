"use client";
import { useState, useEffect, useCallback } from "react";
import { Plus, Pencil, Trash2, X, ExternalLink, Upload } from "lucide-react";
import type { Prt, PrtStatus } from "@/lib/types";

const STATUSES: PrtStatus[] = ["Approaching", "Replied", "Onboarded", "Rejected", "Not Onboarded"];
const STATUS_STYLE: Record<PrtStatus, string> = {
  Approaching: "bg-blue-50 text-blue-700 ring-blue-200",
  Replied: "bg-amber-50 text-amber-700 ring-amber-200",
  Onboarded: "bg-green-50 text-green-700 ring-green-200",
  Rejected: "bg-red-50 text-red-700 ring-red-200",
  "Not Onboarded": "bg-gray-50 text-gray-600 ring-gray-200",
};

function emptyForm() {
  return { prt: "", linkedin: "", status: "Approaching" as PrtStatus, notes: "" };
}

function parseDiscord(text: string) {
  const entries: { prt: string; linkedin: string; notes: string }[] = [];
  const blocks = text.split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    let prt = "", linkedin = "", notes: string[] = [];
    for (const line of lines) {
      if (line.startsWith("AF_PRT")) {
        const m = line.match(/prt[=:]\s*(\S+)/i);
        prt = m ? m[1] : line;
      } else if (line.startsWith("Adv")) {
        const m = line.match(/[:]\s*(.+)/);
        if (m) prt = m[1].trim();
      } else if (/^linkedin|^LinkedIn/i.test(line) || line.startsWith("AF_LINKEDIN")) {
        const m = line.match(/[:]\s*(.+)/);
        if (m) linkedin = m[1].trim();
      } else if (/^https?:\/\//.test(line) && line.toLowerCase().includes("linkedin")) {
        linkedin = line;
      } else if (!/^(Adv|AF_PRT|OS|Payable|Payout|GEOS|KPI|MMP|Preview|Play |OfferName|AF_|Offer)/i.test(line) && line.length > 2) {
        if (!/^[A-Z]{2}:/i.test(line) && !/^#/i.test(line)) notes.push(line);
      }
    }
    if (prt) entries.push({ prt, linkedin, notes: notes.join("; ") });
  }
  return entries;
}

export default function PrtPage() {
  const [rows, setRows] = useState<Prt[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ notes: string; status: PrtStatus; linkedin: string } | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importPreview, setImportPreview] = useState<{ prt: string; linkedin: string; notes: string }[]>([]);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/prts");
    if (r.ok) setRows(await r.json());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!form.prt.trim()) return;
    const r = await fetch("/api/prts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prt: form.prt.trim(), linkedin: form.linkedin.trim() || null, status: form.status, notes: form.notes.trim() || null }),
    });
    if (r.ok) { setForm(emptyForm()); setShowForm(false); load(); }
  };

  const startEdit = (p: Prt) => {
    setEditId(p.id);
    setEditForm({ notes: p.notes ?? "", status: p.status, linkedin: p.linkedin ?? "" });
  };

  const saveEdit = async () => {
    if (!editId || !editForm) return;
    const r = await fetch(`/api/prts/${editId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editForm),
    });
    if (r.ok) { setEditId(null); setEditForm(null); load(); }
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this entry?")) return;
    await fetch(`/api/prts/${id}`, { method: "DELETE" });
    load();
  };

  const doImport = async () => {
    if (!importPreview.length) return;
    setImporting(true);
    try {
      const res = await fetch("/api/prts/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: importPreview }),
      });
      if (res.ok) { setShowImport(false); setImportText(""); setImportPreview([]); load(); }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-[1.25rem] font-semibold tracking-tight">PRT Tracker</h2>
          <p className="mt-0.5 text-[0.8125rem] text-muted">
            Track agency PRTs, outreach status, and notes. <span className="num">{rows.length}</span> entries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowImport(true)} className="inline-flex items-center gap-1.5 rounded-ctl border border-line bg-surface px-3 py-1.5 text-[0.8125rem] font-medium hover:bg-hover">
            <Upload size={14} /> Import
          </button>
          <button onClick={() => { setShowForm(!showForm); setForm(emptyForm()); }} className="inline-flex items-center gap-1.5 rounded-ctl border border-line bg-accent px-3 py-1.5 text-[0.8125rem] font-medium text-accent-ink shadow-ctl hover:brightness-110">
            <Plus size={14} /> Add PRT
          </button>
        </div>
      </div>

      {showForm && (
        <div className="rise rounded-card border border-line bg-surface p-4 shadow-card">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="label-caps mb-1 block">PRT *</label>
              <input autoFocus value={form.prt} onChange={(e) => setForm({ ...form, prt: e.target.value })} placeholder="Agency name or PRT" className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink" />
            </div>
            <div>
              <label className="label-caps mb-1 block">LinkedIn</label>
              <input value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} placeholder="https://linkedin.com/…" className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink" />
            </div>
            <div>
              <label className="label-caps mb-1 block">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as PrtStatus })} className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink">
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="label-caps mb-1 block">Notes</label>
              <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Budget timing, follow-ups…" className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink" />
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-ctl border border-line px-3 py-1.5 text-xs hover:bg-hover">Cancel</button>
            <button onClick={add} disabled={!form.prt.trim()} className="rounded-ctl bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink disabled:opacity-40">Save</button>
          </div>
        </div>
      )}

      {showImport && (
        <div className="rise rounded-card border border-line bg-surface p-5 shadow-card">
          <h3 className="text-sm font-semibold">Import from Discord #prt</h3>
          <p className="mt-1 text-xs text-muted">Paste the raw messages from the Discord channel below. Each block (separated by a blank line) becomes one PRT entry.</p>
          <textarea autoFocus value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={`Adv : yelling\nOfferName : short tv\nOS : Android\nPreview Link : https://play.google.com/...\nPayable Event : CPA\nPayout : $4.5\nGEOS : United States of America\nKPI : ROI>100%\nMMP : Appsflyer\nAF_PRT : prt=premediatedlimited\n\nAdv : another_agency\n...`} className="mt-3 h-56 w-full rounded-ctl border border-line bg-page p-2.5 text-xs font-mono outline-none focus:border-ink" />
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => { setShowImport(false); setImportText(""); setImportPreview([]); }} className="rounded-ctl border border-line px-3 py-1.5 text-xs hover:bg-hover">Cancel</button>
            <button onClick={() => setImportPreview(parseDiscord(importText))} className="rounded-ctl border border-line px-3 py-1.5 text-xs hover:bg-hover">Parse</button>
          </div>

          {importPreview.length > 0 && (
            <div className="mt-4">
              <p className="text-xs text-muted">Parsed {importPreview.length} entries:</p>
              <div className="mt-2 max-h-44 overflow-auto rounded-ctl border border-line">
                <table className="w-full text-[0.7rem]">
                  <thead><tr className="border-b border-line text-left label-caps"><th className="px-2 py-1">PRT</th><th className="px-2 py-1">LinkedIn</th><th className="px-2 py-1">Notes</th></tr></thead>
                  <tbody>{importPreview.map((p, i) => <tr key={i} className="border-b border-line last:border-0"><td className="px-2 py-1">{p.prt}</td><td className="px-2 py-1">{p.linkedin || "—"}</td><td className="px-2 py-1 text-muted">{p.notes.slice(0, 50) || "—"}</td></tr>)}</tbody>
                </table>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button onClick={() => setImportPreview([])} className="rounded-ctl border border-line px-3 py-1.5 text-xs hover:bg-hover">Back</button>
                <button onClick={doImport} disabled={importing} className="rounded-ctl bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink disabled:opacity-40">{importing ? "Importing…" : `Import ${importPreview.length}`}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-muted">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="rounded-card border border-line bg-surface p-12 text-center text-sm text-muted">No PRTs yet. Add one manually or import from Discord.</div>
      ) : (
        <section className="rise scroll-thin overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-[60rem] border-collapse text-[0.8125rem]">
            <thead>
              <tr className="border-b border-line text-left">
                {["#", "PRT", "LinkedIn", "Date Added", "Status", "Notes"].map((h, i) => (
                  <th key={h} className={`label-caps h-9 whitespace-nowrap px-3 font-medium ${i === 0 ? "w-12 pl-5" : ""} ${i === 5 ? "pr-5" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p, i) => {
                const isEditing = editId === p.id;
                return (
                  <tr key={p.id} className="relative border-b border-line last:border-0 hover:bg-hover">
                    <td className="num w-12 pl-5 text-[0.75rem] text-muted">{i + 1}</td>
                    <td className="px-3 font-medium">{p.prt}</td>
                    <td className="px-3">
                      {isEditing ? (
                        <input value={editForm!.linkedin} onChange={(e) => setEditForm({ ...editForm!, linkedin: e.target.value })} className="w-64 rounded-ctl border border-line bg-page px-2 py-1 text-xs" />
                      ) : p.linkedin ? (
                        <a href={p.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline">
                          {p.linkedin.length > 40 ? p.linkedin.slice(0, 40) + "…" : p.linkedin} <ExternalLink size={11} />
                        </a>
                      ) : <span className="text-muted">—</span>}
                    </td>
                    <td className="num px-3 text-[0.7812rem] text-muted">{p.dateAdded}</td>
                    <td className="px-3">
                      {isEditing ? (
                        <select value={editForm!.status} onChange={(e) => setEditForm({ ...editForm!, status: e.target.value as PrtStatus })} className="rounded-ctl border border-line bg-page px-2 py-1 text-xs">
                          {STATUSES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                      ) : (
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ring-1 ${STATUS_STYLE[p.status]}`}>{p.status}</span>
                      )}
                    </td>
                    <td className="px-3">
                      {isEditing ? (
                        <input value={editForm!.notes} onChange={(e) => setEditForm({ ...editForm!, notes: e.target.value })} className="w-72 rounded-ctl border border-line bg-page px-2 py-1 text-xs" autoFocus />
                      ) : (
                        <span className="text-[0.7812rem] text-muted">{p.notes || "—"}</span>
                      )}
                    </td>
                    <td className="pr-5 text-right">
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={saveEdit} className="rounded-ctl bg-accent px-2 py-1 text-[0.6875rem] font-medium text-accent-ink">Save</button>
                          <button onClick={() => { setEditId(null); setEditForm(null); }} className="rounded-ctl border border-line px-2 py-1 text-[0.6875rem] hover:bg-hover"><X size={12} /></button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-0.5">
                          <button onClick={() => startEdit(p)} className="rounded-ctl p-1.5 text-muted hover:bg-hover hover:text-ink" title="Edit"><Pencil size={13} /></button>
                          <button onClick={() => remove(p.id)} className="rounded-ctl p-1.5 text-muted hover:bg-hover hover:text-red-600" title="Delete"><Trash2 size={13} /></button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
