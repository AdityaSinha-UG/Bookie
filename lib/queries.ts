// lib/queries.ts
// Read helpers used by the dashboard pages and APIs.
import "server-only";
import { supabase, type Activity, type Booking, type Customer, type InboxTask } from "./supabase";

export type BookingRow = Booking & {
  activity: Pick<Activity, "id" | "name" | "type" | "location_name" | "operator_id" | "price_per_person" | "duration_mins">;
  customer: Pick<Customer, "id" | "name" | "phone">;
};

/** Bookings for one operator, optionally within a date range (inclusive). */
export async function getBookings(operatorId: string, opts: { from?: string; to?: string } = {}): Promise<BookingRow[]> {
  let q = supabase()
    .from("bookings")
    .select(
      "*, activity:activities!inner(id, name, type, location_name, operator_id, price_per_person, duration_mins), customer:customers(id, name, phone)",
    )
    .eq("activity.operator_id", operatorId)
    .order("date", { ascending: true })
    .order("slot", { ascending: true });
  if (opts.from) q = q.gte("date", opts.from);
  if (opts.to) q = q.lte("date", opts.to);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as BookingRow[];
}

export type InboxItem = InboxTask & {
  customer: Pick<Customer, "id" | "name" | "phone"> | null;
  booking: (Pick<Booking, "id" | "date" | "slot" | "group_size" | "total_amount" | "link_token"> & {
    activity: Pick<Activity, "name"> | null;
  }) | null;
  conversation?: { id: string; role: "user" | "assistant" | "operator"; content: string; created_at: string }[];
};

/** Inbox tasks for an operator, newest first. Flagged chats include the conversation history. */
export async function getInbox(operatorId: string): Promise<InboxItem[]> {
  const db = supabase();
  const { data, error } = await db
    .from("inbox_tasks")
    .select(
      "*, customer:customers(id, name, phone), booking:bookings(id, date, slot, group_size, total_amount, link_token, activity:activities(name))",
    )
    .eq("operator_id", operatorId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  const items = (data ?? []) as InboxItem[];

  const flaggedCustomers = [...new Set(items.filter((i) => i.type === "flagged" && i.customer_id).map((i) => i.customer_id!))];
  if (flaggedCustomers.length) {
    const { data: convo } = await db
      .from("conversations")
      .select("id, customer_id, role, content, created_at")
      .in("customer_id", flaggedCustomers)
      .order("created_at", { ascending: true });
    for (const item of items) {
      if (item.type === "flagged") item.conversation = (convo ?? []).filter((c) => c.customer_id === item.customer_id).slice(-30);
    }
  }
  return items;
}

export async function countOpenInbox(operatorId: string): Promise<number> {
  const { count } = await supabase()
    .from("inbox_tasks")
    .select("id", { count: "exact", head: true })
    .eq("operator_id", operatorId)
    .eq("status", "open");
  return count ?? 0;
}
