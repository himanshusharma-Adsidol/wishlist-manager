import { guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";
import { savePrt } from "@/lib/server/store";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { entries?: { prt: string; linkedin: string; notes: string }[] } | null;
  if (!Array.isArray(b?.entries) || !b.entries.length) return bad("No entries to import.");
  const results: { prt: string; id: string }[] = [];
  for (const e of b.entries.slice(0, 500)) {
    if (!e.prt.trim()) continue;
    const id = await savePrt(e.prt.trim(), e.linkedin.trim() || null, "Approaching", e.notes.trim() || null);
    results.push({ prt: e.prt.trim(), id });
  }
  return NextResponse.json({ imported: results.length, entries: results });
}
