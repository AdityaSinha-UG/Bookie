// lib/clearChat.ts
// "/clear" for demos: wipes a customer's chat and everything Bookie remembers about them
// (mood, haggle and timepass counters, perks, memory summary, paused state, inbox items from that chat).
// Bookings are never touched, and notes the operator typed when adding the customer are kept.
import { hasV6Columns } from "./dbUpgrade";
import { supabase } from "./supabase";

const FUN_RESET = {
  vibe: "new",
  vibe_score: 0,
  msg_count: 0,
  haggle_count: 0,
  timepass_count: 0,
  playful_count: 0,
  rude_count: 0,
  respect_count: 0,
  perk_percent: 0,
  perk_note: null,
};

/** keepOwner: an operator who should stay linked to these customers even after their inbox items are removed. */
export async function clearCustomerChat(customerIds: string[], keepOwner?: string): Promise<number> {
  const ids = [...new Set(customerIds)].filter(Boolean);
  if (!ids.length) return 0;
  const db = supabase();
  const v6 = await hasV6Columns();
  const { data: rows, error: readErr } = await db.from("customers").select("id, preferences").in("id", ids);
  if (readErr) throw readErr;

  const steps = await Promise.all([
    db.from("conversations").delete().in("customer_id", ids),
    db.from("chat_state").delete().in("customer_id", ids),
    db.from("inbox_tasks").delete().in("customer_id", ids).in("type", ["approval", "flagged"]),
  ]);
  for (const s of steps) if (s.error) throw s.error;

  for (const row of rows ?? []) {
    const prefs = (row.preferences ?? {}) as { operator_notes?: string; operators?: string[] };
    const patch: Record<string, unknown> = { memory_summary: prefs.operator_notes ?? null, ...(v6 ? FUN_RESET : {}) };
    if (keepOwner) patch.preferences = { ...prefs, operators: [...new Set([...(prefs.operators ?? []), keepOwner])] };
    const { error } = await db.from("customers").update(patch).eq("id", row.id);
    if (error) throw error;
  }
  return rows?.length ?? 0;
}

/** True when a typed message is the /clear command. */
export function isClearCommand(text: string | undefined | null): boolean {
  return /^\s*\/clear\s*$/i.test(text ?? "");
}
