import { NextRequest, NextResponse } from "next/server";
import { exportHistoryCsv, exportMasterCsv } from "@/lib/admin";
import { denyUnlessAdmin } from "@/lib/adminRoute";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const kind = req.nextUrl.searchParams.get("kind") === "history" ? "history" : "master";
  const csv = kind === "history" ? await exportHistoryCsv() : await exportMasterCsv();
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="serial-${kind === "history" ? "change-log" : "master-list"}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
