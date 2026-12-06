// app/api/messages/send/route.ts
// POST { booking_id, text } -> WhatsApps the customer of one of this operator's bookings.
// Bookie keeps answering afterwards; the message is in the chat history so the AI knows about it.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { notifyCustomer } from "@/lib/notify";
import { operatorText } from "@/lib/chats";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest) {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const { booking_id, text } = (await req.json().catch(() => ({}))) as { booking_id?: string; text?: string };
  if (!booking_id || !text?.trim()) return NextResponse.json({ error: "Message is empty" }, { status: 400 });

  const { data: booking } = await supabase()
    .from("bookings")
    .select("customer_id, activity:activities!inner(operator_id)")
    .eq("id", booking_id)
    .eq("activity.operator_id", current.id)
    .maybeSingle();
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  const whatsapp = await notifyCustomer(booking.customer_id, operatorText(current.company_name, text), "operator");
  return NextResponse.json({ ok: true, whatsapp });
}

export const POST = withErrors(handlePOST);
