// lib/ruleBot.ts
// Bookie without any AI key: answers from the database with simple keyword rules.
// Used when no GEMINI_API_KEY / ANTHROPIC_API_KEY is set, or when the AI is down / rate-limited.
// It uses the SAME tools as the AI (lib/tools.ts), so prices, slots and operator rules are identical.
import "server-only";
import { getActivity } from "./bookingOps";
import { addDays, inr, prettyDate, prettySlot, todayIST } from "./dates";
import { checkEligibility } from "./rules";
import { supabase, type Customer } from "./supabase";
import { runTool, type ToolContext } from "./tools";
import { LINES, findAdventurePhoto, momentMedia, pick, type Media } from "./fun";

type Act = {
  id: string;
  name: string;
  type: string;
  location: string | null;
  operator: string;
  price_per_person_inr: number;
  slots: string[];
  rules: string;
};
type Bk = {
  id: string;
  date: string;
  slot: string;
  group_size: number;
  total_amount: number;
  payment_status: string;
  status: string;
  link_token: string;
  upcoming: boolean;
  activity: { id: string; name: string } | null;
};

const TYPE_WORDS: [RegExp, string][] = [
  [/sky ?div|skydiv|parachute/, "skydiving"],
  [/raft/, "rafting"],
  [/paraglid|para ?gliding|glid/, "paragliding"],
  [/trek|hike|hiking/, "trekking"],
  [/bunge|bungy/, "bungee"],
  [/scuba|diving|\bdive\b/, "scuba"],
  [/camp/, "camping"],
];

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// ---------- parsing helpers ----------

function findActivity(text: string, acts: Act[]): Act | null {
  const t = text.toLowerCase();
  // 1) a distinctive word from the activity name ("Shivpuri", "Bungee", "Tandem")
  let best: { a: Act; score: number } | null = null;
  for (const a of acts) {
    const words = a.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
    let score = words.filter((w) => t.includes(w)).length;
    const type = TYPE_WORDS.find(([re]) => re.test(t))?.[1];
    if (type && a.type === type) score += 2;
    if (a.location && t.includes(a.location.toLowerCase().split(/[ ,]/)[0])) score += 1;
    if (score > 0 && (!best || score > best.score)) best = { a, score };
  }
  return best?.a ?? null;
}

function parseDate(text: string): string | null {
  const t = text.toLowerCase();
  const today = todayIST();
  const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  if (/day after tomorrow|parso/.test(t)) return addDays(today, 2);
  if (/\btomorrow\b|\btmrw\b|\bkal\b/.test(t)) return addDays(today, 1);
  if (/\btoday\b|\baaj\b|\btonight\b/.test(t)) return today;
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  if (/\bweekend\b/.test(t)) return addDays(today, dow === 6 || dow === 0 ? 0 : 6 - dow);
  for (let i = 0; i < 7; i++) {
    if (new RegExp(`\\b${WEEKDAYS[i]}\\b|\\b${WEEKDAYS[i].slice(0, 3)}\\b`).test(t)) {
      let diff = (i - dow + 7) % 7;
      if (/\bnext\b/.test(t) && diff === 0) diff = 7;
      return addDays(today, diff);
    }
  }
  // "12 dec", "dec 12", "12/12"
  const dm = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/) ??
    t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*(\d{1,2})\b/);
  if (dm) {
    const day = Number(/\d/.test(dm[1]) ? dm[1] : dm[2]);
    const mon = MONTHS.indexOf(/\d/.test(dm[1]) ? dm[2] : dm[1]);
    return futureDate(day, mon);
  }
  const slash = t.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (slash) return futureDate(Number(slash[1]), Number(slash[2]) - 1);
  return null;
}

function futureDate(day: number, monthIdx: number): string | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  const today = todayIST();
  let year = Number(today.slice(0, 4));
  let d = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (d < today) {
    year += 1;
    d = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return d;
}

function parseSlot(text: string): string | null {
  const t = text.toLowerCase();
  const ampm = t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[3] === "pm") h += 12;
    return `${String(h).padStart(2, "0")}:${ampm[2] ?? "00"}`;
  }
  const hm = t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (hm) return `${hm[1].padStart(2, "0")}:${hm[2]}`;
  if (/\bmorning\b|\bsubah\b/.test(t)) return "morning";
  if (/\bafternoon\b|\bdopahar\b/.test(t)) return "afternoon";
  return null;
}

