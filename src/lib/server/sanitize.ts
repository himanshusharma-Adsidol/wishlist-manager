import "server-only";
import { verticalFor } from "../classify";
import { normaliseGeo } from "../geo";
import { appleUrl, playUrl } from "../keys";
import { VERTICALS } from "../verticals";
import type { ParsedItem, Platform } from "../types";
import { str } from "./http";

const ICON_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(mzstatic\.com|googleusercontent\.com)\//i;

/**
 * Rebuilds an item sent by the browser from validated parts only. Store links
 * are generated here from the package / app id rather than trusted, so a
 * crafted request cannot plant an arbitrary or script link in the panel.
 */
export function cleanItem(it: Partial<ParsedItem>) {
  const appName = str(it.appName, 160);
  const pkg = str(it.androidPackage, 200);
  const androidPackage = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(pkg) ? pkg : null;
  const iosId = str(it.iosAppId, 20);
  const iosAppId = /^\d{5,12}$/.test(iosId) ? iosId : null;
  const cc = str(it.iosUrl, 500).match(/^https:\/\/apps\.apple\.com\/([a-z]{2})\//)?.[1] ?? "us";
  const icon = str(it.iconUrl, 600);
  return {
    appName,
    geos: [...new Set((Array.isArray(it.geos) ? it.geos : []).map((g) => normaliseGeo(String(g))).filter((g): g is string => !!g))].slice(0, 60),
    platform: (["both", "ios", "android"] as Platform[]).includes(it.platform as Platform) ? (it.platform as Platform) : ("both" as Platform),
    androidPackage,
    androidUrl: androidPackage ? playUrl(androidPackage) : null,
    iosAppId,
    iosUrl: iosAppId ? appleUrl(iosAppId, cc) : null,
    vertical: (VERTICALS as readonly string[]).includes(String(it.vertical)) ? String(it.vertical) : verticalFor(null, appName),
    storeCategory: str(it.storeCategory, 80) || null,
    iconUrl: ICON_HOSTS.test(icon) ? icon : null,
    developer: str(it.developer, 160) || null,
  };
}
