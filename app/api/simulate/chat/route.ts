// app/api/simulate/chat/route.ts
// POST { phone, message } -> runs the exact same flow as a real WhatsApp message and returns Bookie's reply.
// Powers the "Test chat" page so you can demo Bookie even before WhatsApp is set up.
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { getChatMode, getOrCreateCustomer } from "@/lib/customers";
import { runBookie } from "@/lib/llm";
import { supabase } from "@/lib/supabase";
import { hasV6Columns } from "@/lib/dbUpgrade";
import { clearCustomerChat, isClearCommand } from "@/lib/clearChat";

async function handlePOST(req: NextRequest) {
  const { phone, message } = (await req.json().catch(() => ({}))) as { phone?: string; message?: string };
  if (!phone || !message?.trim()) return NextResponse.json({ error: "phone and message are required" }, { status: 400 });

  // "/clear" from the phone demo: start this customer's chat over (Bookie forgets them too, bookings stay).
  if (isClearCommand(message)) {
    const { data: existing } = await supabase().from("customers").select("id").eq("phone", phone.replace(/[^\d]/g, "")).maybeSingle();
    if (existing) await clearCustomerChat([existing.id]);
    return NextResponse.json({ reply: null, cleared: true });
  }

  const customer = await getOrCreateCustomer(phone);
  if ((await getChatMode(customer.id)) === "human") {
    await supabase().from("conversations").insert({ customer_id: customer.id, role: "user", content: message.trim() });
    return NextResponse.json({ reply: null, humanMode: true });
  }
  const result = await runBookie(phone, message.trim());
  return NextResponse.json({ reply: result.reply, media: result.media, handedOff: result.handedOff, whatsapp: result.whatsapp });
}

// GET ?phone= -> conversation history for the test chat page
async function handleGET(req: NextRequest) {
  const phone = req.nextUrl.searchParams.get("phone")?.replace(/[^\d]/g, "");
  if (!phone) return NextResponse.json({ messages: [] });
  const db = supabase();
  const { data: customer } = await db.from("customers").select("id").eq("phone", phone).maybeSingle();
  if (!customer) return NextResponse.json({ messages: [], mode: "bot" });
  const [{ data: messages }, { data: state }] = await Promise.all([
    db.from("conversations").select(((await hasV6Columns()) ? "id, role, content, created_at, media_url, media_type" : "id, role, content, created_at") as "*").eq("customer_id", customer.id).order("created_at", { ascending: true }).limit(100),
    db.from("chat_state").select("mode").eq("customer_id", customer.id).maybeSingle(),
  ]);
  // Media saved as a text marker (database not upgraded yet): turn it back into media.
  const list = ((messages ?? []) as Record<string, unknown>[]).map((m) => {
    const match = typeof m.content === "string" ? m.content.match(/^\[\[(image|audio)\|([^\]]+)\]\]\s*([\s\S]*)$/) : null;
    return match ? { ...m, media_type: match[1], media_url: match[2], content: match[3] } : m;
  });
  return NextResponse.json({ messages: list, mode: state?.mode ?? "bot" });
}

export const POST = withErrors(handlePOST);
export const GET = withErrors(handleGET);
