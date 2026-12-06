// app/api/chats/route.ts
// GET -> customers with a conversation (plus ones you added that haven't chatted yet), newest first, with their last message and whether Bookie is paused.
import { NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { hasV6Columns } from "@/lib/dbUpgrade";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";
import { supabase } from "@/lib/supabase";

async function handleGET() {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const db = supabase();
  const { data: recent } = await db.from("conversations").select("customer_id, role, content, created_at").order("created_at", { ascending: false }).limit(1000);

  const last = new Map<string, { role: string; content: string; created_at: string }>();
  for (const m of recent ?? []) if (!last.has(m.customer_id)) last.set(m.customer_id, m);
  const scope = await customerScope(current.id);
  // Customers you added by hand (or whose chat you cleared) show up even before the first message.
  const { data: quiet } = await db.from("customers").select("id, created_at").contains("preferences", { operators: [current.id] }).order("created_at", { ascending: false }).limit(80);
  for (const c of quiet ?? []) if (!last.has(c.id)) last.set(c.id, { role: "system", content: "No messages yet. Say hi 👋", created_at: c.created_at });
  const ids = [...last.keys()]
    .filter((id) => scope.canSee(id))
    .sort((a, b) => Date.parse(last.get(b)!.created_at) - Date.parse(last.get(a)!.created_at))
    .slice(0, 80);
  if (!ids.length) return NextResponse.json({ chats: [] });

  const [{ data: customers }, { data: states }, { data: open }] = await Promise.all([
    db.from("customers").select(((await hasV6Columns()) ? "id, name, phone, vibe" : "id, name, phone") as "*").in("id", ids),
    db.from("chat_state").select("customer_id, mode").in("customer_id", ids),
    db.from("inbox_tasks").select("customer_id").eq("operator_id", current.id).eq("status", "open").in("customer_id", ids),
  ]);
  const byId = new Map(((customers ?? []) as { id: string; name: string | null; phone: string; vibe?: string }[]).map((c) => [c.id, c]));
  const paused = new Set((states ?? []).filter((s) => s.mode === "human").map((s) => s.customer_id));
  const needsYou = new Set((open ?? []).map((t) => t.customer_id));

  const chats = ids
    .filter((id) => byId.has(id))
    .map((id) => {
      const c = byId.get(id)!;
      const m = last.get(id)!;
      return {
        id,
        name: c.name,
        phone: c.phone,
        vibe: c.vibe ?? null,
        lead: scope.leads.has(id),
        paused: paused.has(id),
        needsYou: needsYou.has(id),
        last: { role: m.role, text: m.content.replace(/\[\[(image|audio)\|[^\]]*\]\]\s*/g, "").replace(/^👤 \*[^*]+:\*\s*/, "").slice(0, 90), at: m.created_at },
      };
    });
  return NextResponse.json({ chats }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withErrors(handleGET);
