import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getReviewItems } from "@/lib/data";
import { clientIp, guard } from "@/lib/server/auth";
import { bad, str } from "@/lib/server/http";
import { cleanItem } from "@/lib/server/sanitize";
import { audit } from "@/lib/server/audit";
import { closeReview, newId } from "@/lib/server/store";
import type { ParsedItem } from "@/lib/types";

/** Closes a review line: either dismiss it, or add it to the wishlist as an offer. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown; item?: Partial<ParsedItem> } | null;
  const id = str(b?.id, 200);
  const target = (await getReviewItems()).find((r) => r.id === id);
  if (!target) return bad("That item was already handled.", 404);
  if (b?.action !== "dismiss" && b?.action !== "add") return bad("Unknown action.");
  const c = b.action === "add" && b.item && typeof b.item === "object" ? cleanItem(b.item) : null;
  if (b.action === "add" && !c?.appName) return bad("Give the app a name.");

  const fromUpload = id.match(/^rv_(up_[a-z0-9]+)_\d+$/)?.[1];
  await closeReview(
    id,
    id.startsWith("imp_"),
    c ? { ...c, id: newId("rq"), uploadId: fromUpload ?? "review", publisher: target.publisher, date: target.date } : null,
  );
  await audit(`review_${b.action}`, g.user.username, target.item, await clientIp());
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
