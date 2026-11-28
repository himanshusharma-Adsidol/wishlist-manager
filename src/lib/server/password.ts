import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/** Passwords are stored only as salted scrypt hashes: scrypt$N$r$p$salt$hash (base64). */
const N = 32768, R = 8, P = 1, LEN = 64;
const derive = (password: string, salt: Buffer, n: number, r: number, p: number, len: number) =>
  new Promise<Buffer>((res, rej) => scrypt(password, salt, len, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P, LEN);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = await derive(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p), want.length).catch(() => null);
  return !!got && got.length === want.length && timingSafeEqual(got, want);
}

/** A real hash of a random password, so a login for an unknown user costs the same time as a real one. */
export const DUMMY_HASH = hashPassword(randomBytes(24).toString("hex"));
