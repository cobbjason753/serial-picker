import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, adminToken, cookieOptions, safeEqual } from "@/lib/session";

export async function POST(req: NextRequest) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 12) {
    return NextResponse.json({ error: "ADMIN_PASSWORD is not set (it needs at least 12 characters)." }, { status: 500 });
  }
  const body = await req.json().catch(() => ({}));
  if (!safeEqual(String(body.password ?? ""), expected)) {
    await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }
  const token = adminToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token.value, cookieOptions(token.maxAge));
  return res;
}
