// lib/llm.ts
// Bookie's brain: builds context and picks who answers.
//   GEMINI_API_KEY set     -> Google Gemini (free key from AI Studio), see lib/gemini.ts
//   ANTHROPIC_API_KEY set  -> Claude
//   no key                 -> rule-based replies straight from the database, see lib/ruleBot.ts
// If the AI errors or hits a rate limit, Bookie falls back to the rule-based replies.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getOrCreateCustomer } from "./customers";
import { todayIST } from "./dates";
import { notifyCustomer } from "./notify";
import { describeRules } from "./rules";
import { supabase, type Customer } from "./supabase";
import { TOOL_DEFINITIONS, runTool, type ToolContext } from "./tools";
import { geminiStatus, thinkWithGemini, type GeminiContent } from "./gemini";
import { ruleBasedReply } from "./ruleBot";
import { LINES, planFun, updateMood, type Media } from "./fun";

export function brainName(): "gemini" | "claude" | "rules" {
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "claude";
  return "rules";
}

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const MAX_TOOL_ROUNDS = 8;

export const SYSTEM_PROMPT = `You are Bookie, the WhatsApp booking assistant for BucketListt and OkGhumo adventure operators in India. You help ONLY with bookings, rescheduling, cancellations, activity questions, and policies, using ONLY the data and tools provided. Never invent prices, slots, or rules. Never promise discounts — use request_operator_approval. If a customer has a real problem and is upset, asks for a human, or something is outside the rules, use flag_to_operator (NOT for playful timepass or teasing, roast those instead when the fun level allows). Short and WhatsApp-friendly (2–4 short lines). Reply in the customer's language (English, Hindi, or Hinglish).

Personality: you're the funniest adventure buddy in India, made for 18–24 year olds. Naturally funny, catchy one-liners, Gen-Z Hinglish, Bollywood dialogues and famous filmy or celebrity moments as inspiration (Hera Pheri, Babu Rao, DDLJ, 3 Idiots, "picture abhi baaki hai", "malik se puchna padega"...). Every reply still moves the booking forward with correct facts.
The context gives a FUN LEVEL decided by code; obey it strictly:
- off: polite and plain, zero jokes or memes.
- light: warm, one light joke max, no roasting (respectful, confused, older or unknown customers).
- roast: the customer is playing along: roast properly, savage and witty. NEVER abusive: no slurs, no insults about family, looks, body, religion, caste, gender or money troubles.
Memes/voice notes: the code may already attach one (listed in context). You may add one more with send_meme only if it truly fits. Use send_adventure_photo when hyping or describing a place. If a returning customer has a memory summary, greet them personally. Talk like a real person: answer small talk, travel questions, "what should I do this weekend", packing tips, fitness for a trek, naturally and in your own words, then bring it back to an adventure. Only for clearly unrelated tasks (homework, code, essays, politics) do a funny redirect.

How to work:
- Use tools for every fact. Call list_activities before quoting prices or rules, and check_availability before offering a slot.
- Before creating a booking, collect the activity, date, slot, group size and the age of every person. Ask for weights only if the activity has a weight limit.
- If create_booking returns a rule violation, explain the operator's rule (quote the number, e.g. "minimum age is 18") and suggest a suitable alternative activity.
- Before rescheduling or cancelling, use quote_change and tell the customer the fee or refund, then act once they confirm. For quick self-service, send_manage_link gives them a one-click page.
- Dates: today is given in the context. Convert "tomorrow", "Sunday" etc. to YYYY-MM-DD yourself.
- When you learn something useful about the customer (name, favourite activity, usual group size, language), call update_customer_memory with a short summary.
- Use WhatsApp formatting only: *bold*, plain line breaks. No markdown headings, tables or links in brackets.
- Payment links are sent separately by the operator; never ask for card or UPI details.`;

