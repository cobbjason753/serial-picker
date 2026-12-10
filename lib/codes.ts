// One-time login codes. Codes are stored only as an HMAC hash, expire after
// a few minutes, and are deleted as soon as they are used.

import crypto from "node:crypto";
import { config, sessionSecret } from "./config";
import { getDb } from "./db";

function hashCode(email: string, code: string): string {
  return crypto.createHmac("sha256", sessionSecret()).update(`${email}:${code}`).digest("hex");
}

/** Creates a new code for `email`, or returns null if one was sent too recently. */
export async function issueCode(email: string): Promise<string | null> {
  const db = await getDb();
  await db.query("DELETE FROM login_codes WHERE expires_at < now() - interval '1 day'");
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const expires = new Date(Date.now() + config.codeTtlMinutes * 60_000).toISOString();
  const resendBefore = new Date(Date.now() - config.codeResendSeconds * 1000).toISOString();
  const { rows } = await db.query(
    `INSERT INTO login_codes (email, code_hash, expires_at, attempts, sent_at)
     VALUES ($1, $2, $3::timestamptz, 0, now())
     ON CONFLICT (email) DO UPDATE
       SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now()
       WHERE login_codes.sent_at < $4::timestamptz
     RETURNING email`,
    [email, hashCode(email, code), expires, resendBefore],
  );
  return rows.length > 0 ? code : null;
}

export type VerifyResult = "ok" | "wrong" | "expired";

export async function verifyCode(email: string, code: string): Promise<VerifyResult> {
  const db = await getDb();
  const { rows } = await db.query<{ code_hash: string }>(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE email = $1 AND expires_at > now() AND attempts < $2
     RETURNING code_hash`,
    [email, config.codeMaxAttempts],
  );
  if (rows.length === 0) return "expired";
  const expected = Buffer.from(rows[0].code_hash, "hex");
  const given = Buffer.from(hashCode(email, code), "hex");
  if (!crypto.timingSafeEqual(expected, given)) return "wrong";
  await db.query("DELETE FROM login_codes WHERE email = $1", [email]);
  return "ok";
}
