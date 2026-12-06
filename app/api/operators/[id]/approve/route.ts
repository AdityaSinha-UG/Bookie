// app/api/operators/[id]/approve/route.ts
// POST -> approve a pending operator (makes it visible to Bookie and the dashboard).

import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

async function handlePOST(_req: NextRequest, ctx: RouteContext<"/api/operators/[id]/approve">) {
  const { id } = await ctx.params;
  const { data, error } = await supabase()
    .from("operators")
    .update({ status: "approved" })
    .eq("id", id)
    .select("id, company_name, status")
    .single();

  if (error || !data) return NextResponse.json({ error: error?.message ?? "Operator not found" }, { status: 404 });
  return NextResponse.json({ operator: data });
}

export const POST = withErrors(handlePOST);
