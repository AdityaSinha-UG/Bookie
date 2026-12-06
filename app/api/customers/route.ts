// app/api/customers/route.ts
// POST { name, phone, language?, notes? } -> the operator adds a customer by hand (e.g. a walk-in or a phone call).
// The customer is linked to this operator, shows up in Customers and Chats, and the operator can message them.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";

/** Digits only with country code. A plain 10-digit Indian number gets 91 in front. */
function cleanPhone(raw: string): string | null {
  let d = raw.replace(/[^\d]/g, "").replace(/^0+/, "");
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

async function handlePOST(req: NextRequest) {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { name?: string; phone?: string; language?: string; notes?: string };
  const name = body.name?.trim().slice(0, 60) ?? "";
  const phone = cleanPhone(body.phone ?? "");
  const language = ["en", "hi", "hinglish"].includes(body.language ?? "") ? body.language! : "en";
  const notes = body.notes?.trim().slice(0, 500) || null;
  if (!name) return NextResponse.json({ error: "Please enter the customer's name" }, { status: 400 });
  if (!phone) return NextResponse.json({ error: "Please enter a valid phone number, e.g. 98765 43210 or +91 98765 43210" }, { status: 400 });

  const db = supabase();
  const { data: existing } = await db.from("customers").select("id, name, preferences").eq("phone", phone).maybeSingle();
  if (existing) {
    const prefs = (existing.preferences ?? {}) as { operators?: string[] };
    const operators = [...new Set([...(prefs.operators ?? []), current.id])];
    const { error } = await db
      .from("customers")
      .update({ name: existing.name || name, preferences: { ...prefs, operators, ...(notes ? { operator_notes: notes } : {}) } })
      .eq("id", existing.id);
    if (error) throw error;
    return NextResponse.json({ ok: true, id: existing.id, existed: true });
  }

  const { data, error } = await db
    .from("customers")
    .insert({ name, phone, language, preferences: { operators: [current.id], added_by_operator: true, ...(notes ? { operator_notes: notes } : {}) }, memory_summary: notes })
    .select("id")
    .single();
  if (error) throw error;
  return NextResponse.json({ ok: true, id: data.id, existed: false });
}

export const POST = withErrors(handlePOST);
