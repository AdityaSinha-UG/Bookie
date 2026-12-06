// app/api/inbox/[id]/resolve/route.ts
// POST -> marks a task resolved. For flagged chats this hands the conversation back to Bookie (mode = bot).
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";
import { notifyCustomer } from "@/lib/notify";

async function handlePOST(_req: NextRequest, ctx: RouteContext<"/api/inbox/[id]/resolve">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const db = supabase();
  const { data: task } = await db.from("inbox_tasks").select("id, type, customer_id, status").eq("id", id).eq("operator_id", current.id).single();
  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  await db.from("inbox_tasks").update({ status: "resolved" }).eq("id", id);

  let whatsapp: { sent: boolean; error?: string } | null = null;
  if (task.type === "flagged" && task.customer_id) {
    await db.from("chat_state").upsert({ customer_id: task.customer_id, mode: "bot", updated_at: new Date().toISOString() });
    whatsapp = await notifyCustomer(task.customer_id, "Thanks for your patience! 🙌 Bookie here again. Anything else I can help you with?");
  }
  return NextResponse.json({ ok: true, whatsapp });
}

export const POST = withErrors(handlePOST);
