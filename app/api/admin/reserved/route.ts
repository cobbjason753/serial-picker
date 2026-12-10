import { NextRequest, NextResponse } from "next/server";
import { addReserved, removeReserved } from "@/lib/admin";
import { denyUnlessAdmin } from "@/lib/adminRoute";

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const note = String(body.note ?? "").trim() || null;
  return NextResponse.json(await addReserved(String(body.spec ?? ""), note));
}

export async function DELETE(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  await removeReserved(Number(body.serial));
  return NextResponse.json({ ok: true });
}
