import { NextResponse } from "next/server";
import { listInvitees, listReserved } from "@/lib/admin";
import { denyUnlessAdmin } from "@/lib/adminRoute";
import { config } from "@/lib/config";
import { getWindow } from "@/lib/serials";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const [invitees, reserved, window] = await Promise.all([listInvitees(), listReserved(), getWindow()]);
  return NextResponse.json({ maxSerial: config.maxSerial, invitees, reserved, window });
}
