import { NextResponse } from "next/server";
import { USER_COOKIE, cookieOptions } from "@/lib/session";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(USER_COOKIE, "", cookieOptions(0));
  return res;
}
