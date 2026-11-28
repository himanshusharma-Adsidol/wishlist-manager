"use client";
import { useState, useEffect, useCallback } from "react";
import { Plus, Pencil, Trash2, X, ExternalLink } from "lucide-react";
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

export default function PrtPage() {
  const [rows, setRows] = useState<Prt[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ notes: string; status: PrtStatus; linkedin: string } | null>(null);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-[1.25rem] font-semibold tracking-tight">PRT Tracker</h2>
          <p className="mt-0.5 text-[0.8125rem] text-muted">
            Track agency PRTs, outreach status, and notes. <span className="num">{rows.length}</span> entries.
          </p>
        </div>
        <button
          onClick={() => { setShowForm(!showForm); setForm(emptyForm()); }}
          className="inline-flex items-center gap-1.5 rounded-ctl border border-line bg-accent px-3 py-1.5 text-[0.8125rem] font-medium text-accent-ink shadow-ctl hover:brightness-110"
        >
          <Plus size={14} /> Add PRT
        </button>
      </div>

      {showForm && (
        <div className="rise rounded-card border border-line bg-surface p-4 shadow-card">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="label-caps mb-1 block">PRT *</label>
              <input
                autoFocus
                value={form.prt}
                onChange={(e) => setForm({ ...form, prt: e.target.value })}
                placeholder="Agency name or PRT"
                className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink"
              />
            </div>
            <div>
              <label className="label-caps mb-1 block">LinkedIn</label>
              <input
                value={form.linkedin}
                onChange={(e) => setForm({ ...form, linkedin: e.target.value })}
                placeholder="https://linkedin.com/…"
                className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink"
              />
            </div>
            <div>
              <label className="label-caps mb-1 block">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as PrtStatus })}
                className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink"
              >
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="label-caps mb-1 block">Notes</label>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Budget timing, follow-ups…"
                className="w-full rounded-ctl border border-line bg-page px-2.5 py-1.5 text-sm outline-none focus:border-ink"
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-ctl border border-line px-3 py-1.5 text-xs hover:bg-hover">Cancel</button>
            <button onClick={add} disabled={!form.prt.trim()} className="rounded-ctl bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink disabled:opacity-40">Save</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-muted">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="rounded-card border border-line bg-surface p-12 text-center text-sm text-muted">No PRTs yet. Click "Add PRT" to get started.</div>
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
                          <button onClick={() => { setEditId(null); setEditForm(null); }} className="rounded-ctl border border-line px-2 py-1 text-[0.6875rem] hover:bg-hover">
                            <X size={12} />
                          </button>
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
