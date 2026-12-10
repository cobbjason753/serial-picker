// Admin-only data operations: the invite list, reserved numbers and exports.

import { config } from "./config";
import { getDb } from "./db";
import { isValidEmail, normalizeEmail } from "./serials";

export type Invitee = { email: string; name: string | null; serial: number | null; chosen_at: string | null };
export type Reserved = { serial: number; note: string | null };

export async function listInvitees(): Promise<Invitee[]> {
  const db = await getDb();
  const { rows } = await db.query<Invitee>(
    `SELECT email, name, serial, chosen_at FROM invitees ORDER BY serial NULLS LAST, email`,
  );
  return rows.map((r) => ({ ...r, serial: r.serial === null ? null : Number(r.serial) }));
}

export async function listReserved(): Promise<Reserved[]> {
  const db = await getDb();
  const { rows } = await db.query<Reserved>("SELECT serial, note FROM reserved_serials ORDER BY serial");
  return rows.map((r) => ({ ...r, serial: Number(r.serial) }));
}

/**
 * Reads emails from pasted text or an uploaded CSV/TXT file. Each line may hold
 * an email and, optionally, a name in another column. Header rows are skipped.
 */
export function parseInviteeText(text: string): { entries: { email: string; name: string | null }[]; invalid: string[] } {
  const entries = new Map<string, string | null>();
  const invalid: string[] = [];
  let firstLine = true;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const isFirst = firstLine;
    firstLine = false;
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, "").trim());
    const emailCell = cells.find((c) => c.includes("@"));
    if (!emailCell) {
      if (!isFirst) invalid.push(line); // the first line may be a header like "email,name"
      continue;
    }
    const email = normalizeEmail(emailCell.replace(/^.*<(.+)>.*$/, "$1"));
    if (!isValidEmail(email)) {
      invalid.push(line);
      continue;
    }
    const name = cells.filter((c) => c && c !== emailCell).join(" ").trim() || null;
    if (!entries.has(email) || (name && !entries.get(email))) entries.set(email, name);
  }
  return { entries: [...entries].map(([email, name]) => ({ email, name })), invalid };
}

export async function addInvitees(text: string): Promise<{ added: number; alreadyListed: number; invalid: string[] }> {
  const { entries, invalid } = parseInviteeText(text);
  const db = await getDb();
  let added = 0;
  for (const { email, name } of entries) {
    const { rows } = await db.query(
      `INSERT INTO invitees (email, name) VALUES ($1, $2)
       ON CONFLICT (email) DO UPDATE SET name = COALESCE(invitees.name, EXCLUDED.name)
       RETURNING (xmax = 0) AS inserted`,
      [email, name],
    );
    if ((rows[0] as { inserted?: boolean } | undefined)?.inserted) added++;
  }
  return { added, alreadyListed: entries.length - added, invalid };
}

export async function removeInvitee(email: string): Promise<void> {
  const db = await getDb();
  await db.query(
    `WITH del AS (DELETE FROM invitees WHERE email = $1 RETURNING email, serial)
     INSERT INTO serial_history (email, old_serial, new_serial, actor)
     SELECT email, serial, NULL, 'admin (removed from list)' FROM del WHERE serial IS NOT NULL`,
    [email],
  );
  await db.query("DELETE FROM login_codes WHERE email = $1", [email]);
}

/** Parses "1, 7, 100-105" into a sorted list of numbers within 1..max. */
export function parseSerialSpec(spec: string): { serials: number[]; invalid: string[] } {
  const out = new Set<number>();
  const invalid: string[] = [];
  for (const part of spec.split(/[\s,;]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) {
      invalid.push(part);
      continue;
    }
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    if (lo < 1 || hi > config.maxSerial) {
      invalid.push(part);
      continue;
    }
    for (let n = lo; n <= hi; n++) out.add(n);
  }
  return { serials: [...out].sort((x, y) => x - y), invalid };
}

export async function addReserved(
  spec: string,
  note: string | null,
): Promise<{ added: number[]; alreadyTaken: number[]; invalid: string[] }> {
  const { serials, invalid } = parseSerialSpec(spec);
  const db = await getDb();
  const added: number[] = [];
  const alreadyTaken: number[] = [];
  for (const n of serials) {
    const { rows } = await db.query(
      `INSERT INTO reserved_serials (serial, note)
       SELECT $1::int, $2 WHERE NOT EXISTS (SELECT 1 FROM invitees WHERE serial = $1::int)
       ON CONFLICT (serial) DO UPDATE SET note = COALESCE(EXCLUDED.note, reserved_serials.note)
       RETURNING serial`,
      [n, note],
    );
    if (rows.length) added.push(n);
    else alreadyTaken.push(n);
  }
  return { added, alreadyTaken, invalid };
}

export async function removeReserved(serial: number): Promise<void> {
  const db = await getDb();
  await db.query("DELETE FROM reserved_serials WHERE serial = $1", [serial]);
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
  // Prefix cells that spreadsheet apps would treat as formulas.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Master list: one row per serial number 1..max, showing who holds it. */
export async function exportMasterCsv(): Promise<string> {
  const [invitees, reserved] = await Promise.all([listInvitees(), listReserved()]);
  const bySerial = new Map(invitees.filter((i) => i.serial !== null).map((i) => [i.serial!, i]));
  const reservedBy = new Map(reserved.map((r) => [r.serial, r]));
  const rows: unknown[][] = [];
  for (let n = 1; n <= config.maxSerial; n++) {
    const holder = bySerial.get(n);
    const res = reservedBy.get(n);
    if (holder) rows.push([n, "Chosen", holder.email, holder.name, holder.chosen_at]);
    else if (res) rows.push([n, "Reserved", "", res.note, ""]);
    else rows.push([n, "Available", "", "", ""]);
  }
  for (const i of invitees.filter((i) => i.serial === null)) rows.push(["", "No number yet", i.email, i.name, ""]);
  return toCsv(["serial", "status", "email", "name_or_note", "chosen_at"], rows);
}

export async function exportHistoryCsv(): Promise<string> {
  const db = await getDb();
  const { rows } = await db.query<{ at: string; email: string; old_serial: number | null; new_serial: number | null; actor: string }>(
    "SELECT at, email, old_serial, new_serial, actor FROM serial_history ORDER BY id",
  );
  return toCsv(
    ["time_utc", "email", "from_serial", "to_serial", "changed_by"],
    rows.map((r) => [r.at, r.email, r.old_serial, r.new_serial, r.actor]),
  );
}
