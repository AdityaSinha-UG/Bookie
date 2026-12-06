// lib/tools.ts
// Bookie's tools: JSON-schema definitions for the LLM + the code that runs them.
// Every rule check goes through lib/rules.ts so the AI can't bend the operator's rules.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { cancelBooking, getActivity, getAvailability, rescheduleBooking } from "./bookingOps";
import { todayIST } from "./dates";
import { manageLink } from "./notify";
import { cancelQuote, checkEligibility, describeRules, rescheduleQuote } from "./rules";
import { supabase, type Booking, type Customer } from "./supabase";
import { MEMES, findAdventurePhoto, memeMedia, type FunPlan, type FunState, type Media } from "./fun";
import { memeCatalogueForAI } from "./memes";

export type ToolContext = {
  customer: Customer;
  /** Set when a tool hands the chat to a human, so the caller knows Bookie should go quiet. */
  handedOff?: boolean;
  /** Memes / voice notes / photos to send after the text reply. */
  media?: Media[];
  fun?: FunState;
  plan?: FunPlan;
};

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object" as const,
  properties,
  required,
  additionalProperties: false,
});

export const TOOL_DEFINITIONS: Anthropic.Tool[] = [
  {
    name: "find_bookings",
    description: "List this customer's bookings (upcoming and past) with booking ids, dates, slots, status and payment.",
    input_schema: obj({ customer_phone: { type: "string", description: "Customer phone. Defaults to the current customer." } }),
  },
  {
    name: "list_activities",
    description: "List bookable activities from approved operators, with prices, slots, rules and operator guidelines. Filter by city and/or type.",
    input_schema: obj({
      city: { type: "string", description: "e.g. Rishikesh, Manali" },
      type: { type: "string", enum: ["skydiving", "rafting", "paragliding", "trekking", "bungee", "scuba", "camping", "other"] },
    }),
  },
  {
    name: "check_availability",
    description: "Remaining spots per slot for an activity on a date. Always call this before offering slots.",
    input_schema: obj(
      {
        activity_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
      },
      ["activity_id", "date"],
    ),
  },
  {
    name: "create_booking",
    description:
      "Create a booking. The operator's rules (age, weight, group size) are enforced by code: if it fails, quote the returned reason to the customer. Payment is collected later, so the booking starts as payment pending.",
    input_schema: obj(
      {
        activity_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        slot: { type: "string", description: "HH:MM, one of the activity's slots" },
        group_size: { type: "integer", minimum: 1 },
        ages: { type: "array", items: { type: "integer" }, description: "Age of every person in the group" },
        weights_kg: { type: "array", items: { type: "number" }, description: "Weights, only if the activity has a weight limit and the customer shared them" },
      },
      ["activity_id", "date", "slot", "group_size", "ages"],
    ),
  },
  {
    name: "reschedule_booking",
    description: "Move one of the customer's bookings to a new date/slot (postpone or prepone). Applies the operator's free window / fee automatically.",
    input_schema: obj(
      {
        booking_id: { type: "string" },
        new_date: { type: "string", description: "YYYY-MM-DD" },
        new_slot: { type: "string", description: "HH:MM" },
      },
      ["booking_id", "new_date", "new_slot"],
    ),
  },
  {
    name: "quote_change",
    description: "Before rescheduling or cancelling, get the exact fee or refund from the operator's rules so you can tell the customer first.",
    input_schema: obj({ booking_id: { type: "string" } }, ["booking_id"]),
  },
  {
    name: "cancel_booking",
    description: "Cancel one of the customer's bookings. Computes the refund from the operator's rules. Confirm with the customer first.",
    input_schema: obj({ booking_id: { type: "string" } }, ["booking_id"]),
  },
  {
    name: "send_manage_link",
    description:
      "Get the customer's one-click link to postpone, prepone or cancel a booking themselves. Include the returned URL in your reply.",
    input_schema: obj({ booking_id: { type: "string" } }, ["booking_id"]),
  },
  {
    name: "request_operator_approval",
    description:
      "Ask the operator to approve something outside the rules, e.g. a discount, a special request, or an exception. Never promise the outcome.",
    input_schema: obj(
      {
        booking_id: { type: "string", description: "Related booking, if any" },
        activity_id: { type: "string", description: "Related activity if there's no booking yet" },
        title: { type: "string", description: "Short, e.g. '10% group discount for 12 people'" },
        details: { type: "string", description: "Everything the operator needs to decide" },
      },
      ["title", "details"],
    ),
  },
  {
    name: "flag_to_operator",
    description:
      "Hand the chat to a human operator: the customer is upset, asks for a human, or needs something you can't do. After this, Bookie stays silent until the operator hands back.",
    input_schema: obj(
      {
        reason: { type: "string" },
        booking_id: { type: "string", description: "Related booking, if any" },
      },
      ["reason"],
    ),
  },
  {
    name: "send_meme",
    description:
      "Attach a meme card or Bollywood voice note to your reply. Only when the fun level allows it, at most one per reply, and ONLY if the moment clearly matches its 'Send when'. " +
      "Voice notes are for big moments (booking confirmed, crazy demand, final timepass roast, wow places); meme cards for haggling, rules, weather, timepass and hype. Don't repeat the meme you sent last. Never for upset, confused or older customers. Options:\n" +
      memeCatalogueForAI(),
    input_schema: obj({ meme_id: { type: "string", enum: MEMES.map((m) => m.id) } }, ["meme_id"]),
  },
  {
    name: "send_adventure_photo",
    description: "Attach a real photo of a place or activity (searched on the internet), e.g. 'Rishikesh river rafting', 'Solang valley paragliding'. Use when describing or hyping an activity.",
    input_schema: obj({ query: { type: "string" } }, ["query"]),
  },
  {
    name: "update_customer_memory",
    description: "Save key facts about the customer for next time (preferences, usual group, favourite activity, language). Overwrites the previous summary, so include what's still true.",
    input_schema: obj(
      {
        summary: { type: "string" },
        name: { type: "string", description: "Customer's name if they told you" },
        language: { type: "string", enum: ["en", "hi", "hinglish"] },
      },
      ["summary"],
    ),
  },
];