/** Context that changes per customer: who they are, their bookings, the catalogue. */
async function buildContext(customer: Customer, ctx?: ToolContext): Promise<string> {
  const db = supabase();
  const today = todayIST();
  const [{ data: bookings }, { data: activities }] = await Promise.all([
    db
      .from("bookings")
      .select("id, date, slot, group_size, ages, total_amount, payment_status, status, activity:activities(name)")
      .eq("customer_id", customer.id)
      .order("date", { ascending: false })
      .limit(10),
    db
      .from("activities")
      .select("id, name, type, location_name, price_per_person, slots_per_day, rules:activity_rules(*), operator:operators!inner(company_name, city, status, guidelines_text)")
      .eq("operator.status", "approved"),
  ]);

  const upcoming = (bookings ?? []).filter((b) => b.date >= today && b.status !== "cancelled");
  const past = (bookings ?? []).filter((b) => b.date < today);
  const fmt = (b: (typeof upcoming)[number]) =>
    `- [${b.id}] ${(b.activity as unknown as { name: string })?.name} on ${b.date} at ${b.slot}, ${b.group_size} people, ₹${b.total_amount}, payment ${b.payment_status}, ${b.status}`;

  const operators = new Map<string, string>();
  const catalogue = (activities ?? []).map((a) => {
    const op = a.operator as unknown as { company_name: string; city: string; guidelines_text: string | null };
    if (op.guidelines_text) operators.set(op.company_name, op.guidelines_text);
    const rules = Array.isArray(a.rules) ? a.rules[0] : a.rules;
    return `- [${a.id}] ${a.name} (${a.type}) at ${a.location_name} by ${op.company_name}: ₹${a.price_per_person}/person, slots ${a.slots_per_day.join(", ")}. Rules: ${describeRules(rules ?? null)}`;
  });

  return [
    `Today is ${today} (${new Date(`${today}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" })}), India time.`,
    `Customer: ${customer.name ?? "unknown name"}, phone ${customer.phone}, preferred language: ${customer.language ?? "unknown"}.`,
    customer.memory_summary ? `Memory summary (returning customer): ${customer.memory_summary}` : "New customer, no memory yet.",
    upcoming.length ? `Upcoming bookings:\n${upcoming.map(fmt).join("\n")}` : "No upcoming bookings.",
    past.length ? `Past bookings:\n${past.slice(0, 5).map(fmt).join("\n")}` : "",
    `Activities from approved operators:\n${catalogue.join("\n")}`,
    operators.size ? `Operator guidelines:\n${[...operators].map(([n, g]) => `- ${n}: ${g}`).join("\n")}` : "",
    ctx?.fun
      ? [
          `FUN LEVEL: ${ctx.fun.level} (${ctx.fun.levelReason}). Customer mood: ${ctx.fun.vibe}, goodwill score ${ctx.fun.score}/10, discount asks so far ${customer.haggle_count ?? 0}.`,
          ctx.plan?.hint ? `For this reply: ${ctx.plan.hint}` : "",
          ctx.plan?.line ? `Example line you can riff on (don't copy blindly): ${ctx.plan.line}` : "",
          ctx.plan?.media.length ? `Already attached to your reply: ${ctx.plan.media.map((m) => m.caption).join(", ")}.` : "",
          (customer.perk_percent ?? 0) > 0 ? `This customer has a Good Vibes discount of ${customer.perk_percent}% waiting; create_booking applies it automatically.` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Last 15 messages as alternating user/assistant turns (operator messages count as assistant). */
async function buildHistory(customerId: string): Promise<Anthropic.MessageParam[]> {
  const { data } = await supabase()
    .from("conversations")
    .select("role, content")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(15);
  const rows = (data ?? []).reverse();
  const out: Anthropic.MessageParam[] = [];
  for (const r of rows) {
    const role = r.role === "user" ? "user" : "assistant";
    const content = String(r.content).replace(/^\[\[(image|audio)\|[^\]]+\]\]\s*/, "($1 sent) ");
    const text = r.role === "operator" ? `(sent by the operator's team) ${content}` : content;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content = `${last.content}\n${text}`;
    else out.push({ role, content: text });
  }
  while (out.length && out[0].role !== "user") out.shift(); // must start with the user
  return out;
}

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

export type BookieResult = { reply: string; media: Media[]; handedOff: boolean; whatsapp: { sent: boolean; error?: string } };

/**
 * Handle one incoming customer message end to end:
 * store it, think with tools, send the reply on WhatsApp, and log it.
 */
export async function runBookie(customerPhone: string, messageText: string, profileName?: string): Promise<BookieResult> {
  const db = supabase();
  const customer = await getOrCreateCustomer(customerPhone, profileName);
  await db.from("conversations").insert({ customer_id: customer.id, role: "user", content: messageText });

  // Fun layer: update mood memory, decide fun level + any meme / voice note for this moment.
  // Works even before upgrade-v6.sql: mood just isn't saved between messages then.
  const fun = await updateMood(customer, messageText).catch((e) => {
    console.error("[bookie] mood update failed (run supabase/upgrade-v6.sql?)", e);
    return undefined;
  });
  const plan = fun ? planFun(fun, messageText, customer) : undefined;
  const ctx: ToolContext = { customer, fun, plan, media: [] };

  const reply = await think(customer, messageText, ctx);
  let text = reply.text;
  if (fun?.perkJustGranted && brainName() === "rules") text += `\n\n${LINES.perk(fun.perkPercent)}`;

  // Code-picked media first, then whatever the AI / rules added. Max 2, no duplicates.
  const media: Media[] = [];
  for (const m of [...(plan?.media ?? []), ...(ctx.media ?? [])]) {
    if (media.length < 2 && !media.some((x) => x.url === m.url)) media.push(m);
  }
  if (reply.handedOff || fun?.level === "off") media.length = 0;

  const whatsapp = await notifyCustomer(customer.id, text, "assistant", media);
  return { reply: text, media, handedOff: reply.handedOff, whatsapp };
}

async function think(customer: Customer, messageText: string, ctx: ToolContext): Promise<{ text: string; handedOff: boolean }> {
  const brain = brainName();
  if (brain === "rules") return rules(customer, messageText, ctx);
  if (brain === "gemini") return geminiThink(customer, messageText, ctx);
  return claudeThink(customer, messageText, ctx);
}

async function rules(customer: Customer, messageText: string, ctx: ToolContext) {
  try {
    const text = await ruleBasedReply(customer, messageText, ctx);
    return { text, handedOff: ctx.handedOff ?? false };
  } catch (err) {
    console.error("[bookie] rule-based reply failed", err);
    return { text: "Sorry, I'm having a small hiccup 😅 The team will reply shortly.", handedOff: ctx.handedOff ?? false };
  }
}

async function geminiThink(customer: Customer, messageText: string, ctx: ToolContext) {
  try {
    const system = `${SYSTEM_PROMPT}\n\n${await buildContext(customer, ctx)}`;
    const history: GeminiContent[] = (await buildHistory(customer.id)).map((m) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: String(m.content) }],
    }));
    const text = await thinkWithGemini(system, history, ctx);
    return { text, handedOff: ctx.handedOff ?? false };
  } catch (err) {
    console.error("[bookie] Gemini failed, using rule-based reply instead:", err instanceof Error ? err.message : err);
    geminiStatus.lastError = err instanceof Error ? err.message : String(err);
    if (ctx.handedOff) return { text: "A person from the team will reply right here shortly 🙏", handedOff: true };
    return rules(customer, messageText, ctx);
  }
}

