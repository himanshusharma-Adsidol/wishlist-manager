import "server-only";
import { NextResponse } from "next/server";

export const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
