"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fmtDateLong } from "@/lib/format";
import type { Upload } from "@/lib/types";

const SOURCE = { text: "Pasted text", image: "Image", excel: "Excel", import: "Imported" } as const;

export function UploadsTable({ rows }: { rows: Upload[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const undo = (id: string) =>
    start(async () => {
      setError(null);
      const res = await fetch(`/api/uploads/${id}`, { method: "DELETE" });
      if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The upload could not be removed.");
      setConfirm(null);
      router.refresh();
    });

  return (
    <section className="rise scroll-thin overflow-x-auto rounded-card border border-line bg-surface">
      {error && <p className="border-b border-line px-5 py-2 text-[0.8125rem] text-[#b42318]">{error}</p>}
      <table className="w-full min-w-[52rem] border-collapse text-[0.8125rem]">
        <thead>
          <tr className="border-b border-line text-left">
            {["Wishlist date", "Publisher", "Posted by", "Offers", "Source", "Logged", ""].map((h, i) => (
              <th key={i} className="label-caps h-9 whitespace-nowrap px-3 font-medium first:pl-5 last:pr-5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((u, i) => {
            const logged = u.createdAt ? new Date(u.createdAt) : null;
            return (
              <tr key={u.id ?? `imp-${i}`} className="border-b border-line last:border-0 hover:bg-hover">
                <td className="num h-12 whitespace-nowrap px-3 pl-5">{fmtDateLong(u.date)}</td>
                <td className="px-3 font-medium">{u.publisher}</td>
                <td className="px-3 text-muted">{u.postedBy}</td>
                <td className="px-3">
                  <span className="num font-medium">{u.lines}</span>
                  {!!u.reviewLines && <span className="num ml-2 text-[0.75rem] text-muted">+{u.reviewLines} to review</span>}
                </td>
                <td className="px-3">
                  <span className="rounded-[4px] bg-subtle px-1.5 py-0.5 text-[0.6875rem] font-medium text-muted">{SOURCE[u.source ?? "import"]}</span>
                </td>
                <td className="num whitespace-nowrap px-3 text-[0.75rem] text-muted" suppressHydrationWarning>
                  {logged ? logged.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "From the imported sheet"}
                </td>
                <td className="whitespace-nowrap px-3 pr-5 text-right">
                  {u.id &&
                    (confirm === u.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button onClick={() => undo(u.id!)} disabled={pending} className="h-7 rounded-ctl bg-primary px-2.5 text-[0.75rem] font-medium text-primary-fg hover:opacity-90 disabled:opacity-50">
                          {pending ? "Removing" : "Remove upload"}
                        </button>
                        <button onClick={() => setConfirm(null)} disabled={pending} className="h-7 rounded-ctl px-2 text-[0.75rem] text-muted hover:bg-subtle hover:text-ink">
                          Keep
                        </button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirm(u.id!)} className="h-7 rounded-ctl border border-line px-2.5 text-[0.75rem] font-medium hover:border-line-strong hover:bg-surface">
                        Undo
                      </button>
                    ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
