import { NextRequest, NextResponse } from "next/server";
import { issueCode } from "@/lib/codes";
import { sendLoginCode } from "@/lib/mail";
import { isInvited, isValidEmail, normalizeEmail } from "@/lib/serials";

// Always answers the same way, so the page never reveals who is on the list.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(String(body.email ?? ""));
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }
  try {
    if (await isInvited(email)) {
      const code = await issueCode(email);
      if (code) await sendLoginCode(email, code);
    }
  } catch (err) {
    console.error("login code request failed", err);
  }
  return NextResponse.json({ ok: true });
}
