import { NextResponse } from "next/server";
import { guard } from "@/lib/server/auth";
import { readGoogleSheet } from "@/lib/server/gsheet";
import { bad, str } from "@/lib/server/http";

export const maxDuration = 30;

/**
 * Reads a Google Sheet as CSV, plus the rows its owner hid or filtered out.
 * The sheet must be shared as "Anyone with the link can view"; private sheets are reported as such.
 */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const r = await readGoogleSheet(str(b?.url, 600));
  if (!r.ok) return bad(r.error, r.status);
  return NextResponse.json({ text: r.text, hidden: r.hidden ?? [], hiddenKnown: r.hidden !== null });
}
