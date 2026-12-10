import { NextResponse } from "next/server";
import { isAdmin } from "./session";

/** Returns a 401 response if the request isn't from a signed-in admin, otherwise null. */
export async function denyUnlessAdmin(): Promise<NextResponse | null> {
  return (await isAdmin()) ? null : NextResponse.json({ error: "Please sign in as admin." }, { status: 401 });
}
