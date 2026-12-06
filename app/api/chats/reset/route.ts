// app/api/chats/reset/route.ts
// POST -> "Reset demo": clear every chat (and Bookie's memory) for the logged-in operator's customers.
// Also clears new leads (people with no operator yet). Bookings, activities and customers stay.
// Other operators' customers are not touched.
import { NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { clearCustomerChat } from "@/lib/clearChat";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";

async function handlePOST() {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const scope = await customerScope(current.id);
  // Your customers keep their link to you; new leads (e.g. someone typing in the phone demo) are cleared too.
  const mine = await clearCustomerChat([...scope.mine], current.id);
  const leads = await clearCustomerChat([...scope.leads]);
  return NextResponse.json({ ok: true, cleared: mine + leads });
}

export const POST = withErrors(handlePOST);
