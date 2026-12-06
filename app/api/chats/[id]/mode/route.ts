// app/api/chats/[id]/mode/route.ts
// POST { mode: "human" | "bot" } -> pause Bookie for this customer (you reply yourself) or hand the chat back.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest, ctx: RouteContext<"/api/chats/[id]/mode">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  if (!(await customerScope(current.id)).canSee(id)) return NextResponse.json({ error: "This customer isn't one of yours" }, { status: 404 });
  const { mode } = (await req.json().catch(() => ({}))) as { mode?: string };
  if (mode !== "human" && mode !== "bot") return NextResponse.json({ error: "mode must be human or bot" }, { status: 400 });
  const { error } = await supabase().from("chat_state").upsert({ customer_id: id, mode, updated_at: new Date().toISOString() });
  if (error) throw error;
  return NextResponse.json({ ok: true, mode });
}

export const POST = withErrors(handlePOST);
