import { NextResponse } from "next/server";
import { getOffers } from "@/lib/data";
import { parseWishlist, rawFromRow, type RawItem, type RowInput } from "@/lib/parse";
import { enrichItems } from "@/lib/server/enrich";
import { guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";

// Store lookups for a large sheet can take a while.
export const maxDuration = 60;

export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const body = (await req.json().catch(() => null)) as { text?: unknown; rows?: unknown } | null;
  if (Array.isArray(body?.rows)) {
    // Spreadsheet rows: answered one-to-one and in order, so the caller can line results up with its rows.
    if (body.rows.length > 120) return bad("Send at most 120 rows at a time.");
    const raw = body.rows.map((r) => (r && typeof r === "object" ? rawFromRow(r as RowInput) : null));
    const kept = raw.map((r, i) => ({ r, i })).filter((x): x is { r: RawItem; i: number } => !!x.r);
    const items = await enrichItems(kept.map((x) => x.r), await getOffers(), false);
    return NextResponse.json({ items: items.map((it, k) => ({ ...it, row: kept[k].i })) });
  }
  const text = typeof body?.text === "string" ? body.text : "";
  if (!text.trim()) return bad("Paste a wishlist first.");
  if (text.length > 200_000) return bad("That is too much text for one upload. Split it into smaller parts.");
  const raw = parseWishlist(text);
  if (raw.length > 400) return bad(`Found ${raw.length} lines. Upload at most 400 at a time.`);
  const items = await enrichItems(raw, await getOffers());
  return NextResponse.json({ items });
}
