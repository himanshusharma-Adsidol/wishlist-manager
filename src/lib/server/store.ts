import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getUser } from "./auth";
import { query, tx, type Query, migrate } from "./db";
import type { AdvList, AdvOffer, Offer, Prt, ReviewItem, StoredRequest, Upload } from "../types";

/** Everything the panel shows, read in a single round trip and reused for the rest of the request. */
export interface Snapshot {
  seedOffers: Offer[];
  seedUploads: Upload[];
  seedReview: (Omit<ReviewItem, "id"> & { id: string })[];
  uploads: (Upload & { id: string })[];
  requests: StoredRequest[];
  review: ReviewItem[];
  reviewClosed: string[];
  verticals: Record<string, string>;
  links: Record<string, { url: string | null; status: "confirmed" | "suggested" | "none" }>;
}

const agg = (table: string, order: string, expr = "data") =>
  `(select coalesce(json_agg(${expr} order by ${order}), '[]'::json) from ${table})`;

async function loadSnapshot(): Promise<Snapshot> {
  const [row] = await query<Record<string, unknown>>(
    `select
      ${agg("seed_offers", "pos")} as seed_offers,
      ${agg("seed_uploads", "pos")} as seed_uploads,
      ${agg("seed_review", "pos", "data || jsonb_build_object('id', id)")} as seed_review,
      ${agg("uploads", "created_at")} as uploads,
      ${agg("requests", "seq")} as requests,
      ${agg("review", "seq")} as review,
      ${agg("review_closed", "id", "id")} as review_closed,
      (select coalesce(json_object_agg(offer_id, vertical), '{}'::json) from vertical_overrides) as verticals,
      (select coalesce(json_object_agg(key, json_build_object('url', url, 'status', status)), '{}'::json) from linkedin_links) as links,
      (select coalesce(json_object_agg(lower(from_name), to_name), '{}'::json) from publisher_aliases) as aliases`,
  );
  const j = <T,>(v: unknown) => (typeof v === "string" ? JSON.parse(v) : v) as T;
  // Renamed publishers: applied here, once, so every page and count sees the new name.
  const aliases = j<Record<string, string>>(row.aliases);
  const pub = (n: string) => aliases[n.toLowerCase()] ?? n;
  const named = <T extends { publisher: string }>(xs: T[]) => xs.map((x) => ({ ...x, publisher: pub(x.publisher) }));
  const seedOffers = j<Offer[]>(row.seed_offers).map((o) => {
    const ps = [...new Set(o.publishers.map(pub))];
    return { ...o, publishers: ps, publisherCount: ps.length };
  });
  return {
    seedOffers,
    seedUploads: named(j<Upload[]>(row.seed_uploads)),
    seedReview: named(j<Snapshot["seedReview"]>(row.seed_review)),
    uploads: named(j<Snapshot["uploads"]>(row.uploads)),
    requests: named(j<StoredRequest[]>(row.requests)),
    review: named(j<ReviewItem[]>(row.review)),
    reviewClosed: j(row.review_closed),
    verticals: j(row.verticals),
    links: j(row.links),
  };
}

export const readAll = cache(async (): Promise<Snapshot> => {
  // The data gate: nothing is read from the database without a valid session,
  // whichever page or route asked for it.
  if (!(await getUser())) redirect("/login");
  return loadSnapshot();
});

const insRequest = (r: StoredRequest): Query => ({
  text: "insert into requests (id, upload_id, data) values ($1, $2, $3::jsonb)",
  params: [r.id, r.uploadId, JSON.stringify(r)],
});

export async function saveUpload(upload: Upload & { id: string }, requests: StoredRequest[], review: ReviewItem[]) {
  await tx([
    { text: "insert into uploads (id, data) values ($1, $2::jsonb)", params: [upload.id, JSON.stringify(upload)] },
    ...requests.map(insRequest),
    ...review.map((r) => ({
      text: "insert into review (id, upload_id, data) values ($1, $2, $3::jsonb)",
      params: [r.id, upload.id, JSON.stringify(r)],
    })),
  ]);
}