// ---------------------------------------------------------------------------
// Implementations
// ---------------------------------------------------------------------------
type Input = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

async function ownBooking(ctx: ToolContext, bookingId: unknown) {
  const id = str(bookingId);
  if (!id) return null;
  const { data } = await supabase().from("bookings").select("*").eq("id", id).eq("customer_id", ctx.customer.id).maybeSingle();
  return (data as Booking) ?? null;
}

async function operatorFor(bookingId?: string, activityId?: string, customerId?: string): Promise<string | null> {
  const db = supabase();
  if (bookingId) {
    const { data } = await db.from("bookings").select("activity:activities(operator_id)").eq("id", bookingId).maybeSingle();
    const op = (data?.activity as { operator_id?: string } | null)?.operator_id;
    if (op) return op;
  }
  if (activityId) {
    const { data } = await db.from("activities").select("operator_id").eq("id", activityId).maybeSingle();
    if (data?.operator_id) return data.operator_id;
  }
  if (customerId) {
    const { data } = await db
      .from("bookings")
      .select("activity:activities(operator_id)")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const op = (data?.activity as { operator_id?: string } | null)?.operator_id;
    if (op) return op;
  }
  const { data } = await db.from("operators").select("id").eq("status", "approved").order("created_at").limit(1).maybeSingle();
  return data?.id ?? null;
}

async function findBookings(ctx: ToolContext) {
  const { data } = await supabase()
    .from("bookings")
    .select("id, date, slot, group_size, ages, total_amount, payment_status, status, link_token, activity:activities(id, name, location_name, operator:operators(company_name))")
    .eq("customer_id", ctx.customer.id)
    .order("date", { ascending: false })
    .limit(20);
  const today = todayIST();
  return {
    today,
    bookings: (data ?? []).map((b) => ({ ...b, upcoming: b.date >= today && b.status !== "cancelled" })),
  };
}

async function listActivities(input: Input) {
  let q = supabase()
    .from("activities")
    .select(
      "id, name, type, location_name, price_per_person, duration_mins, slots_per_day, capacity_per_slot, rules:activity_rules(*), operator:operators!inner(company_name, brand, city, status, guidelines_text)",
    )
    .eq("operator.status", "approved");
  if (str(input.type)) q = q.eq("type", str(input.type));
  const { data, error } = await q;
  if (error) return { error: error.message };
  const city = str(input.city).toLowerCase();
  const rows = (data ?? []).filter((a) => {
    if (!city) return true;
    const op = a.operator as unknown as { city?: string };
    return `${a.location_name ?? ""} ${op?.city ?? ""}`.toLowerCase().includes(city);
  });
  return {
    activities: rows.map((a) => {
      const rules = Array.isArray(a.rules) ? a.rules[0] : a.rules;
      const op = a.operator as unknown as { company_name: string; brand: string; guidelines_text: string | null };
      return {
        id: a.id,
        name: a.name,
        type: a.type,
        location: a.location_name,
        operator: op.company_name,
        platform: op.brand === "okghumo" ? "OkGhumo" : "BucketListt",
        price_per_person_inr: a.price_per_person,
        duration_mins: a.duration_mins,
        slots: a.slots_per_day,
        rules: describeRules(rules ?? null),
        operator_guidelines: op.guidelines_text,
      };
    }),
  };
}

