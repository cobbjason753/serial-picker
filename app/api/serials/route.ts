import { NextRequest, NextResponse } from "next/server";
import { sendSerialConfirmation } from "@/lib/mail";
import { REASON_TEXT, chooseSerial, getPublicState } from "@/lib/serials";
import { currentUserEmail } from "@/lib/session";

export const dynamic = "force-dynamic";

const signedOut = () => NextResponse.json({ error: "Your session has ended. Please sign in again." }, { status: 401 });

export async function GET() {
  const email = await currentUserEmail();
  if (!email) return signedOut();
  const state = await getPublicState(email);
  if (!state) return signedOut();
  return NextResponse.json(state);
}

export async function POST(req: NextRequest) {
  const email = await currentUserEmail();
  if (!email) return signedOut();
  const body = await req.json().catch(() => ({}));
  const result = await chooseSerial(email, Number(body.serial), "user");
  const state = await getPublicState(email);

  if (!result.ok) {
    return NextResponse.json({ error: REASON_TEXT[result.reason], state }, { status: 409 });
  }

  let emailSent = true;
  if (result.changed) {
    try {
      const deadline = state?.window.deadline ? new Date(state.window.deadline) : null;
      await sendSerialConfirmation(email, result.serial, result.previous, deadline);
    } catch (err) {
      console.error("confirmation email failed", err);
      emailSent = false;
    }
  }
  return NextResponse.json({ ok: true, serial: result.serial, emailSent, state });
}
