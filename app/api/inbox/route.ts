// app/api/inbox/route.ts
// GET -> inbox items for the current operator (polled every 3s by /dashboard/inbox).
import { withErrors } from "@/lib/apiErrors";
import { NextResponse } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { getInbox } from "@/lib/queries";

async function handleGET() {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ items: [] });
  try {
    const items = await getInbox(current.id);
    return NextResponse.json({ operator: { id: current.id, company_name: current.company_name }, items });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}

export const GET = withErrors(handleGET);
