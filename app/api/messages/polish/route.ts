// app/api/messages/polish/route.ts
// POST { text, task_id? | booking_id?, purpose? } -> { text, polished, reason? }
// Rewrites the operator's rough note into a WhatsApp-ready message (nothing is sent here).
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { getOperatorContext } from "@/lib/operator";
import { polishMessage, type PolishPurpose } from "@/lib/polish";
import { customerScope } from "@/lib/scope";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest) {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { text?: string; task_id?: string; booking_id?: string; customer_id?: string; purpose?: PolishPurpose };
  if (!body.text?.trim()) return NextResponse.json({ error: "Type a note first" }, { status: 400 });

  const db = supabase();
  let customerId: string | null = null;
  let title: string | undefined;
  if (body.task_id) {
    const { data } = await db.from("inbox_tasks").select("customer_id, title").eq("id", body.task_id).eq("operator_id", current.id).maybeSingle();
    customerId = data?.customer_id ?? null;
    title = data?.title;
  } else if (body.booking_id) {
    const { data } = await db
      .from("bookings")
      .select("customer_id, activity:activities!inner(operator_id)")
      .eq("id", body.booking_id)
      .eq("activity.operator_id", current.id)
      .maybeSingle();
    customerId = data?.customer_id ?? null;
  } else if (body.customer_id) {
    const { data } = await db.from("customers").select("id").eq("id", body.customer_id).maybeSingle();
    customerId = data?.id && (await customerScope(current.id)).canSee(data.id) ? data.id : null;
  }
  if (!customerId) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

  const purpose: PolishPurpose = ["note", "approved", "declined"].includes(body.purpose ?? "") ? body.purpose! : "message";
  const result = await polishMessage({ operatorName: current.company_name, customerId, text: body.text, purpose, title });
  return NextResponse.json(result);
}

export const POST = withErrors(handlePOST);
