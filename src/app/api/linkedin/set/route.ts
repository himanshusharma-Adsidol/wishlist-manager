import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getOffers } from "@/lib/data";
import { clientIp, guard } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { bad, str } from "@/lib/server/http";
import { linkKey, normaliseLinkedin } from "@/lib/server/linkedin";
import { setLink } from "@/lib/server/store";

/** Sets, confirms or removes an offer's LinkedIn page by hand. Only real linkedin.com company addresses are accepted. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const b = (await req.json().catch(() => null)) as { id?: unknown; url?: unknown } | null;
  const o = (await getOffers()).find((x) => x.id === str(b?.id, 200));
  if (!o) return bad("Unknown offer.", 404);
  const raw = str(b?.url, 300);
  if (!raw) {
    // Removed by a person: remembered, so the finder does not put it back.
    await setLink(linkKey(o), null, "none", "manual");
    if (linkKey(o) !== `offer:${o.id}`) await setLink(`offer:${o.id}`, null, "none", "manual");
  } else {
    const url = normaliseLinkedin(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!url) return bad("That is not a LinkedIn company page. It should look like linkedin.com/company/name.");
    await setLink(linkKey(o), url, "confirmed", "manual");
    await setLink(`offer:${o.id}`, url, "confirmed", "manual");
  }
  await audit("linkedin_set", g.user.username, `${o.appName}: ${raw || "removed"}`, await clientIp());
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
