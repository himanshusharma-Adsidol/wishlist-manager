import "server-only";
import { requireUser } from "@/lib/server/auth";
import { query } from "./db";

const PRTS_SCHEMA = `
create table if not exists prts (
  id text primary key,
  prt text not null,
  linkedin text,
  date_added date not null default current_date,
  status text not null default 'Approaching',
  notes text
);
create index if not exists prts_status_idx on prts (status);
`;

export async function GET() {
  const user = await requireUser();
  if (user.role !== "admin") return new Response("Forbidden", { status: 403 });
  try {
    const stmts = PRTS_SCHEMA.split(";").map((s) => s.trim()).filter(Boolean);
    for (const stmt of stmts) await query(stmt);
    const rows = await query<{ ok: number }>("select count(*)::int as ok from prts");
    return new Response(JSON.stringify({ ok: true, count: rows[0]?.ok ?? 0 }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
}
