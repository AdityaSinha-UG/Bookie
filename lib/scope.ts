// lib/scope.ts
// Which customers belong to which operator. Customers are shared WhatsApp people, so a customer
// "belongs" to an operator when they booked with them, have an inbox item or missed call for them,
// or the operator added them by hand (customers.preferences.operators). Brand-new people who
// haven't picked an operator yet are "leads" and every operator can see them.
import "server-only";
import { supabase } from "./supabase";

export type Scope = { mine: Set<string>; leads: Set<string>; canSee: (customerId: string) => boolean };

export async function customerScope(operatorId: string): Promise<Scope> {
  const db = supabase();
  const [bookings, tasks, calls, customers] = await Promise.all([
    db.from("bookings").select("customer_id, activity:activities(operator_id)").limit(5000),
    db.from("inbox_tasks").select("customer_id, operator_id").not("customer_id", "is", null).limit(5000),
    db.from("missed_calls").select("customer_id, operator_id").not("customer_id", "is", null).limit(5000),
    db.from("customers").select("id, preferences").limit(5000),
  ]);

  const owners = new Map<string, Set<string>>();
  const add = (customer: string | null, op: string | null | undefined) => {
    if (!customer || !op) return;
    if (!owners.has(customer)) owners.set(customer, new Set());
    owners.get(customer)!.add(op);
  };
  for (const b of bookings.data ?? []) {
    const a = b.activity as { operator_id?: string } | { operator_id?: string }[] | null;
    add(b.customer_id, Array.isArray(a) ? a[0]?.operator_id : a?.operator_id);
  }
  for (const t of tasks.data ?? []) add(t.customer_id, t.operator_id);
  for (const c of calls.data ?? []) add(c.customer_id, c.operator_id);
  for (const c of customers.data ?? []) {
    const ops = (c.preferences as { operators?: unknown } | null)?.operators;
    if (Array.isArray(ops)) for (const op of ops) if (typeof op === "string") add(c.id, op);
  }

  const mine = new Set<string>();
  const leads = new Set<string>();
  for (const c of customers.data ?? []) {
    const o = owners.get(c.id);
    if (!o) leads.add(c.id);
    else if (o.has(operatorId)) mine.add(c.id);
  }
  return { mine, leads, canSee: (id) => mine.has(id) || leads.has(id) };
}