function pickSlot(wanted: string | null, slots: string[]): string | null {
  if (!wanted) return null;
  if (wanted === "morning") return slots.find((s) => s < "12:00") ?? null;
  if (wanted === "afternoon") return slots.find((s) => s >= "12:00") ?? null;
  return slots.includes(wanted) ? wanted : null;
}

function parseGroup(text: string): number | null {
  const t = text.toLowerCase();
  const m =
    t.match(/\b(\d{1,3})\s*(?:people|persons?|pax|adults?|friends|members|guests|log|of us|ppl|tickets?|seats?)\b/) ??
    t.match(/\bwe(?:'re| are)\s*(\d{1,3})\b/) ??
    t.match(/\bgroup of\s*(\d{1,3})\b/) ??
    t.match(/\bfor\s*(\d{1,2})\b(?!\s*(?:am|pm|:|years?|yrs?))/);
  if (m) return Number(m[1]);
  if (/\b(just me|only me|myself|solo|alone|one person)\b/.test(t)) return 1;
  if (/\b(couple|two of us|me and my (wife|husband|friend|partner))\b/.test(t)) return 2;
  return null;
}

function parseAges(text: string): number[] {
  const t = text.toLowerCase();
  const list = t.match(/\b(?:ages?|aged|age is|ages are)\s*(?:is|are|:)?\s*((?:\d{1,2}\s*(?:,|and|&|\s)\s*)*\d{1,2})\b/);
  if (list) return list[1].split(/[^\d]+/).filter(Boolean).map(Number);
  const out: number[] = [];
  for (const m of t.matchAll(/\b(?:i'?m|i am|he'?s|she'?s|is)\s*(\d{1,2})\b(?!\s*(?:am|pm|:|people|kg))/g)) out.push(Number(m[1]));
  for (const m of t.matchAll(/\b(\d{1,2})\s*(?:years?|yrs?|yo|saal)\b/g)) out.push(Number(m[1]));
  return [...new Set(out)];
}

const has = (t: string, re: RegExp) => re.test(t.toLowerCase());

function firstName(c: Customer) {
  return c.name?.split(" ")[0] ?? "";
}

// ---------- the bot ----------

export async function ruleBasedReply(customer: Customer, text: string, ctx: ToolContext): Promise<string> {
  const t = text.toLowerCase();
  const [actsRes, bookingsRes, recent] = await Promise.all([
    runTool("list_activities", {}, ctx) as Promise<{ activities?: Act[] }>,
    runTool("find_bookings", {}, ctx) as Promise<{ bookings?: Bk[] }>,
    recentUserMessages(customer.id),
  ]);
  const acts = actsRes.activities ?? [];
  const bookings = bookingsRes.bookings ?? [];
  const upcoming = bookings.filter((b) => b.upcoming).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
  const name = firstName(customer);
  const fun = ctx.fun;
  const plan = ctx.plan;
  const funOn = !!fun && fun.level !== "off";
  const roast = fun?.level === "roast";
  const attach = (m: Media | null) => {
    if (m && funOn) (ctx.media ??= []).push(m);
  };

  // Picking a freebie from the haggle ladder ("reply 1, 2 or 3").
  if (/^\s*[123]\s*$/.test(t)) {
    const { data: lastBot } = await supabase()
      .from("conversations")
      .select("content")
      .eq("customer_id", customer.id)
      .eq("role", "assistant")
      .is("media_url", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastBot?.content?.toLowerCase().includes("freebie")) {
      const choice = ["Free GoPro video of the ride", "Free mini photo shoot", "₹200 off one add-on ride"][Number(t.trim()) - 1];
      await runTool(
        "request_operator_approval",
        { title: `Freebie instead of discount: ${choice}`, details: `Customer kept asking for a discount and picked: ${choice}.`, booking_id: upcoming[0]?.id, activity_id: upcoming[0]?.activity?.id },
        { ...ctx, plan: undefined },
      );
      return `${choice}? Solid choice 😎 Operator ko bol diya hai lock karne ko, confirm hote hi yahin bataunga!`;
    }
  }

  // Remember a name if they tell us.
  const nameMatch = text.match(/\bmy name is\s+([A-Za-z]+)/i);
  if (nameMatch) {
    await runTool("update_customer_memory", { name: nameMatch[1], summary: customer.memory_summary ?? `Name ${nameMatch[1]}.` }, ctx);
  }

  // 1. Real complaint, or asks for a person -> hand to the operator.
  //    Playful rudeness from someone who's clearly messing around gets roasted instead.
  const realComplaint = has(t, /nobody (answers|picks)|no one (answers|picks)|not (answering|picking)|complain|fraud|cheat|scam|real person|human|manager|talk to (someone|a person|the owner)|call me back|refund/);
  if (!realComplaint && fun?.isRude && roast && plan?.line) return plan.line;
  if (realComplaint || has(t, /ridiculous|worst|angry|frustrat|useless|pathetic|bakwas|ghatiya/) || /!!/.test(text)) {
    await runTool("flag_to_operator", { reason: `Customer message: "${text.slice(0, 300)}"`, booking_id: upcoming[0]?.id }, ctx);
    return `Really sorry about this${name ? `, ${name}` : ""} 🙏 I've passed your chat to the team. A person will reply right here shortly.`;
  }

  // 2. Off-topic.
  const mentionsBusiness =
    TYPE_WORDS.some(([re]) => re.test(t)) || has(t, /book|slot|price|cost|cancel|postpone|reschedul|refund|activity|trip|tour|payment|available/);
  if (!mentionsBusiness && has(t, /poem|joke|story|essay|homework|code|program|recipe|song|lyrics|movie|cricket|politic|translate|news|stock|crypto|chatgpt|who are you made by/)) {
    return funOn ? pick(LINES.offTopic) : "Sorry, I can only help with bookings, rescheduling, cancellations and questions about our activities 🙏";
  }

  // Earlier messages count too ("rafting tomorrow" then "2 people, ages 25 and 27"),
  // but only back to the last message about a different activity.
  let act = findActivity(t, acts);
  // Only borrow the activity from earlier messages if this message adds booking details ("2 log, 10am").
  const addsDetails = !!(parseDate(t) || parseSlot(t) || parseGroup(t) || parseAges(t).length || /\b(yes|haan|ha|ok|okay|book|confirm|done)\b/.test(t));
  if (!act && addsDetails) for (const m of recent) if ((act = findActivity(m, acts))) break;
  const sameTopic: string[] = [];
  for (const m of recent) {
    const other = findActivity(m, acts);
    if (other && act && other.id !== act.id) break;
    sameTopic.push(m);
  }
  const recentText = sameTopic.reverse().join(" \n ");

  // 3. Discount / special price -> operator approval.
  if (fun?.isDiscountAsk && plan?.line && plan.skipApproval) return plan.line; // haggle ladder, operator already asked
  if (has(t, /discount|offer|cheaper|deal|negotiat|less price|kam (karo|kar do)|best price|coupon/)) {
    const group = parseGroup(t) ?? parseGroup(recentText);
    const date = parseDate(t) ?? parseDate(recentText);
    const pct = t.match(/(\d{1,2})\s*%/)?.[1];
    const title = `${pct ? `${pct}% ` : ""}discount request${group ? ` for ${group} people` : ""}${act ? `, ${act.name}` : ""}`;
    const details = [
      `Customer asked: "${text.slice(0, 300)}"`,
      act ? `Activity: ${act.name}, ${inr(act.price_per_person_inr)}/person${group ? `, normal total ${inr(act.price_per_person_inr * group)}` : ""}` : "",
      date ? `Date: ${prettyDate(date)}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    // Only attach a booking for the same activity, so the request reaches the right operator.
    const actId = (b: (typeof upcoming)[number]) => {
      const a = b.activity as { id?: string } | { id?: string }[] | null;
      return Array.isArray(a) ? a[0]?.id : a?.id;
    };
    const related = act ? upcoming.find((b) => actId(b) === act.id) : upcoming[0];
    await runTool("request_operator_approval", { title, details, activity_id: act?.id, booking_id: related?.id }, ctx);
    if (funOn && plan?.line) return plan.line;
    return `Good question! I can't promise a discount myself, so I've checked with the operator${act ? ` for ${act.name}` : ""}. I'll update you right here as soon as they reply 🙂`;
  }

  // 4. Postpone / prepone / cancel.
  const wantsCancel = has(t, /cancel/);
  if (wantsCancel || has(t, /postpone|reschedul|prepone|change (the |my )?(date|time|slot)|shift|move my|another date|different date/)) {
    if (!upcoming.length) return "I couldn't find an upcoming booking on this number. Could you check the phone number you booked with? 🙏";
    const named = findActivity(t, acts);
    const match = named ? upcoming.find((u) => u.activity?.id === named.id) : undefined;
    const b = match || upcoming[0];
    const note = named && !match ? `I couldn't find a ${named.type} booking on this number, but here's your next one.\n` : "";
    const quote = (await runTool("quote_change", { booking_id: b.id }, ctx)) as {
      reschedule?: { free: boolean; fee: number };
      cancel?: { free: boolean; refund_amount: number; refund_percent: number; amount_paid: number };
    };
    const link = ((await runTool("send_manage_link", { booking_id: b.id }, ctx)) as { url?: string }).url;
    const what = `*${b.activity?.name}* on ${prettyDate(b.date)} at ${prettySlot(b.slot)}`;
    const policy = wantsCancel
      ? !quote.cancel?.amount_paid
        ? "Nothing has been paid yet, so cancelling costs you nothing."
        : quote.cancel?.free
        ? "Cancelling now is free, you get a full refund of what you paid."
        : `Cancelling now gives a ${quote.cancel?.refund_percent ?? 0}% refund (${inr(quote.cancel?.refund_amount ?? 0)}).`
      : quote.reschedule?.free
        ? "Changing the date is free right now."
        : `Changing now has a ${inr(quote.reschedule?.fee ?? 0)} fee (operator rule).`;
    return `${note}Sure! Your booking: ${what}.\n${policy}\nDo it in one tap here 👇\n${link}`;
  }

  // 5. Their bookings.
  if (has(t, /my booking|booking status|my bookings|when is my|my slot|my trip|payment status|booking details/)) {
    if (!upcoming.length) return "You don't have any upcoming bookings with us right now. Want to book something? 🙂";
    const lines = upcoming.slice(0, 5).map((b) => `• *${b.activity?.name}*, ${prettyDate(b.date)} at ${prettySlot(b.slot)}, ${b.group_size} people, payment ${b.payment_status}`);
    return `Here are your upcoming bookings:\n${lines.join("\n")}\nNeed to change one? Just say "postpone" or "cancel".`;
  }

  // 6. A specific activity: rules, availability, booking.
  if (act) {
    const full = await getActivity(act.id);
    const date = parseDate(t) ?? parseDate(recentText);
    const slot = pickSlot(parseSlot(t) ?? parseSlot(recentText), act.slots);
    const ages = parseAges(t).length ? parseAges(t) : parseAges(recentText);
    const group = parseGroup(t) ?? parseGroup(recentText) ?? (ages.length ? ages.length : null);

    // Rule check as soon as we know ages or group size (e.g. "I'm 16").
    if (full && (ages.length || group)) {
      const check = checkEligibility(full.rules, group ?? ages.length, ages, []);
      const hard = check.ok ? [] : check.reasons.filter((r) => !r.startsWith("Please share"));
      if (hard.length) {
        const alts = acts
          .filter((a) => a.id !== act.id)
          .filter((a) => !ages.length || !/age (\d+)/.test(a.rules) || ages.every((x) => x >= Number(a.rules.match(/age (\d+)/)![1])))
          .slice(0, 2)
          .map((a) => `${a.name} (${inr(a.price_per_person_inr)})`);
        if (hard.some((r) => r.includes("age"))) attach(momentMedia("under-age", "image"));
        return `${funOn ? `${pick(LINES.underAge)}\n` : ""}Sorry, I can't book *${act.name}* for this group 🙏\n${hard.join("\n")}\n${alts.length ? `You could try: ${alts.join(" or ")}.` : ""}`.trim();
      }
    }

    const wantsBook = has(t, /book|reserve|confirm|want|we are|we're|i'm|i am|for \d|people|pax|haan|yes|ok/);
    if ((wantsBook || addsDetails) && date && slot && group && ages.length === group) {
      const res = (await runTool("create_booking", { activity_id: act.id, date, slot, group_size: group, ages }, ctx)) as {
        ok: boolean;
        total_inr?: number;
        manage_link?: string;
        reasons?: string[];
        error?: string;
      };
      if (res.ok) {
        await runTool(
          "update_customer_memory",
          { summary: `Booked ${act.name} for ${group} at ${prettySlot(slot)}.${customer.memory_summary ? ` ${customer.memory_summary}` : ""}`.slice(0, 400) },
          ctx,
        );
        attach(momentMedia("booked"));
        return `${funOn ? `${pick(LINES.booked)}\n` : ""}Booked! 🎉 *${act.name}*\n${prettyDate(date)} at ${prettySlot(slot)}, ${group} ${group === 1 ? "person" : "people"}\nTotal ${inr(res.total_inr ?? 0)}. The operator will send the payment link.\nManage your booking: ${res.manage_link}`;
      }
      return `I couldn't book that: ${res.reasons?.join(" ") ?? res.error}`;
    }

    if (date) {
      const avail = (await runTool("check_availability", { activity_id: act.id, date }, ctx)) as {
        slots?: { slot: string; spots_left: number }[];
        error?: string;
      };
      if (avail.error) return `${avail.error} Which date would you like for ${act.name}?`;
      const open = (avail.slots ?? []).filter((s) => s.spots_left > 0);
      if (!open.length) {
        if (roast) attach(momentMedia("slot-full", "audio"));
        return `${funOn ? `${pick(LINES.full)} ` : ""}Sorry, *${act.name}* is full on ${prettyDate(date)} 😕 Want me to check another day?`;
      }
      const lines = open.map((s) => `• ${prettySlot(s.slot)}: ${s.spots_left} spots left`).join("\n");
      const missing = [
        !slot && "which time",
        !group && "how many people",
        group && ages.length !== group ? `the age of ${group === 1 ? "the person" : `all ${group} people`}` : !group && "everyone's age",
      ].filter(Boolean);
      return `*${act.name}* on ${prettyDate(date)} (${inr(act.price_per_person_inr)}/person):\n${lines}\nTo book, tell me ${missing.join(", ")} 🙂`;
    }

    if (funOn) {
      const photo = await findAdventurePhoto(`${act.type} ${act.location?.split(",").pop()?.trim() ?? ""}`);
      if (photo) (ctx.media ??= []).push(photo);
    }
    return `*${act.name}* by ${act.operator}${act.location ? `, ${act.location}` : ""}\n${inr(act.price_per_person_inr)} per person. Slots: ${act.slots.map(prettySlot).join(", ")}\nRules: ${act.rules}\nWhich date would you like?`;
  }

  // 7. What do you have / prices.
  if (has(t, /activit|what do you|what all|options|price|cost|rate|kitna|list|menu|available|offer/)) {
    const lines = acts.slice(0, 8).map((a) => `• *${a.name}*${a.location ? `, ${a.location}` : ""}: ${inr(a.price_per_person_inr)}/person`);
    return `Here's what you can book:\n${lines.join("\n")}\nTell me the activity and date and I'll check slots 🙂`;
  }

  // 7b. Fun moments decided by the mood memory (confused helper, timepass roast).
  if (plan?.line && (fun?.isConfused || roast)) return plan.line;

  // 8. Greeting, or anything else: welcome + help.
  const last = bookings.find((b) => !b.upcoming && b.status !== "cancelled");
  if (has(t, /^(hi|hello|hey|hii+|namaste|hola|yo|good (morning|evening|afternoon))\b/) || t.trim().length < 6) {
    if (last && name) {
      return `Welcome back ${name}! 👋 Last time you did *${last.activity?.name}* at ${prettySlot(last.slot)}. Want the same again? Just tell me the date.`;
    }
    if (funOn) return pick(LINES.greetFun);
    return `Hi${name ? ` ${name}` : ""}! 👋 I'm Bookie. I can book activities, check slots and prices, and postpone or cancel bookings. What would you like to do?`;
  }
  return `I can help with:\n• Booking an activity (tell me which one, the date and how many people)\n• Prices and free slots\n• Postponing or cancelling your booking\nWhat would you like?`;
}

/** The customer's messages from the last 30 minutes, newest first (includes the current one). */
async function recentUserMessages(customerId: string): Promise<string[]> {
  const since = new Date(Date.now() - 30 * 60_000).toISOString();
  const { data } = await supabase()
    .from("conversations")
    .select("content")
    .eq("customer_id", customerId)
    .eq("role", "user")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(5);
  return (data ?? []).map((r) => String(r.content).toLowerCase());
}
