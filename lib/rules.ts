// lib/rules.ts
// Pure functions that enforce the operator's structured rules.
// The AI never decides these: tools call these functions and quote the result.
import type { ActivityRules } from "./supabase";

export type RuleCheck = { ok: true } | { ok: false; reasons: string[] };

/** Hours from now until a booking slot starts (slots are in IST). Negative if it's in the past. */
export function hoursUntil(date: string, slot: string, now: Date = new Date()): number {
  const start = new Date(`${date}T${slot}:00+05:30`);
  return (start.getTime() - now.getTime()) / 3_600_000;
}

/** Can this group book? Checks group size, every age, and every weight (if given). */
export function checkEligibility(
  rules: ActivityRules | null,
  groupSize: number,
  ages: number[],
  weightsKg: number[] = [],
): RuleCheck {
  if (!rules) return { ok: true };
  const reasons: string[] = [];

  if (!Number.isInteger(groupSize) || groupSize < 1) reasons.push("Group size must be at least 1.");
  if (rules.min_group != null && groupSize < rules.min_group)
    reasons.push(`Minimum group size is ${rules.min_group} people.`);
  if (rules.max_group != null && groupSize > rules.max_group)
    reasons.push(`Maximum group size is ${rules.max_group} people per booking.`);

  if (ages.length && ages.length !== groupSize)
    reasons.push(`Please share the age of all ${groupSize} people (got ${ages.length}).`);

  const tooYoung = ages.filter((a) => rules.min_age != null && a < rules.min_age);
  if (tooYoung.length)
    reasons.push(`Minimum age is ${rules.min_age} years (operator rule). Not allowed: age ${tooYoung.join(", ")}.`);
  const tooOld = ages.filter((a) => rules.max_age != null && a > rules.max_age);
  if (tooOld.length)
    reasons.push(`Maximum age is ${rules.max_age} years (operator rule). Not allowed: age ${tooOld.join(", ")}.`);

  const tooHeavy = weightsKg.filter((w) => rules.max_weight_kg != null && w > rules.max_weight_kg);
  if (tooHeavy.length)
    reasons.push(`Maximum weight is ${rules.max_weight_kg} kg (operator rule). Not allowed: ${tooHeavy.join(", ")} kg.`);

  return reasons.length ? { ok: false, reasons } : { ok: true };
}

/** Fee for moving a booking, based on how close the slot is. */
export function rescheduleQuote(rules: ActivityRules | null, date: string, slot: string, now = new Date()) {
  const hours = hoursUntil(date, slot, now);
  const freeHours = rules?.reschedule_free_hours ?? 24;
  const free = hours >= freeHours;
  return {
    hours_until_slot: Math.round(hours * 10) / 10,
    free,
    fee: free ? 0 : (rules?.reschedule_fee ?? 0),
    policy: `Free reschedule up to ${freeHours}h before the slot, after that ₹${rules?.reschedule_fee ?? 0}.`,
  };
}

/** Refund for cancelling, based on how close the slot is and how much was paid. */
export function cancelQuote(
  rules: ActivityRules | null,
  date: string,
  slot: string,
  totalAmount: number,
  paymentStatus: string,
  now = new Date(),
) {
  const hours = hoursUntil(date, slot, now);
  const freeHours = rules?.cancel_free_hours ?? 24;
  const free = hours >= freeHours;
  const percent = free ? 100 : (rules?.refund_percent_after_window ?? 0);
  // Assume "partial" means 50% was paid; "pending" means nothing was paid.
  const paid = paymentStatus === "paid" ? totalAmount : paymentStatus === "partial" ? Math.round(totalAmount / 2) : 0;
  return {
    hours_until_slot: Math.round(hours * 10) / 10,
    free,
    refund_percent: percent,
    amount_paid: paid,
    refund_amount: Math.round((paid * percent) / 100),
    policy: `Full refund up to ${freeHours}h before the slot, after that ${rules?.refund_percent_after_window ?? 0}% refund.`,
  };
}

/** Does a forecast break the operator's weather limits? */
export function weatherBreach(rules: ActivityRules | null, windKmh: number, rainMm: number) {
  const reasons: string[] = [];
  if (rules?.max_wind_kmh != null && windKmh > rules.max_wind_kmh)
    reasons.push(`wind ${Math.round(windKmh)} km/h (limit ${rules.max_wind_kmh} km/h)`);
  if (rules?.max_rain_mm != null && rainMm > Number(rules.max_rain_mm))
    reasons.push(`rain ${rainMm.toFixed(1)} mm/hr (limit ${rules.max_rain_mm} mm/hr)`);
  return { breach: reasons.length > 0, reasons };
}

/** Human-readable summary of rules, given to the AI as context. */
export function describeRules(r: ActivityRules | null): string {
  if (!r) return "No special rules.";
  const parts: string[] = [];
  if (r.min_age != null || r.max_age != null) parts.push(`age ${r.min_age ?? 0}-${r.max_age ?? "any"}`);
  if (r.max_weight_kg != null) parts.push(`max weight ${r.max_weight_kg} kg`);
  if (r.min_group != null || r.max_group != null) parts.push(`group ${r.min_group ?? 1}-${r.max_group ?? "any"} people`);
  parts.push(`free cancellation until ${r.cancel_free_hours ?? 24}h before, then ${r.refund_percent_after_window ?? 0}% refund`);
  parts.push(`free reschedule until ${r.reschedule_free_hours ?? 24}h before, then ₹${r.reschedule_fee ?? 0} fee`);
  if (r.max_wind_kmh != null) parts.push(`cancelled if wind > ${r.max_wind_kmh} km/h`);
  if (r.max_rain_mm != null) parts.push(`cancelled if rain > ${r.max_rain_mm} mm/hr`);
  if (r.extra_notes) parts.push(`notes: ${r.extra_notes}`);
  return parts.join("; ");
}
