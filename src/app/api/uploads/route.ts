import { revalidatePath } from "next/cache";
import { after, NextResponse } from "next/server";
import { clientIp, guard } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { bad, isDate, str } from "@/lib/server/http";
import { findAndSave } from "@/lib/server/linkedin-run";
import { cleanItem } from "@/lib/server/sanitize";
import { getOffers } from "@/lib/data";
import { newId, saveUpload } from "@/lib/server/store";
import { TEAM } from "@/lib/team";
import type { ParsedItem, ReviewItem, StoredRequest, Upload } from "@/lib/types";

/** `publishers` / `date` / `firstDate` on an item come from a spreadsheet row and override the form's publisher and date. */
type Incoming = Partial<ParsedItem> & { review?: boolean; publishers?: unknown; date?: unknown; firstDate?: unknown };
const SOURCES = ["text", "image", "excel"] as const;
export const maxDuration = 60;

export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as
    | { publisher?: unknown; date?: unknown; postedBy?: unknown; source?: unknown; items?: Incoming[] }
    | null;
  if (!Array.isArray(b?.items) || !b.items.length) return bad("There is nothing to save.");
  const source = SOURCES.find((s) => s === b.source) ?? "text";
  if (b.items.length > (source === "excel" ? 3000 : 400)) return bad(`That is too many lines for one upload (${b.items.length}). Split the file and upload it in parts.`);

  const formPublisher = str(b.publisher, 80);
  const tomorrow = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);
  const okDate = (d: unknown): d is string => isDate(d) && d <= tomorrow && d >= "2015-01-01";
  if (!okDate(b.date)) return bad("Choose a wishlist date that is not in the future.");
  const formDate = b.date;
  const postedBy = (TEAM as readonly string[]).includes(str(b.postedBy, 60)) ? str(b.postedBy, 60) : g.user.username;

  // One upload per publisher, so each can be reviewed and undone on its own.
  const groups = new Map<string, { upload: Upload & { id: string }; requests: StoredRequest[]; review: ReviewItem[] }>();
  const groupFor = (publisher: string) => {
    let grp = groups.get(publisher.toLowerCase());
    if (!grp) {
      grp = { upload: { id: newId("up"), date: formDate, publisher, postedBy, lines: 0, reviewLines: 0, source, createdAt: new Date().toISOString() }, requests: [], review: [] };
      groups.set(publisher.toLowerCase(), grp);
    }
    return grp;
  };

  for (const it of b.items) {
    if (!it || typeof it !== "object") continue;
    const c = cleanItem(it);
    if (!c.appName) continue;
    const fromRow = Array.isArray(it.publishers) ? [...new Set(it.publishers.map((p) => str(p, 80)).filter(Boolean))].slice(0, 80) : [];
    const publishers = fromRow.length ? fromRow : formPublisher ? [formPublisher] : [];
    if (!publishers.length) return bad("Choose the publisher this wishlist came from.");
    const date = okDate(it.date) ? it.date : formDate;
    const firstDate = okDate(it.firstDate) && it.firstDate < date ? it.firstDate : undefined;
    for (const publisher of publishers) {
      const grp = groupFor(publisher);
      if (it.review) {
        grp.review.push({ id: `rv_${grp.upload.id}_${grp.review.length}`, item: str(it.raw, 300) || c.appName, publisher: grp.upload.publisher, date, issue: "No store match found. Add a store link or confirm the name." });
      } else grp.requests.push({ ...c, id: newId("rq"), uploadId: grp.upload.id, publisher: grp.upload.publisher, date, ...(firstDate ? { firstDate } : {}) });
    }
  }
  if (!groups.size) return bad("There is nothing to save.");
  if (groups.size > 150) return bad("That file names more than 150 publishers. Check the publisher column.");

  let saved = 0, review = 0;
  for (const grp of groups.values()) {
    grp.upload.lines = grp.requests.length;
    grp.upload.reviewLines = grp.review.length;
    // The upload is dated by the latest wishlist date it contains.
    grp.upload.date = [...grp.requests, ...grp.review].reduce((d, r) => (r.date > d ? r.date : d), "0000-00-00");
    await saveUpload(grp.upload, grp.requests, grp.review);
    saved += grp.requests.length;
    review += grp.review.length;
  }
  await audit("upload", g.user.username, `${source}: ${groups.size} publisher(s), ${saved} offers, ${review} to review`, await clientIp());
  revalidatePath("/", "layout");

  // After the response has gone out: look for LinkedIn pages for the apps just saved.
  // It never delays the upload, and anything not reached in time is picked up by "Find LinkedIn".
  const keys = new Set([...groups.values()].flatMap((grp) => grp.requests.map((r) => r.androidPackage ?? r.iosAppId ?? "")).filter(Boolean));
  if (keys.size) {
    after(async () => {
      const fresh = (await getOffers()).filter((o) => !o.linkedin && !o.linkedinSearched && (keys.has(o.androidPackage ?? "") || keys.has(o.iosAppId ?? "")));
      await findAndSave(fresh, 40_000).catch(() => {});
    });
  }
  return NextResponse.json({ id: [...groups.values()][0].upload.id, saved, review, publishers: groups.size });
}
