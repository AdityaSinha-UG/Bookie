// app/api/chats/[id]/send/route.ts
// POST { text } -> sends the operator's message to the customer (WhatsApp + phone demo),
// labelled "Message from <company> (operator)". It goes into the chat history, so Bookie knows about it.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { operatorText } from "@/lib/chats";
import { notifyCustomer } from "@/lib/notify";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest, ctx: RouteContext<"/api/chats/[id]/send">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  if (!(await customerScope(current.id)).canSee(id)) return NextResponse.json({ error: "This customer isn't one of yours" }, { status: 404 });
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text?.trim()) return NextResponse.json({ error: "Message is empty" }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: "Message is too long (max 2000 characters)" }, { status: 400 });

  const { data: customer } = await supabase().from("customers").select("id").eq("id", id).maybeSingle();
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

  const whatsapp = await notifyCustomer(id, operatorText(current.company_name, text), "operator");
  return NextResponse.json({ ok: true, whatsapp });
}

export const POST = withErrors(handlePOST);
