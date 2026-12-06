// app/api/settings/theme/route.ts
// POST { accent, sidebar, name?, logo? } -> saves the logged-in operator's dashboard look.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { getOperatorContext } from "@/lib/operator";
import { saveTheme } from "@/lib/themeStore";

async function handlePOST(req: NextRequest) {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const result = await saveTheme(current.id, body);
  return NextResponse.json({ ok: true, ...result });
}

export const POST = withErrors(handlePOST);
