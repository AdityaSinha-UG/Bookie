// app/api/whatsapp/route.ts
// WhatsApp Cloud API webhook.
//   GET  -> Meta's one-time verification handshake
//   POST -> incoming messages: reply via Bookie, or stay quiet if an operator has taken over
import { withErrors } from "@/lib/apiErrors";
import { after, NextRequest, NextResponse } from "next/server";
import { getChatMode, getOrCreateCustomer } from "@/lib/customers";
import { runBookie } from "@/lib/llm";
import { supabase } from "@/lib/supabase";
import { markAsRead, parseIncoming, type IncomingMessage } from "@/lib/whatsapp";

// Meta retries a webhook if we're slow, so remember recent message ids and skip duplicates.
const seen = new Set<string>();
function alreadySeen(id: string) {
  if (seen.has(id)) return true;
  seen.add(id);
  if (seen.size > 500) seen.delete(seen.values().next().value as string);
  return false;
}

async function handleGET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log("[webhook] verified by Meta");
    return new NextResponse(challenge ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  console.warn("[webhook] verification failed", { mode, token });
  return new NextResponse("Forbidden", { status: 403 });
}

async function handle(msg: IncomingMessage) {
  try {
    await markAsRead(msg.id);
    const customer = await getOrCreateCustomer(msg.from, msg.name);

    // Operator has taken over: store the message for the inbox, don't auto-reply.
    if ((await getChatMode(customer.id)) === "human") {
      await supabase().from("conversations").insert({ customer_id: customer.id, role: "user", content: msg.text });
      console.log(`[webhook] ${msg.from} is with an operator; message stored for the inbox`);
      return;
    }

    const result = await runBookie(msg.from, msg.text, msg.name);
    console.log(`[bookie] -> ${msg.from}: ${result.reply.replace(/\n/g, " ⏎ ")}`);
    if (!result.whatsapp.sent) console.warn("[bookie] WhatsApp send failed:", result.whatsapp.error);
  } catch (err) {
    console.error("[webhook] failed to handle message", err);
  }
}

async function handlePOST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  for (const msg of parseIncoming(body)) {
    if (alreadySeen(msg.id)) continue;
    console.log(`[webhook] ${msg.from} (${msg.name ?? "unknown"}): ${msg.text}`);
    // Answer Meta immediately (it retries after a few seconds), then think in the background.
    after(() => handle(msg));
  }
  return NextResponse.json({ ok: true });
}

export const GET = withErrors(handleGET);
export const POST = withErrors(handlePOST);
