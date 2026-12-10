// Signed, http-only cookies. No account table: the cookie just says
// "this browser proved it controls <email> until <time>".

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { config, sessionSecret } from "./config";

export const USER_COOKIE = "sn_user";
export const ADMIN_COOKIE = "sn_admin";

type UserPayload = { e: string; exp: number };
type AdminPayload = { admin: true; exp: number };

function mac(body: string): string {
  return crypto.createHmac("sha256", sessionSecret()).update(body).digest("base64url");
}

export function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function verify<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(mac(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as T;
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

export function userToken(email: string): { value: string; maxAge: number } {
  const maxAge = config.userSessionHours * 3600;
  return { value: sign({ e: email, exp: Date.now() + maxAge * 1000 }), maxAge };
}

export function adminToken(): { value: string; maxAge: number } {
  const maxAge = config.adminSessionHours * 3600;
  return { value: sign({ admin: true, exp: Date.now() + maxAge * 1000 }), maxAge };
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function currentUserEmail(): Promise<string | null> {
  const jar = await cookies();
  return verify<UserPayload>(jar.get(USER_COOKIE)?.value)?.e ?? null;
}

export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verify<AdminPayload>(jar.get(ADMIN_COOKIE)?.value)?.admin === true;
}

/** Constant-time string comparison (hashes first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
