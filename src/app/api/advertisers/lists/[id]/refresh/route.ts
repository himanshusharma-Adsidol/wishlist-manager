import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { guard } from "@/lib/server/auth";
import { refreshOffers } from "@/lib/server/adv-names";
import { bad } from "@/lib/server/http";
import { readAdvRaw, readAdvertisers, replaceAdvOffers } from "@/lib/server/store";
import { rereadSheet, type RawSheet } from "@/lib/server/adv-reread";

export const maxDuration = 60;
const STEP = 30;

/** Refreshes an uploaded list against the store listings, STEP offers per call; the browser calls again with `next` until done. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  const b = (await req.json().catch(() => null)) as { from?: unknown } | null;
  const from = typeof b?.from === "number" && b.from >= 0 ? Math.floor(b.from) : 0;
  const list = /^al_[a-z0-9]{6,40}$/.test(id) ? (await readAdvertisers()).find((l) => l.id === id) : undefined;
  if (!list) return bad("That offer list no longer exists.", 404);
  // First call: when the uploaded sheet was kept, read it again with today's rules.
  let base = list.offers;
  if (from === 0) {
    const raw = (await readAdvRaw(id)) as RawSheet | null;
    if (raw?.rows?.length) {
      base = rereadSheet(raw);
      await replaceAdvOffers(id, base);
    }
  }
  const part = await refreshOffers(base.slice(from, from + STEP));
  const offers = [...base.slice(0, from), ...part, ...base.slice(from + STEP)];
  await replaceAdvOffers(id, offers);
  const next = from + STEP < offers.length ? from + STEP : null;
  if (next === null) revalidatePath("/", "layout");
  return NextResponse.json({ next, total: offers.length, fixed: part.filter((o) => o.storeName && !o.linkMismatch).length, mismatched: part.filter((o) => o.linkMismatch).length });
}
