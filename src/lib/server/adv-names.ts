import "server-only";
import { isPaused, mmpFromText, namesAgree, nonLatin } from "../offer-status";
import type { AdvOffer } from "../types";
import { storeListing } from "./enrich";

/**
 * Brings an offer up to date with its store listing: the app's real name, icon and
 * developer. If the sheet's store link points at a different app than the offer
 * name says, the link is flagged and the agency's name is kept.
 * Also fills fields that older uploads did not read (payout from a "PO" column,
 * status from a "Budget" column, MMP from af_ events) from the columns kept in `extra`.
 */
export async function refreshOffer(o: AdvOffer): Promise<AdvOffer> {
  const out: AdvOffer = { ...o };
  const extra = o.extra ?? {};
  if (!out.payout) {
    const keys = Object.keys(extra).filter((k) => /^p\.?o\.?(\s*[(\[$-]|\s+in\b|\s*$)|payout|^price|^rate\b/i.test(k));
    const key = keys.find((k) => /usd|\$|dollar/i.test(k)) ?? keys[0];
    if (key) out.payout = extra[key];
  }
  if (!out.status) {
    const k = Object.keys(extra).find((x) => /^budget$|^state$/i.test(x));
    if (k && isPaused(extra[k])) out.status = extra[k];
  }
  if (!out.mmp) out.mmp = mmpFromText(`${o.kpi ?? ""} ${o.model ?? ""} ${Object.values(extra).join(" ")}`);

  if (!o.androidPackage && !o.iosAppId) return out;
  const listing = await storeListing({ androidPackage: o.androidPackage, iosAppId: o.iosAppId, geos: o.geos }).catch(() => null);
  if (!listing) return out;
  if (namesAgree(o.name, listing.name, listing.developer)) {
    out.storeName = listing.name;
    // Use the store's name, unless it is in another alphabet and the agency wrote it in Latin letters:
    // the team reads and searches the Latin one; the store name stays in the details.
    if (!o.nameLocked && !(nonLatin(listing.name) && !nonLatin(o.appName))) out.appName = listing.name.slice(0, 160);
    out.iconUrl = listing.icon;
    out.developer = listing.developer;
    out.category ??= listing.category;
    out.linkMismatch = false;
  } else {
    out.linkMismatch = true;
    out.storeName = listing.name;
  }
  return out;
}

export async function refreshOffers(offers: AdvOffer[]): Promise<AdvOffer[]> {
  const out: AdvOffer[] = new Array(offers.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < offers.length; i = next++) out[i] = await refreshOffer(offers[i]).catch(() => offers[i]);
  };
  await Promise.all(Array.from({ length: Math.min(6, offers.length) }, worker));
  return out;
}
