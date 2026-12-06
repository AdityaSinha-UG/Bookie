// app/api/chats/[id]/route.ts
// GET -> one customer's whole conversation with Bookie (and the operator), plus whether Bookie is paused.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { getConversation } from "@/lib/chats";
import { getChatMode } from "@/lib/customers";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";
import { supabase } from "@/lib/supabase";

async function handleGET(_req: NextRequest, ctx: RouteContext<"/api/chats/[id]">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  if (!(await customerScope(current.id)).canSee(id)) return NextResponse.json({ error: "This customer isn't one of yours" }, { status: 404 });
  const { data: customer } = await supabase().from("customers").select("id, name, phone").eq("id", id).maybeSingle();
  if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  const [messages, mode] = await Promise.all([getConversation(id), getChatMode(id)]);
  return NextResponse.json({ customer, messages, mode }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withErrors(handleGET);
