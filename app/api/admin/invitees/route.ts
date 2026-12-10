import { NextRequest, NextResponse } from "next/server";
import { addInvitees, removeInvitee } from "@/lib/admin";
import { denyUnlessAdmin } from "@/lib/adminRoute";
import { normalizeEmail } from "@/lib/serials";

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? "");
  if (text.length > 2_000_000) return NextResponse.json({ error: "That file is too large." }, { status: 400 });
  return NextResponse.json(await addInvitees(text));
}

export async function DELETE(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  await removeInvitee(normalizeEmail(String(body.email ?? "")));
  return NextResponse.json({ ok: true });
}
