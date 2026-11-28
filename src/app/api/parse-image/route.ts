import { NextResponse } from "next/server";
import { guard } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";

const PROMPT = `These are screenshots of an app wishlist that an affiliate publisher sent (a chat message, sheet or list of mobile apps they want to run).
Transcribe every app in it, one per line, in reading order, as plain text:
App name — GEO codes — platform — store link
Rules: copy app names exactly as written. Use ISO 2-letter country codes separated by commas when geos are shown (WW for worldwide). Write iOS, Android or both only when the image says so. Include a Play Store or App Store link or package id only if it is visible. Leave out any part that is not shown. If a geo appears as a heading above a group of apps, repeat it on each of those lines. Output only the lines, nothing else. If there are no apps, output nothing.`;

/**
 * Reads wishlist screenshots with Claude when ANTHROPIC_API_KEY is set.
 * Without a key it answers { fallback: true } and the browser reads the text on-device instead.
 */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("deny" in g) return g.deny;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ fallback: true });
  const form = await req.formData().catch(() => null);
  const files = (form?.getAll("images") ?? []).filter((f): f is File => f instanceof File);
  if (!files.length) return bad("Add at least one image.");
  if (files.length > 10) return bad("Upload at most 10 images at a time.");
  const content: unknown[] = [];
  for (const f of files) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return bad("Only PNG, JPG and WebP images are supported.");
    if (f.size > 4_500_000) return bad(`${f.name} is larger than 4.5 MB.`);
    content.push({
      type: "image",
      source: { type: "base64", media_type: f.type, data: Buffer.from(await f.arrayBuffer()).toString("base64") },
    });
  }
  content.push({ type: "text", text: PROMPT });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
      max_tokens: 4096,
      messages: [{ role: "user", content }],
    }),
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!res?.ok) return bad("The image could not be read right now. Try again, or paste the text instead.", 502);
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();
  return NextResponse.json({ text, engine: "claude" });
}
