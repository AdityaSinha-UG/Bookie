// lib/customers.ts
import "server-only";
import { supabase, type Customer } from "./supabase";
import { normalizePhone } from "./whatsapp";

/** Look up a customer by WhatsApp number, creating them on first contact. */
export async function getOrCreateCustomer(phone: string, profileName?: string): Promise<Customer> {
  const db = supabase();
  const clean = normalizePhone(phone);
  const { data: existing } = await db.from("customers").select("*").eq("phone", clean).maybeSingle();
  if (existing) {
    if (!existing.name && profileName) {
      await db.from("customers").update({ name: profileName }).eq("id", existing.id);
      existing.name = profileName;
    }
    return existing as Customer;
  }
  const { data, error } = await db
    .from("customers")
    .insert({ phone: clean, name: profileName ?? null })
    .select()
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not create customer");
  return data as Customer;
}

export async function getChatMode(customerId: string): Promise<"bot" | "human"> {
  const { data } = await supabase().from("chat_state").select("mode").eq("customer_id", customerId).maybeSingle();
  return (data?.mode as "bot" | "human") ?? "bot";
}