/** Removes an upload with every request and review line it created. Returns false when it does not exist. */
export async function deleteUpload(id: string): Promise<boolean> {
  const found = await query("select 1 from uploads where id = $1", [id]);
  if (!found.length) return false;
  await tx([
    { text: "delete from requests where upload_id = $1", params: [id] },
    { text: "delete from review where upload_id = $1", params: [id] },
    { text: "delete from uploads where id = $1", params: [id] },
  ]);
  return true;
}

/** Closes a review line, optionally turning it into a request. */
export async function closeReview(id: string, imported: boolean, request: StoredRequest | null) {
  await tx([
    ...(request ? [insRequest(request)] : []),
    imported
      ? { text: "insert into review_closed (id) values ($1) on conflict do nothing", params: [id] }
      : { text: "delete from review where id = $1", params: [id] },
  ]);
}

export async function setVertical(offerId: string, vertical: string) {
  await query(
    "insert into vertical_overrides (offer_id, vertical) values ($1, $2) on conflict (offer_id) do update set vertical = excluded.vertical",
    [offerId, vertical],
  );
}

export async function setLink(key: string, url: string | null, status: "confirmed" | "suggested" | "none", source: string) {
  await query(
    `insert into linkedin_links (key, url, status, source) values ($1, $2, $3, $4)
     on conflict (key) do update set url = excluded.url, status = excluded.status, source = excluded.source, updated_at = now()`,
    [key, url, status, source],
  );
}

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

// ── PRTs ──────────────────────────────────────────────────────────────────

export async function getPrts(): Promise<Prt[]> {
  if (!(await getUser())) redirect("/login");
  await migrate();
  const rows = await query<{ id: string; prt: string; linkedin: string | null; date_added: string; status: string; notes: string | null }>(
    "select id, prt, linkedin, to_char(date_added, 'YYYY-MM-DD') as date_added, status, notes from prts order by date_added desc, id",
  );
  return rows.map((r) => ({ id: r.id, prt: r.prt, linkedin: r.linkedin, dateAdded: r.date_added, status: r.status as Prt["status"], notes: r.notes }));
}

export async function savePrt(prt: string, linkedin: string | null, status: Prt["status"], notes: string | null) {
  await migrate();
  const id = newId("prt");
  await query("insert into prts (id, prt, linkedin, status, notes) values ($1, $2, $3, $4, $5)", [id, prt, linkedin, status, notes]);
  return id;
}

export async function updatePrt(id: string, patch: { linkedin?: string | null; status?: Prt["status"]; notes?: string | null }) {
  await migrate();
  const sets: string[] = [];
  const params: unknown[] = [id];
  if (patch.linkedin !== undefined) { sets.push(`linkedin = $${params.length + 1}`); params.push(patch.linkedin); }
  if (patch.status !== undefined) { sets.push(`status = $${params.length + 1}`); params.push(patch.status); }
  if (patch.notes !== undefined) { sets.push(`notes = $${params.length + 1}`); params.push(patch.notes); }
  if (!sets.length) return;
  await query(`update prts set ${sets.join(", ")} where id = $1`, params);
}

export async function deletePrt(id: string) {
  await migrate();
  await query("delete from prts where id = $1", [id]);
}

