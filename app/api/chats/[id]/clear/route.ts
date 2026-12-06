// app/api/chats/[id]/clear/route.ts
// POST -> clear this customer's chat and Bookie's memory of them (bookings stay). Same as typing /clear.
import { NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { clearCustomerChat } from "@/lib/clearChat";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";

async function handlePOST(_req: Request, ctx: RouteContext<"/api/chats/[id]/clear">) {
  const { id } = await ctx.params;
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const scope = await customerScope(current.id);
  if (!scope.canSee(id)) return NextResponse.json({ error: "This customer isn't one of yours" }, { status: 404 });
  await clearCustomerChat([id], scope.mine.has(id) ? current.id : undefined);
  return NextResponse.json({ ok: true });
}

export const POST = withErrors(handlePOST);
