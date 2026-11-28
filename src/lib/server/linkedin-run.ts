import "server-only";
import type { Offer } from "../types";
import { findLinkedin, linkKey } from "./linkedin";
import { setLink } from "./store";

/**
 * Looks up LinkedIn pages for offers that have none and saves what it finds
 * as "suggested". Offers of the same developer are looked up once. Stops when
 * the time budget is used; whatever is left can be picked up by the next run.
 */
export async function findAndSave(offers: Offer[], budgetMs: number): Promise<{ id: string; url: string | null }[]> {
  const started = Date.now();
  const todo = new Map<string, Offer[]>();
  for (const o of offers) {
    if (o.linkedin || (!o.iosAppId && !o.androidPackage)) continue;
    const k = linkKey(o);
    todo.set(k, [...(todo.get(k) ?? []), o]);
  }
  const keys = [...todo.keys()];
  const out: { id: string; url: string | null }[] = [];
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < keys.length; i = next++) {
      if (Date.now() - started > budgetMs) return;
      const group = todo.get(keys[i])!;
      const found = await findLinkedin(group[0]).catch(() => null);
      if (!found) continue;
      await setLink(keys[i], found.url, found.url ? "suggested" : "none", found.source).catch(() => {});
      group.forEach((o) => out.push({ id: o.id, url: found.url }));
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, keys.length) }, worker));
  return out;
}
