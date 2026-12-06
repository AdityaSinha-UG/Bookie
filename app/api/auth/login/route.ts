// app/api/auth/login/route.ts
// POST { email, password } -> sets the session cookie.
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { startSession, verifyPassword } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest) {
  const { email, password } = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!email?.trim() || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });

  const { data, error } = await supabase()
    .from("operators")
    .select("id, status, password_hash")
    .ilike("email", email.trim())
    .maybeSingle();
  if (error) throw error;

  if (!data || !verifyPassword(password, data.password_hash)) {
    return NextResponse.json({ error: "That email and password don't match." }, { status: 401 });
  }
  await startSession(data.id);
  return NextResponse.json({ ok: true, status: data.status });
}

export const POST = withErrors(handlePOST);
