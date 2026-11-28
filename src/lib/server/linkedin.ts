import "server-only";
import { normName } from "../keys";
import type { Offer } from "../types";
import { storeWebsite } from "./enrich";
import { fetchPublicHtml } from "./safe-fetch";

/**
 * Finds a company's LinkedIn page without ever contacting LinkedIn: it reads
 * the developer's own website (taken from the app-store listing) and picks
 * out the LinkedIn link companies put in their header or footer. No LinkedIn
 * account, cookie or page is involved, so nothing can be rate-limited or blocked.
 */
const LINK_RE = /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(company|showcase|school)\/([A-Za-z0-9_%.\-]+)/gi;
/** Site builders and social hosts whose own LinkedIn link says nothing about the developer. */
const NOT_A_COMPANY_SITE = /(^|\.)(facebook|instagram|twitter|x|t|telegram|youtube|tiktok|linktr|google|apple|medium|github|notion|wixsite|wordpress|blogspot|weebly|sites\.google|bit|play\.google|apps\.apple|whatsapp|discord|reddit|vk|zendesk|freshdesk|helpshift|intercom)\.(com|me|ee|ly|io|so|ru|site|org|net)$/i;
const GENERIC_SLUGS = new Set(["linkedin", "wix-com", "wordpress", "shopify", "squarespace", "webflow", "godaddy", "google", "apple", "meta", "facebook", "hubspot", "zendesk", "cloudflare", "appsflyer", "adjust"]);

export function normaliseLinkedin(raw: string): string | null {
  const m = raw.trim().match(/^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(company|showcase|school)\/([A-Za-z0-9_%.\-]{2,100})\/?(?:[?#].*)?$/i);
  return m ? `https://www.linkedin.com/${m[1].toLowerCase()}/${m[2].replace(/\/$/, "")}` : null;
}
export const linkedinSlug = (url: string) => decodeURIComponent(url.split("/").filter(Boolean).pop() ?? "").toLowerCase();

function pickLink(html: string, hints: string[]): string | null {
  const count = new Map<string, { n: number; url: string }>();
  for (const m of html.matchAll(LINK_RE)) {
    const slug = m[2].replace(/[.\-_]+$/, "");
    if (m[1].toLowerCase() !== "company" && count.size) continue; // a showcase or school page only if nothing better
    if (slug.length < 2 || GENERIC_SLUGS.has(slug.toLowerCase())) continue;
    const key = slug.toLowerCase();
    const e = count.get(key) ?? { n: 0, url: `https://www.linkedin.com/${m[1].toLowerCase()}/${slug}` };
    e.n++;
    count.set(key, e);
  }
  if (!count.size) return null;
  // Several companies linked on one page (partners, investors): prefer the one whose handle resembles the developer or its domain.
  const words = hints.flatMap((h) => normName(h).split(" ")).filter((w) => w.length >= 3);
  const score = (slug: string, n: number) => (words.some((w) => slug.replace(/[^a-z0-9]/g, "").includes(w)) ? 100 : 0) + n;
  return [...count.entries()].sort((a, b) => score(b[0], b[1].n) - score(a[0], a[1].n))[0][1].url;
}

export interface Found {
  url: string | null;
  source: "website" | "none";
  website: string | null;
}

const TWO_PART_TLD = /\.(com|co|net|org|gov|edu|ac)\.[a-z]{2}$/i;
/** "atencion.openbank.mx" -> "openbank.mx"; "www.c6bank.com.br" -> "c6bank.com.br". */
export function baseDomain(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  const keep = TWO_PART_TLD.test(host) ? 3 : 2;
  return parts.slice(-keep).join(".");
}

type Target = Pick<Offer, "iosAppId" | "androidPackage" | "geos" | "developer" | "appName">;

export async function findLinkedin(o: Target): Promise<Found> {
  const site = await storeWebsite(o).catch(() => null);
  let origin: URL | null = null;
  try {
    origin = site ? new URL(site) : null;
  } catch {}
  const usable = origin && !NOT_A_COMPANY_SITE.test(origin.hostname) ? origin : null;
  const brand = o.appName.split(/[:\-–|(]/)[0].trim();

  if (site) {
    // The listing sometimes points straight at LinkedIn.
    const direct = normaliseLinkedin(site);
    if (direct) return { url: direct, source: "website", website: site };
  }
  if (usable) {
    const root = `https://${baseDomain(usable.hostname)}`;
    const hints = [o.developer ?? "", baseDomain(usable.hostname).split(".")[0], brand];
    // The page the listing names, the site's front page, the main domain, then the usual "about" pages.
    const tries = [...new Set([site!, usable.origin + "/", root + "/", `https://www.${baseDomain(usable.hostname)}/`, root + "/about", root + "/about-us", root + "/contact"])];
    for (const t of tries.slice(0, 5)) {
      const page = await fetchPublicHtml(t).catch(() => null);
      if (!page) continue;
      const url = pickLink(page.html, hints);
      if (url) return { url, source: "website", website: site };
    }
  }
  return { url: null, source: "none", website: site };
}

/** Where a LinkedIn page found for this offer is stored: on the developer when there is one, so its other apps get it too. */
export const linkKey = (o: Pick<Offer, "id" | "developer">) => {
  const dev = normName(o.developer ?? "");
  return dev.length >= 3 ? `dev:${dev}` : `offer:${o.id}`;
};
