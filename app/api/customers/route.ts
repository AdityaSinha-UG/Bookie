// app/api/customers/route.ts
// POST { name, phone?, language?, notes? } -> the operator adds a customer by hand (e.g. a walk-in, a phone call, or
// themselves for a demo). Any phone text is fine: if it isn't a real number, a made-up demo number is used.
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

/** For demos: "XXX", "123" or an empty box gets a made-up number that isn't used yet (91 99999 xxxxx). */
async function dummyPhone(): Promise<string> {
  const db = supabase();
  for (let i = 0; i < 20; i++) {
    const p = `9199999${String(Math.floor(Math.random() * 100000)).padStart(5, "0")}`;
    const { data } = await db.from("customers").select("id").eq("phone", p).maybeSingle();
    if (!data) return p;
  }
  return `91${Date.now().toString().slice(-10)}`;
}

async function handlePOST(req: NextRequest) {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { name?: string; phone?: string; language?: string; notes?: string };
  const name = body.name?.trim().slice(0, 60) ?? "";
  const typed = cleanPhone(body.phone ?? "");
  const dummy = !typed;
  const language = ["en", "hi", "hinglish"].includes(body.language ?? "") ? body.language! : "en";
  const notes = body.notes?.trim().slice(0, 500) || null;
  if (!name) return NextResponse.json({ error: "Please enter the customer's name" }, { status: 400 });
  const phone = typed ?? (await dummyPhone());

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
    return NextResponse.json({ ok: true, id: existing.id, phone, existed: true });
  }

  const { data, error } = await db
    .from("customers")
    .insert({ name, phone, language, preferences: { operators: [current.id], added_by_operator: true, ...(dummy ? { demo_number: true } : {}), ...(notes ? { operator_notes: notes } : {}) }, memory_summary: notes })
    .select("id")
    .single();
  if (error) throw error;
  return NextResponse.json({ ok: true, id: data.id, phone, dummy, existed: false });
}

export const POST = withErrors(handlePOST);
