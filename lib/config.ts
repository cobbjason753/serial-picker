// Central settings. Everything here can be changed with environment variables
// (see .env.example) without touching code.

export const config = {
  /** Highest serial number people can pick (numbers run 1..max). */
  maxSerial: intEnv("SERIAL_MAX", 300),
  brandName: process.env.BRAND_NAME || "Ozen Watch",
  supportEmail: process.env.SUPPORT_EMAIL || "support@ozenwatch.com",
  /** "If you haven't received the code within X minutes, contact support." */
  codeWaitMinutes: intEnv("CODE_WAIT_MINUTES", 5),
  /** How long a login code stays valid. */
  codeTtlMinutes: intEnv("CODE_TTL_MINUTES", 10),
  /** Wrong guesses allowed per code before a new one must be requested. */
  codeMaxAttempts: 5,
  /** Minimum gap between two code emails to the same address. */
  codeResendSeconds: 60,
  /** How long someone stays signed in after entering their code. */
  userSessionHours: 2,
  adminSessionHours: 12,
};

function intEnv(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] || "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters.");
  }
  return "dev-only-secret-do-not-use-in-production-000";
}

export function formatSerial(n: number): string {
  return `No. ${n}`;
}

/** Formats a date for emails, in the TIMEZONE env var (default US Eastern). */
export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: process.env.TIMEZONE || "America/New_York",
    timeZoneName: "short",
  }).format(d);
}
