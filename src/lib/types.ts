export type Platform = "both" | "ios" | "android";

export interface Offer {
  id: string;
  appName: string;
  geos: string[];
  countries: string[];
  platform: Platform;
  androidUrl: string | null;
  androidPackage: string | null;
  iosUrl: string | null;
  iosAppId: string | null;
  linkedin: string | null;
  /** confirmed: set by a person or imported. suggested: found automatically, not yet checked. */
  linkedinStatus?: "confirmed" | "suggested";
  /** True once the automatic finder has looked and found nothing. */
  linkedinSearched?: boolean;
  publishers: string[];
  publisherCount: number;
  firstRequested: string; // YYYY-MM-DD
  lastRequested: string;
  vertical: string;
  storeCategory: string | null;
  iconUrl: string | null;
  developer: string | null;
}

export interface Upload {
  /** Present on uploads made in the panel; imported history has none. */
  id?: string;
  date: string;
  publisher: string;
  postedBy: string;
  lines: number;
  source?: "text" | "image" | "excel" | "import";
  createdAt?: string;
  reviewLines?: number;
}

export interface ReviewItem {
  id: string;
  item: string;
  publisher: string;
  date: string;
  issue: string;
}

export interface Publisher {
  name: string;
  offerCount: number;
  firstSeen: string;
  lastSeen: string;
}

export interface Geo {
  code: string;
  country: string;
  offerCount: number;
}

/** One line of a wishlist after parsing and store lookup, as shown in the upload preview. */
export interface ParsedItem {
  rid: string;
  raw: string;
  appName: string;
  geos: string[];
  platform: Platform;
  androidUrl: string | null;
  androidPackage: string | null;
  iosUrl: string | null;
  iosAppId: string | null;
  vertical: string;
  storeCategory: string | null;
  iconUrl: string | null;
  developer: string | null;
  /** How the app was identified: already in the wishlist, from its store link, by store search, or not at all. */
  match: "existing" | "store" | "search" | "none";
}

/** A saved request: one app asked for by one publisher on one date. */
export interface StoredRequest extends Omit<ParsedItem, "rid" | "raw" | "match"> {
  id: string;
  uploadId: string;
  publisher: string;
  date: string;
  /** Set when a spreadsheet row carried a first and a last date; `date` is then the last one. */
  firstDate?: string;
}

/** One campaign from an advertiser's (agency's) offer list. */
export interface AdvOffer {
  id: string;
  /** The agency's own offer or campaign id, when the sheet has one. */
  offerId: string | null;
  /** The offer name exactly as the agency wrote it. */
  name: string;
  /** App name worked out from the offer name or an app column; used for matching. */
  appName: string;
  geos: string[];
  platform: Platform | null;
  androidPackage: string | null;
  iosAppId: string | null;
  previewUrl: string | null;
  payout: string | null;
  model: string | null;
  cap: string | null;
  kpi: string | null;
  status: string | null;
  category: string | null;
  /** CTA / VTA / CTV, read from the whole row of the sheet. */
  attribution?: ("CTA" | "VTA" | "CTV")[];
  /** Measurement partner: AppsFlyer, Adjust, Singular, Branch, API... */
  mmp?: string | null;
  /** Every other column of the sheet, header -> cell text, so nothing in the brief is lost. */
  extra?: Record<string, string>;
  /** Name, icon and developer from the app's store listing. */
  storeName?: string | null;
  iconUrl?: string | null;
  developer?: string | null;
  /** The store link in the sheet points at a different app than the offer name says; it is not used for matching. */
  linkMismatch?: boolean;
  /** The row is hidden or filtered out in the agency's own sheet. Kept, but never shown among live offers. */
  hidden?: boolean;
  /** The agency has taken the row out of its sheet. Kept for the record, but never shown among live offers. */
  removed?: boolean;
  /** The app name was set by hand in the upload preview; refreshes keep it. */
  nameLocked?: boolean;
}

export interface AdvList {
  id: string;
  advertiser: string;
  createdAt: string;
  /** Replaced lists stay in history but are not used for matching. */
  active: boolean;
  postedBy: string;
  source: "excel" | "paste" | "gsheet";
  fileName: string | null;
  count: number;
  offers: AdvOffer[];
}

export interface PublisherAsk {
  name: string;
  /** Last time this publisher asked for the app. */
  date: string;
  /** False when the date is estimated: the imported history has no per-publisher dates. */
  exact: boolean;
}

export interface Match {
  adv: AdvOffer & { advertiser: string; listId: string; listDate: string };
  offer: Offer;
  /** How the two were tied together. */
  basis: "store" | "name";
  /** "same": they share a geo. "other": different geos. "unknown": the offer list gives no geo. */
  geo: "same" | "other" | "unknown";
  geoOverlap: string[];
  publishers: PublisherAsk[];
  last: string;
}

export type PrtStatus = "Approaching" | "Replied" | "Onboarded" | "Rejected" | "Not Onboarded";

export interface Prt {
  id: string;
  prt: string;
  linkedin: string | null;
  dateAdded: string;
  status: PrtStatus;
  notes: string | null;
}
