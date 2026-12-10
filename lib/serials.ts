// Core rules: who may pick, which numbers are free, and the claim itself.
// Duplicates are impossible because invitees.serial has a UNIQUE constraint:
// if two people submit the same number at the same instant, the database
// accepts exactly one and rejects the other.

import { config } from "./config";
import { getDb, isUniqueViolation } from "./db";

export type Window = { open: boolean; closedManually: boolean; deadline: string | null };

export type PublicState = {
  maxSerial: number;
  window: Window;
  mine: number | null;
  unavailable: number[]; // taken by someone else or reserved
};

export type ChooseResult =
  | { ok: true; serial: number; previous: number | null; changed: boolean }
  | { ok: false; reason: "closed" | "taken" | "reserved" | "out_of_range" | "not_invited" };

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) && email.length <= 254;
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const { rows } = await db.query<{ value: string | null }>("SELECT value FROM settings WHERE key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string | null): Promise<void> {
  const db = await getDb();
  await db.query(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [key, value],
  );
}

export async function getWindow(): Promise<Window> {
  const [closed, deadline] = await Promise.all([getSetting("closed"), getSetting("deadline")]);
  const closedManually = closed === "1";
  const pastDeadline = deadline ? Date.now() >= new Date(deadline).getTime() : false;
  return { open: !closedManually && !pastDeadline, closedManually, deadline: deadline || null };
}

export async function isInvited(email: string): Promise<boolean> {
  const db = await getDb();
  const { rows } = await db.query("SELECT 1 FROM invitees WHERE email = $1", [email]);
  return rows.length > 0;
}

export async function getPublicState(email: string): Promise<PublicState | null> {
  const db = await getDb();
  const me = await db.query<{ serial: number | null }>("SELECT serial FROM invitees WHERE email = $1", [email]);
  if (me.rows.length === 0) return null;
  const mine = me.rows[0].serial;
  const taken = await db.query<{ serial: number }>(
    `SELECT serial FROM invitees WHERE serial IS NOT NULL AND email <> $1
     UNION SELECT serial FROM reserved_serials ORDER BY serial`,
    [email],
  );
  return {
    maxSerial: config.maxSerial,
    window: await getWindow(),
    mine,
    unavailable: taken.rows.map((r) => Number(r.serial)),
  };
}

/**
 * Give `serial` to `email`, replacing any number they held before.
 * `actor` is recorded in the change log ("user" or "admin").
 * Admins may assign while selection is closed; users may not.
 */
export async function chooseSerial(email: string, serial: number, actor: "user" | "admin"): Promise<ChooseResult> {
  if (!Number.isInteger(serial) || serial < 1 || serial > config.maxSerial) return { ok: false, reason: "out_of_range" };
  if (actor === "user" && !(await getWindow()).open) return { ok: false, reason: "closed" };

  const db = await getDb();
  const current = await db.query<{ serial: number | null }>("SELECT serial FROM invitees WHERE email = $1", [email]);
  if (current.rows.length === 0) return { ok: false, reason: "not_invited" };
  if (current.rows[0].serial === serial) return { ok: true, serial, previous: serial, changed: false };

  try {
    const { rows } = await db.query<{ serial: number; old_serial: number | null }>(
      `WITH old AS (SELECT serial FROM invitees WHERE email = $2),
       upd AS (
         UPDATE invitees SET serial = $1::int, chosen_at = now()
         WHERE email = $2 AND NOT EXISTS (SELECT 1 FROM reserved_serials WHERE serial = $1::int)
         RETURNING email, serial
       ),
       log AS (
         INSERT INTO serial_history (email, old_serial, new_serial, actor)
         SELECT upd.email, (SELECT serial FROM old), upd.serial, $3 FROM upd
       )
       SELECT upd.serial, (SELECT serial FROM old) AS old_serial FROM upd`,
      [serial, email, actor],
    );
    if (rows.length === 0) {
      return (await isInvited(email)) ? { ok: false, reason: "reserved" } : { ok: false, reason: "not_invited" };
    }
    const previous = rows[0].old_serial === null ? null : Number(rows[0].old_serial);
    return { ok: true, serial, previous, changed: true };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, reason: "taken" };
    throw err;
  }
}

/** Admin only: remove someone's number so it becomes available again. */
export async function clearSerial(email: string): Promise<void> {
  const db = await getDb();
  await db.query(
    `WITH old AS (SELECT serial FROM invitees WHERE email = $1 AND serial IS NOT NULL),
     upd AS (UPDATE invitees SET serial = NULL, chosen_at = NULL WHERE email = $1 AND serial IS NOT NULL RETURNING email)
     INSERT INTO serial_history (email, old_serial, new_serial, actor)
     SELECT upd.email, (SELECT serial FROM old), NULL, 'admin' FROM upd`,
    [email],
  );
}

export const REASON_TEXT: Record<Exclude<ChooseResult, { ok: true }>["reason"], string> = {
  closed: "Selection has closed, so numbers can no longer be changed.",
  taken: "Sorry, someone else just took that number. Please pick another.",
  reserved: "That number is not available. Please pick another.",
  out_of_range: `Please pick a number from 1 to ${config.maxSerial}.`,
  not_invited: "This email is no longer on the registered list. Please contact support.",
};
