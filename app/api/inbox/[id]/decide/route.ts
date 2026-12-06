// app/api/inbox/[id]/decide/route.ts
// POST { decision: "approved" | "declined", note?: string }
// Closes an approval task and WhatsApps the customer straight away.
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";
import { notifyCustomer } from "@/lib/notify";

async function handlePOST(req: NextRequest, ctx: RouteContext<"/api/inbox/[id]/decide">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const { decision, note } = (await req.json().catch(() => ({}))) as { decision?: string; note?: string };
  if (decision !== "approved" && decision !== "declined")
    return NextResponse.json({ error: "decision must be approved or declined" }, { status: 400 });

  const db = supabase();
  const { data: task } = await db.from("inbox_tasks").select("*, operator:operators(company_name)").eq("id", id).eq("operator_id", current.id).single();
  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  if (task.status !== "open") return NextResponse.json({ error: `Already ${task.status}` }, { status: 409 });

  const operatorName = task.operator?.company_name ?? "The operator";
  const extra = note?.trim() ? `\n${note.trim()}` : "";
  const message =
    decision === "approved"
      ? `Good news! 🎉 ${operatorName} approved your request: ${task.title}.${extra}`
      : `Sorry 🙏 ${operatorName} couldn't approve "${task.title}" this time.${extra}\nYour booking stays exactly as it is. Anything else I can help with?`;

  await db.from("inbox_tasks").update({ status: decision, operator_reply: note?.trim() || null }).eq("id", id);

  const result = task.customer_id ? await notifyCustomer(task.customer_id, message) : { sent: false, error: "No customer" };
  return NextResponse.json({ ok: true, status: decision, message, whatsapp: result });
}

export const POST = withErrors(handlePOST);
