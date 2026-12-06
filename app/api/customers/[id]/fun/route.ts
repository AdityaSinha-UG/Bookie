// app/api/customers/[id]/fun/route.ts
// POST { fun_mode: boolean } -> turn Bookie's jokes, roasts and memes on/off for one customer.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { getOperatorContext } from "@/lib/operator";
import { supabase } from "@/lib/supabase";

async function handlePOST(req: NextRequest, ctx: RouteContext<"/api/customers/[id]/fun">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const { fun_mode } = (await req.json().catch(() => ({}))) as { fun_mode?: boolean };
  if (typeof fun_mode !== "boolean") return NextResponse.json({ error: "fun_mode must be true or false" }, { status: 400 });
  const { error } = await supabase().from("customers").update({ fun_mode }).eq("id", id);
  if (error) throw error;
  return NextResponse.json({ ok: true, fun_mode });
}

export const POST = withErrors(handlePOST);
