// app/api/simulate/missed-call/route.ts
// POST { phone } -> pretend the operator missed a call from this number:
// log it and send Bookie's WhatsApp follow-up.
// (Production: an Exotel/Twilio missed-call webhook + an approved WhatsApp template.)
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { getOrCreateCustomer } from "@/lib/customers";
import { notifyCustomer } from "@/lib/notify";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest) {
  const { phone } = (await req.json().catch(() => ({}))) as { phone?: string };
  if (!phone) return NextResponse.json({ error: "phone is required" }, { status: 400 });

  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const customer = await getOrCreateCustomer(phone);
  const brand = current?.brand === "okghumo" ? "OkGhumo" : "BucketListt";
  const firstName = customer.name?.split(" ")[0];

  const text =
    customer.fun_mode === false
      ? `Hi${firstName ? ` ${firstName}` : ""} 👋 Sorry we missed your call! I'm Bookie, ${brand}'s assistant. Reply here and I'll help with your booking, reschedule, or questions.`
      : `Arre${firstName ? ` ${firstName}` : ""}! Call miss ho gaya 🙈 Team abhi kisi ko river mein bacha rahi thi (literally). I'm Bookie from ${brand}, bolo kya plan hai? Booking, reschedule, ya bas adventure ki baatein? 😎`;

  await supabase().from("missed_calls").insert({ operator_id: current?.id ?? null, customer_id: customer.id, phone: customer.phone });
  // Make sure Bookie (not a human) answers the reply.
  await supabase().from("chat_state").upsert({ customer_id: customer.id, mode: "bot", updated_at: new Date().toISOString() });
  const whatsapp = await notifyCustomer(customer.id, text, "assistant");

  return NextResponse.json({ ok: true, message: text, whatsapp });
}

export const POST = withErrors(handlePOST);
