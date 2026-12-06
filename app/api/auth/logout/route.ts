// app/api/auth/logout/route.ts
import { withErrors } from "@/lib/apiErrors";
import { NextResponse } from "next/server";
import { endSession } from "@/lib/auth";

async function handlePOST() {
  await endSession();
  return NextResponse.json({ ok: true });
}

export const POST = withErrors(handlePOST);
