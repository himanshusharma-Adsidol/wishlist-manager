import { BarChart3, Building2, Flame, GitCompareArrows, Scale, Globe, Layers, LayoutGrid, ListChecks, Upload, Users, FileStack, Handshake, type LucideIcon } from "lucide-react";

export type NavGroup = "publishers" | "advertisers" | "match" | "prt";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  group: NavGroup;
  blurb: string;
}

export const GROUPS: { id: NavGroup; label: string }[] = [
  { id: "publishers", label: "Publishers" },
  { id: "advertisers", label: "Advertisers" },
  { id: "match", label: "Matching" },
  { id: "prt", label: "PRT" },
];

export const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutGrid, group: "publishers", blurb: "Demand at a glance" },
  { href: "/offers", label: "Wishlist Offers", icon: Layers, group: "publishers", blurb: "Every app requested, searchable and sortable." },
  { href: "/geos", label: "By Geo", icon: Globe, group: "publishers", blurb: "Which markets publishers are asking for." },
  { href: "/verticals", label: "By Vertical", icon: BarChart3, group: "publishers", blurb: "Demand split across verticals." },
  { href: "/publishers", label: "By Publisher", icon: Users, group: "publishers", blurb: "What each publisher wants to run." },
  { href: "/top-demand", label: "Top Demand", icon: Flame, group: "publishers", blurb: "Apps requested by the most publishers." },
  { href: "/uploads", label: "Uploads", icon: Upload, group: "publishers", blurb: "Every wishlist upload, who posted it and when." },
  { href: "/review", label: "Needs Review", icon: ListChecks, group: "publishers", blurb: "Lines the parser could not place confidently." },
  { href: "/advertisers", label: "Advertiser Offers", icon: Building2, group: "advertisers", blurb: "Every campaign from the agencies' offer lists." },
  { href: "/advertisers/lists", label: "Offer Lists", icon: FileStack, group: "advertisers", blurb: "Uploaded offer lists, per advertiser." },
  { href: "/compare", label: "Compare Payouts", icon: Scale, group: "match", blurb: "Which agency pays most for the same app." },
  { href: "/matches", label: "Match Offers", icon: GitCompareArrows, group: "match", blurb: "Advertiser offers that publishers have asked for." },
  { href: "/prt", label: "PRT", icon: Handshake, group: "prt", blurb: "Track agency PRTs, outreach status and notes." },
];

/** The nav item for a path: the longest href that matches wins, so /advertisers/lists is not taken for /advertisers. */
export function navFor(pathname: string): NavItem {
  return (
    [...NAV]
      .sort((a, b) => b.href.length - a.href.length)
      .find((n) => (n.href === "/" ? pathname === "/" : pathname === n.href || pathname.startsWith(n.href + "/"))) ?? NAV[0]
  );
}
