// Sends email through Google Workspace (Gmail SMTP) using nodemailer.
// If SMTP_USER is not set (local development), emails are printed to the
// server console instead of being sent.

import nodemailer, { type Transporter } from "nodemailer";
import { config, formatDateTime, formatSerial } from "./config";

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

function fromAddress(): string {
  return process.env.MAIL_FROM || `${config.brandName} <${process.env.SMTP_USER || config.supportEmail}>`;
}

async function send(to: string, subject: string, text: string, html: string): Promise<void> {
  const t = getTransporter();
  if (!t) {
    console.log(`\n[email not sent: SMTP not configured]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return;
  }
  await t.sendMail({ from: fromAddress(), to, subject, text, html, replyTo: config.supportEmail });
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function layout(bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f5f3ef;font-family:Helvetica,Arial,sans-serif;color:#1c1b19">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:480px;background:#ffffff;border:1px solid #e4e0d8;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 28px 8px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#8a6d3b">${esc(config.brandName)}</td></tr>
<tr><td style="padding:0 28px 28px;font-size:15px;line-height:1.55">${bodyHtml}</td></tr>
</table>
<p style="font-size:12px;color:#857f75;margin-top:16px">Questions? Contact <a href="mailto:${esc(config.supportEmail)}" style="color:#857f75">${esc(config.supportEmail)}</a></p>
</td></tr></table></body></html>`;
}

export async function sendLoginCode(to: string, code: string): Promise<void> {
  const subject = `${code} is your ${config.brandName} sign-in code`;
  const text =
    `Your sign-in code is ${code}\n\n` +
    `Enter it on the serial number page to continue. It expires in ${config.codeTtlMinutes} minutes.\n\n` +
    `If you didn't ask for this code, you can ignore this email.`;
  const html = layout(
    `<p>Your sign-in code is</p>
     <p style="font-size:32px;letter-spacing:.3em;font-weight:bold;margin:8px 0 16px">${esc(code)}</p>
     <p>Enter it on the serial number page to continue. It expires in ${config.codeTtlMinutes} minutes.</p>
     <p style="color:#857f75;font-size:13px">If you didn't ask for this code, you can ignore this email.</p>`,
  );
  await send(to, subject, text, html);
}

export async function sendSerialConfirmation(
  to: string,
  serial: number,
  previous: number | null,
  deadline: Date | null,
): Promise<void> {
  const label = formatSerial(serial);
  const changed = previous !== null && previous !== serial;
  const subject = `Your ${config.brandName} serial number: ${label}`;
  const deadlineText = deadline
    ? `You can change your number until ${formatDateTime(deadline)}. After that it is final.`
    : `You can change your number until selection closes. After that it is final.`;
  const lead = changed
    ? `You changed your serial number from ${formatSerial(previous!)} to ${label} of ${config.maxSerial}.`
    : `You chose serial number ${label} of ${config.maxSerial}.`;
  const text = `${lead}\n\nThis is the number that will be engraved on the back of your watch.\n\n${deadlineText}`;
  const html = layout(
    `<p>${esc(lead)}</p>
     <p style="font-size:40px;font-weight:bold;margin:8px 0 16px">${esc(label)}</p>
     <p>This is the number that will be engraved on the back of your watch.</p>
     <p style="color:#857f75;font-size:13px">${esc(deadlineText)}</p>`,
  );
  await send(to, subject, text, html);
}
