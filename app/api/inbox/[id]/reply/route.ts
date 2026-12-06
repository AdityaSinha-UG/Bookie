// app/api/inbox/[id]/reply/route.ts
// POST { message } -> relays the operator's text to the customer as "👤 Message from operator: …"
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";
import { notifyCustomer } from "@/lib/notify";
import { operatorText } from "@/lib/chats";

async function handlePOST(req: NextRequest, ctx: RouteContext<"/api/inbox/[id]/reply">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const { message } = (await req.json().catch(() => ({}))) as { message?: string };
  if (!message?.trim()) return NextResponse.json({ error: "Message is empty" }, { status: 400 });

  const db = supabase();
  const { data: task } = await db.from("inbox_tasks").select("id, customer_id").eq("id", id).eq("operator_id", current.id).single();
  if (!task?.customer_id) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  await db.from("inbox_tasks").update({ operator_reply: message.trim() }).eq("id", id);
  // Make sure Bookie stays quiet while the operator is talking.
  await db.from("chat_state").upsert({ customer_id: task.customer_id, mode: "human", updated_at: new Date().toISOString() });

  const result = await notifyCustomer(task.customer_id, operatorText(current.company_name, message), "operator");
  return NextResponse.json({ ok: true, whatsapp: result });
}

export const POST = withErrors(handlePOST);
