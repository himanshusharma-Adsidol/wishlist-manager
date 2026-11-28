import "server-only";
import { query } from "./db";

/** Security and activity trail: sign-ins, failed attempts, uploads, undos. Never blocks the request it records. */
export async function audit(action: string, username: string | null, detail: string | null, ip: string | null) {
  await query("insert into audit_log (username, action, detail, ip) values ($1, $2, $3, $4)", [username, action, detail?.slice(0, 500) ?? null, ip]).catch(() => {});
}