/** Every advertiser offer list, oldest first. Read once per request, and only for a signed-in user. */
async function loadAdvertisers(): Promise<AdvList[]> {
  const rows = await query<{ id: string; advertiser: string; created_at: string | Date; active: boolean; meta: unknown; offers: unknown }>(
    "select id, advertiser, created_at, active, meta, offers from advertiser_lists order by created_at",
  );
  const j = <T,>(v: unknown) => (typeof v === "string" ? JSON.parse(v) : v) as T;
  return rows.map((r) => {
    const meta = j<{ postedBy?: string; source?: AdvList["source"]; fileName?: string | null }>(r.meta);
    const offers = j<AdvOffer[]>(r.offers);
    return {
      id: r.id,
      advertiser: r.advertiser,
      createdAt: new Date(r.created_at).toISOString(),
      active: r.active,
      postedBy: meta.postedBy ?? "",
      source: meta.source ?? "excel",
      fileName: meta.fileName ?? null,
      count: offers.length,
      offers,
    };
  });
}

export const readAdvertisers = cache(async (): Promise<AdvList[]> => {
  if (!(await getUser())) redirect("/login");
  return loadAdvertisers();
});

/** Saves an offer list. With `replace`, the advertiser's earlier lists stop being used for matching. */
export async function saveAdvList(list: Omit<AdvList, "createdAt" | "active" | "count">, replace: boolean, raw: unknown = null) {
  await tx([
    ...(replace ? [{ text: "update advertiser_lists set active = false where lower(advertiser) = lower($1)", params: [list.advertiser] }] : []),
    {
      text: "insert into advertiser_lists (id, advertiser, meta, offers, raw) values ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)",
      params: [list.id, list.advertiser, JSON.stringify({ postedBy: list.postedBy, source: list.source, fileName: list.fileName }), JSON.stringify(list.offers), raw ? JSON.stringify(raw) : null],
    },
  ]);
}

export async function deleteAdvList(id: string): Promise<string | null> {
  const rows = await query<{ advertiser: string; active: boolean }>("delete from advertiser_lists where id = $1 returning advertiser, active", [id]);
  if (!rows[0]) return null;
  // If the current list was removed, the most recent remaining list of that advertiser takes over.
  if (rows[0].active) {
    const left = await query<{ n: number }>("select count(*)::int as n from advertiser_lists where lower(advertiser) = lower($1) and active", [rows[0].advertiser]);
    if (!left[0]?.n) {
      await query(
        "update advertiser_lists set active = true where id = (select id from advertiser_lists where lower(advertiser) = lower($1) order by created_at desc limit 1)",
        [rows[0].advertiser],
      );
    }
  }
  return rows[0].advertiser;
}

export async function setAdvListActive(id: string, active: boolean) {
  await query("update advertiser_lists set active = $2 where id = $1", [id, active]);
}

export async function replaceAdvOffers(id: string, offers: AdvOffer[]) {
  await query("update advertiser_lists set offers = $2::jsonb where id = $1", [id, JSON.stringify(offers)]);
}

/** Remembers the link a Google Sheet list came from, so it can be checked again. */
export async function setAdvLink(id: string, url: string) {
  await query("update advertiser_lists set meta = meta || $2::jsonb where id = $1", [id, JSON.stringify({ fileName: url })]);
}

/** The sheet as uploaded, for re-reading. Null for lists saved before sheets were kept. */
export async function readAdvRaw(id: string): Promise<unknown | null> {
  const rows = await query<{ raw: unknown }>("select raw from advertiser_lists where id = $1", [id]);
  const v = rows[0]?.raw ?? null;
  return typeof v === "string" ? JSON.parse(v) : v;
}

/**
 * Renames a publisher everywhere. Renaming to a name that already exists merges the two.
 * Earlier renames that pointed at the old name follow it, so chains never form.
 */
export async function renamePublisher(from: string, to: string) {
  await tx([
    { text: "update publisher_aliases set to_name = $2, updated_at = now() where lower(to_name) = lower($1)", params: [from, to] },
    {
      text: "insert into publisher_aliases (from_name, to_name) values ($1, $2) on conflict (from_name) do update set to_name = excluded.to_name, updated_at = now()",
      params: [from, to],
    },
    // A name renamed back to itself needs no alias.
    { text: "delete from publisher_aliases where lower(from_name) = lower(to_name)", params: [] },
  ]);
}
