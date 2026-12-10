import { NextRequest, NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/adminRoute";
import { sendSerialConfirmation } from "@/lib/mail";
import { REASON_TEXT, chooseSerial, clearSerial, getWindow, normalizeEmail } from "@/lib/serials";

// Admin override: give someone a specific number, or clear theirs (serial: null).
export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(String(body.email ?? ""));

  if (body.serial === null || body.serial === "") {
    await clearSerial(email);
    return NextResponse.json({ ok: true });
  }

  const result = await chooseSerial(email, Number(body.serial), "admin");
  if (!result.ok) return NextResponse.json({ error: REASON_TEXT[result.reason] }, { status: 409 });

  let emailSent = false;
  if (result.changed && body.notify) {
    try {
      const w = await getWindow();
      await sendSerialConfirmation(email, result.serial, result.previous, w.deadline ? new Date(w.deadline) : null);
      emailSent = true;
    } catch (err) {
      console.error("confirmation email failed", err);
    }
  }
  return NextResponse.json({ ok: true, emailSent });
}
