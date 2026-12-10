import { NextRequest, NextResponse } from "next/server";
import { verifyCode } from "@/lib/codes";
import { isValidEmail, normalizeEmail } from "@/lib/serials";
import { USER_COOKIE, cookieOptions, userToken } from "@/lib/session";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(String(body.email ?? ""));
  const code = String(body.code ?? "").replace(/\D/g, "");
  if (!isValidEmail(email) || code.length !== 6) {
    return NextResponse.json({ error: "Enter the 6-digit code from your email." }, { status: 400 });
  }
  const result = await verifyCode(email, code);
  if (result === "expired") {
    return NextResponse.json(
      { error: "This code has expired or had too many tries. Please request a new code." },
      { status: 400 },
    );
  }
  if (result === "wrong") {
    return NextResponse.json({ error: "That code isn't right. Please check the email and try again." }, { status: 400 });
  }
  const token = userToken(email);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(USER_COOKIE, token.value, cookieOptions(token.maxAge));
  return res;
}