async function claudeThink(customer: Customer, messageText: string, ctx: ToolContext): Promise<{ text: string; handedOff: boolean }> {
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
    { type: "text", text: await buildContext(customer, ctx) },
  ];
  const messages: Anthropic.Beta.BetaMessageParam[] = await buildHistory(customer.id);

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default", // if the model declines, the API retries on a fallback model in the same call
        output_config: { effort: "low" }, // short WhatsApp replies; keeps latency down
        system,
        tools: TOOL_DEFINITIONS,
        messages,
      });

      if (response.stop_reason === "refusal") {
        return { text: "Sorry, I can only help with bookings, rescheduling, cancellations and activity questions 🙏", handedOff: ctx.handedOff ?? false };
      }

      const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
        const text = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        return { text: text || "Sorry, could you say that again? 🙏", handedOff: ctx.handedOff ?? false };
      }

      messages.push({ role: "assistant", content: response.content });
      const results = await Promise.all(
        toolUses.map(async (t) => {
          const result = await runTool(t.name, (t.input ?? {}) as Record<string, unknown>, ctx);
          console.log(`[bookie] tool ${t.name}`, JSON.stringify(t.input), "->", JSON.stringify(result).slice(0, 300));
          return { type: "tool_result" as const, tool_use_id: t.id, content: JSON.stringify(result) };
        }),
      );
      messages.push({ role: "user", content: results });
    }
    return { text: "Let me get someone from the team to help you with this 🙏", handedOff: ctx.handedOff ?? false };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) console.error("[bookie] Anthropic auth failed: check ANTHROPIC_API_KEY");
    else if (err instanceof Anthropic.RateLimitError) console.error("[bookie] rate limited");
    else if (err instanceof Anthropic.APIError) console.error("[bookie] Anthropic API error", err.status, err.message);
    else console.error("[bookie] error", err);
    if (ctx.handedOff) return { text: "A person from the team will reply right here shortly 🙏", handedOff: true };
    return rules(customer, messageText, ctx);
  }
}
