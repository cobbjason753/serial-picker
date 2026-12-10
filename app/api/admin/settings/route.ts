import { NextRequest, NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/adminRoute";
import { getWindow, setSetting } from "@/lib/serials";

// Body: { deadline?: ISO string | null, closed?: boolean }
export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));

  if ("deadline" in body) {
    if (body.deadline === null || body.deadline === "") {
      await setSetting("deadline", null);
    } else {
      const d = new Date(String(body.deadline));
      if (Number.isNaN(d.getTime())) return NextResponse.json({ error: "That date isn't valid." }, { status: 400 });
      await setSetting("deadline", d.toISOString());
    }
  }
  if ("closed" in body) await setSetting("closed", body.closed ? "1" : "0");

  return NextResponse.json({ ok: true, window: await getWindow() });
}
