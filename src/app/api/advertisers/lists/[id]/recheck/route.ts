import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { audit } from "@/lib/server/audit";
import { clientIp, guard } from "@/lib/server/auth";
import { recheckList } from "@/lib/server/adv-recheck";
import { readGoogleSheet } from "@/lib/server/gsheet";
import { bad, str } from "@/lib/server/http";
import { readAdvertisers, replaceAdvOffers, setAdvLink } from "@/lib/server/store";

export const maxDuration = 60;

/**
 * Checks a list against its Google Sheet: rows the sheet hides are marked Hidden, offers the list
 * lacked are added, and nothing is deleted. The link is saved with the list for next time.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const { id } = await params;
  const b = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const list = /^al_[a-z0-9]{6,40}$/.test(id) ? (await readAdvertisers()).find((l) => l.id === id) : undefined;
  if (!list) return bad("That offer list no longer exists.", 404);
  const url = str(b?.url, 600) || (/^https:\/\/docs\.google\.com\//.test(list.fileName ?? "") ? list.fileName! : "");
  if (!url) return bad("Paste the Google Sheet link this list came from.");
  const sheet = await readGoogleSheet(url);
  if (!sheet.ok) return bad(sheet.error, sheet.status);
  const r = await recheckList(list.offers, sheet.text, sheet.hidden);
  await replaceAdvOffers(id, r.offers);
  await setAdvLink(id, url.slice(0, 300));
  await audit("offer_list", g.user.username, `${list.advertiser}: sheet checked, ${r.hidden} hidden, ${r.statusChanged} status changes, ${r.added} added, ${r.missingFromSheet.length} no longer in sheet`, await clientIp());
  revalidatePath("/", "layout");
  return NextResponse.json({
    hidden: r.hidden,
    newlyHidden: r.newlyHidden,
    unhidden: r.unhidden,
    statusChanged: r.statusChanged,
    newlyRemoved: r.newlyRemoved,
    added: r.added,
    missingFromSheet: r.missingFromSheet.slice(0, 20),
    missingCount: r.missingFromSheet.length,
    rows: r.rows,
    hiddenKnown: sheet.hidden !== null,
  });
}