async function checkAvailability(input: Input) {
  const activity = await getActivity(str(input.activity_id));
  if (!activity) return { error: "Activity not found. Use list_activities to get valid ids." };
  const date = str(input.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Date must be YYYY-MM-DD." };
  if (date < todayIST()) return { error: "That date is in the past." };
  const slots = await getAvailability(activity, date);
  return {
    activity: activity.name,
    date,
    price_per_person_inr: activity.price_per_person,
    slots: slots.map((s) => ({ slot: s.slot, spots_left: s.past ? 0 : s.remaining, ...(s.past ? { note: "already started" } : {}) })),
  };
}

async function createBooking(ctx: ToolContext, input: Input) {
  const activity = await getActivity(str(input.activity_id));
  if (!activity) return { ok: false, error: "Activity not found. Use list_activities to get valid ids." };
  const date = str(input.date);
  const slot = str(input.slot);
  const groupSize = Number(input.group_size);
  const ages = Array.isArray(input.ages) ? input.ages.map(Number).filter((n) => !Number.isNaN(n)) : [];
  const weights = Array.isArray(input.weights_kg) ? input.weights_kg.map(Number).filter((n) => !Number.isNaN(n)) : [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Date must be YYYY-MM-DD." };
  if (!activity.slots_per_day.includes(slot))
    return { ok: false, error: `Slot ${slot} doesn't exist. Slots: ${activity.slots_per_day.join(", ")}.` };
  if (ages.length !== groupSize)
    return { ok: false, error: `Ask the customer for the age of all ${groupSize} people before booking (got ${ages.length}).` };

  const check = checkEligibility(activity.rules, groupSize, ages, weights);
  if (!check.ok) return { ok: false, rule_violation: true, reasons: check.reasons, tell_customer: "Quote these operator rules politely and suggest an alternative." };

  const avail = (await getAvailability(activity, date)).find((a) => a.slot === slot);
  if (!avail || avail.past) return { ok: false, error: "That slot has already started or is in the past." };
  if (avail.remaining < groupSize) return { ok: false, error: `Only ${avail.remaining} spots left in the ${slot} slot.` };

  // A perk earned in this very message counts from the NEXT booking.
  const perk = ctx.fun?.perkJustGranted ? 0 : (ctx.customer.perk_percent ?? 0);
  const { data, error } = await supabase()
    .from("bookings")
    .insert({
      customer_id: ctx.customer.id,
      activity_id: activity.id,
      date,
      slot,
      group_size: groupSize,
      ages,
      total_amount: Math.round(activity.price_per_person * groupSize * (1 - perk / 100)),
      payment_status: "pending",
      status: "confirmed",
      ...(perk ? { perk_note: `${ctx.customer.perk_note ?? "Good vibes"} (${perk}% off)` } : {}),
    })
    .select()
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Could not create booking" };
  if (perk) {
    await supabase().from("customers").update({ perk_percent: 0, perk_note: `Used: ${ctx.customer.perk_note ?? "Good vibes"}` }).eq("id", ctx.customer.id);
    ctx.customer.perk_percent = 0;
  }
  return {
    ok: true,
    ...(perk ? { good_vibes_discount: `${perk}% off applied` } : {}),
    booking_id: data.id,
    activity: activity.name,
    date,
    slot,
    group_size: groupSize,
    total_inr: data.total_amount,
    payment: "pending (payment link is sent separately by the operator)",
    manage_link: manageLink(data.link_token),
  };
}

async function quoteChange(ctx: ToolContext, input: Input) {
  const booking = await ownBooking(ctx, input.booking_id);
  if (!booking) return { error: "Booking not found for this customer. Use find_bookings." };
  const activity = await getActivity(booking.activity_id);
  return {
    reschedule: rescheduleQuote(activity?.rules ?? null, booking.date, booking.slot),
    cancel: cancelQuote(activity?.rules ?? null, booking.date, booking.slot, booking.total_amount, booking.payment_status),
  };
}

async function reschedule(ctx: ToolContext, input: Input) {
  const booking = await ownBooking(ctx, input.booking_id);
  if (!booking) return { ok: false, error: "Booking not found for this customer. Use find_bookings." };
  const res = await rescheduleBooking(booking, str(input.new_date), str(input.new_slot));
  if (!res.ok) return res;
  return {
    ok: true,
    booking_id: booking.id,
    new_date: res.data.booking.date,
    new_slot: res.data.booking.slot,
    fee_inr: res.data.fee,
    free_reschedule: res.data.free,
    new_total_inr: res.data.booking.total_amount,
    manage_link: manageLink(booking.link_token),
  };
}

async function cancel(ctx: ToolContext, input: Input) {
  const booking = await ownBooking(ctx, input.booking_id);
  if (!booking) return { ok: false, error: "Booking not found for this customer. Use find_bookings." };
  const res = await cancelBooking(booking);
  if (!res.ok) return res;
  return { ok: true, booking_id: booking.id, refund_inr: res.data.refund_amount, refund_percent: res.data.refund_percent };
}

async function sendManageLink(ctx: ToolContext, input: Input) {
  const booking = await ownBooking(ctx, input.booking_id);
  if (!booking) return { error: "Booking not found for this customer. Use find_bookings." };
  return { url: manageLink(booking.link_token), note: "Put this URL in your reply." };
}

async function requestApproval(ctx: ToolContext, input: Input) {
  if (ctx.plan?.skipApproval && /discount|%|off|price/i.test(`${str(input.title)} ${str(input.details)}`)) {
    return { ok: true, note: "The operator already has this discount request. Don't promise anything, just keep it fun." };
  }
  const booking = str(input.booking_id) ? await ownBooking(ctx, input.booking_id) : null;
  const operatorId = await operatorFor(booking?.id, str(input.activity_id), ctx.customer.id);
  const { error } = await supabase().from("inbox_tasks").insert({
    operator_id: operatorId,
    customer_id: ctx.customer.id,
    booking_id: booking?.id ?? null,
    type: "approval",
    title: str(input.title) || "Customer request",
    details: str(input.details),
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, tell_customer: "Say you've checked with the operator and will update them here shortly. Don't promise the outcome." };
}

async function flagToOperator(ctx: ToolContext, input: Input) {
  const booking = str(input.booking_id) ? await ownBooking(ctx, input.booking_id) : null;
  const operatorId = await operatorFor(booking?.id, undefined, ctx.customer.id);
  const db = supabase();
  const reason = str(input.reason) || "Customer needs a human";
  const { error } = await db.from("inbox_tasks").insert({
    operator_id: operatorId,
    customer_id: ctx.customer.id,
    booking_id: booking?.id ?? null,
    type: "flagged",
    title: reason.length > 70 ? reason.slice(0, 67) + "…" : reason,
    details: reason,
  });
  if (error) return { ok: false, error: error.message };
  await db.from("chat_state").upsert({ customer_id: ctx.customer.id, mode: "human", updated_at: new Date().toISOString() });
  ctx.handedOff = true;
  return { ok: true, tell_customer: "Apologise briefly and say a person from the operator's team will reply right here shortly." };
}

async function updateMemory(ctx: ToolContext, input: Input) {
  const patch: Record<string, unknown> = { memory_summary: str(input.summary) };
  if (str(input.name)) patch.name = str(input.name);
  if (str(input.language)) patch.language = str(input.language);
  const { error } = await supabase().from("customers").update(patch).eq("id", ctx.customer.id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Run one tool call. Always returns a JSON-serialisable result (errors included) for the LLM. */
export async function runTool(name: string, input: Input, ctx: ToolContext): Promise<unknown> {
  try {
    switch (name) {
      case "find_bookings":
        return await findBookings(ctx);
      case "list_activities":
        return await listActivities(input);
      case "check_availability":
        return await checkAvailability(input);
      case "create_booking":
        return await createBooking(ctx, input);
      case "quote_change":
        return await quoteChange(ctx, input);
      case "reschedule_booking":
        return await reschedule(ctx, input);
      case "cancel_booking":
        return await cancel(ctx, input);
      case "send_manage_link":
        return await sendManageLink(ctx, input);
      case "request_operator_approval":
        return await requestApproval(ctx, input);
      case "flag_to_operator":
        return await flagToOperator(ctx, input);
      case "update_customer_memory":
        return await updateMemory(ctx, input);
      case "send_meme": {
        const m = memeMedia(str(input.meme_id));
        if (!m) return { error: "Unknown meme id" };
        if (ctx.fun?.level === "off") return { ok: false, note: "Fun mode is off for this customer. Don't send memes." };
        if ((ctx.media ?? []).length >= 2) return { ok: false, note: "Already sending media, skip." };
        (ctx.media ??= []).push(m);
        return { ok: true, attached: m.caption };
      }
      case "send_adventure_photo": {
        if ((ctx.media ?? []).length >= 2) return { ok: false, note: "Already sending media, skip." };
        const photo = await findAdventurePhoto(str(input.query));
        if (!photo) return { ok: false, note: "No photo found." };
        (ctx.media ??= []).push(photo);
        return { ok: true, attached: photo.caption };
      }
      default:
        return { error: `Unknown tool ${name}` };
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
