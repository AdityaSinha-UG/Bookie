// lib/bookingOps.ts
// Booking operations shared by Bookie's tools and the one-click manage page.
import "server-only";
import { addDays, todayIST } from "./dates";
import { cancelQuote, hoursUntil, rescheduleQuote } from "./rules";
import { supabase, type Activity, type ActivityRules, type Booking } from "./supabase";

export type ActivityWithRules = Activity & { rules: ActivityRules | null };

export async function getActivity(activityId: string): Promise<ActivityWithRules | null> {
  const { data } = await supabase().from("activities").select("*, rules:activity_rules(*)").eq("id", activityId).single();
  if (!data) return null;
  // activity_rules is one-to-one; Supabase may return it as an object or a 1-item array
  const rules = Array.isArray(data.rules) ? (data.rules[0] ?? null) : (data.rules ?? null);
  return { ...data, rules } as ActivityWithRules;
}

export type SlotAvailability = { slot: string; booked: number; remaining: number; past: boolean };

/** Remaining capacity per slot for an activity on a date. */
export async function getAvailability(activity: Activity, date: string, excludeBookingId?: string): Promise<SlotAvailability[]> {
  const { data } = await supabase()
    .from("bookings")
    .select("id, slot, group_size")
    .eq("activity_id", activity.id)
    .eq("date", date)
    .neq("status", "cancelled");
  return activity.slots_per_day.map((slot) => {
    const booked = (data ?? []).filter((b) => b.slot === slot && b.id !== excludeBookingId).reduce((s, b) => s + b.group_size, 0);
    return { slot, booked, remaining: Math.max(0, activity.capacity_per_slot - booked), past: hoursUntil(date, slot) < 1 };
  });
}

/** Valid alternative date/slots for a booking over the next `days` days (for the manage page). */
export async function getRescheduleOptions(booking: Booking, activity: Activity, days = 14) {
  const today = todayIST();
  const out: { date: string; slots: string[] }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const avail = await getAvailability(activity, date, booking.id);
    const slots = avail
      .filter((a) => !a.past && a.remaining >= booking.group_size && !(date === booking.date && a.slot === booking.slot))
      .map((a) => a.slot);
    if (slots.length) out.push({ date, slots });
  }
  return out;
}

export type OpResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function rescheduleBooking(
  booking: Booking,
  newDate: string,
  newSlot: string,
  opts: { waiveFee?: boolean } = {},
): Promise<OpResult<{ booking: Booking; fee: number; free: boolean }>> {
  if (booking.status === "cancelled") return { ok: false, error: "This booking is cancelled and can't be moved." };
  const activity = await getActivity(booking.activity_id);
  if (!activity) return { ok: false, error: "Activity not found." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return { ok: false, error: "Date must be YYYY-MM-DD." };
  if (!activity.slots_per_day.includes(newSlot))
    return { ok: false, error: `Slot ${newSlot} doesn't exist. Available slots: ${activity.slots_per_day.join(", ")}.` };
  if (hoursUntil(newDate, newSlot) < 1) return { ok: false, error: "That slot is in the past or starts within the hour." };
  if (hoursUntil(booking.date, booking.slot) < 0) return { ok: false, error: "This booking's slot has already passed." };

  const avail = (await getAvailability(activity, newDate, booking.id)).find((a) => a.slot === newSlot);
  if (!avail || avail.remaining < booking.group_size)
    return { ok: false, error: `Only ${avail?.remaining ?? 0} spots left at ${newSlot} on ${newDate}; the group needs ${booking.group_size}.` };

  const quote = rescheduleQuote(activity.rules, booking.date, booking.slot);
  if (opts.waiveFee) {
    quote.fee = 0;
    quote.free = true;
  }
  const { data, error } = await supabase()
    .from("bookings")
    .update({ date: newDate, slot: newSlot, status: "rescheduled", total_amount: booking.total_amount + quote.fee })
    .eq("id", booking.id)
    .select()
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Update failed" };
  return { ok: true, data: { booking: data as Booking, fee: quote.fee, free: quote.free } };
}

export async function cancelBooking(booking: Booking): Promise<OpResult<{ booking: Booking; refund_amount: number; refund_percent: number }>> {
  if (booking.status === "cancelled") return { ok: false, error: "This booking is already cancelled." };
  if (hoursUntil(booking.date, booking.slot) < 0) return { ok: false, error: "This booking's slot has already passed." };
  const activity = await getActivity(booking.activity_id);
  const quote = cancelQuote(activity?.rules ?? null, booking.date, booking.slot, booking.total_amount, booking.payment_status);
  const { data, error } = await supabase()
    .from("bookings")
    .update({ status: "cancelled", payment_status: quote.amount_paid > 0 ? "refunded" : booking.payment_status })
    .eq("id", booking.id)
    .select()
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Update failed" };
  return { ok: true, data: { booking: data as Booking, refund_amount: quote.refund_amount, refund_percent: quote.refund_percent } };
}

/** True when the operator owes the customer a free change (open weather alert on this booking). */
export async function hasOpenWeatherAlert(bookingId: string): Promise<boolean> {
  const { count } = await supabase()
    .from("inbox_tasks")
    .select("id", { count: "exact", head: true })
    .eq("booking_id", bookingId)
    .eq("type", "weather")
    .eq("status", "open");
  return (count ?? 0) > 0;
}

/** Close any open weather alert for a booking (customer has acted on it). */
export async function closeWeatherAlerts(bookingId: string) {
  await supabase().from("inbox_tasks").update({ status: "resolved" }).eq("booking_id", bookingId).eq("type", "weather").eq("status", "open");
}
