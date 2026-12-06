// app/api/demo/reset/route.ts
// POST -> wipe + reseed the database (the "Reset demo data" button).
import { withErrors } from "@/lib/apiErrors";
import { NextResponse } from "next/server";
import { resetDemoData } from "@/lib/reset";

async function handlePOST() {
  try {
    await resetDemoData();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Reset failed" }, { status: 500 });
  }
}

export const POST = withErrors(handlePOST);
