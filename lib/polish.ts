// lib/polish.ts
// The operator types a rough note in the dashboard ("ok 10% off, slot moved to 10am"),
// Gemini turns it into a short, warm WhatsApp message for the customer.
// No GEMINI_API_KEY (or Gemini fails) -> the operator's text is returned unchanged.
import "server-only";
import { prettyDate, prettySlot, todayIST } from "./dates";
import { geminiText } from "./gemini";
import { supabase } from "./supabase";

export type PolishPurpose = "message" | "note" | "approved" | "declined";

const SYSTEM = `You rewrite an adventure-activity operator's rough note into a WhatsApp message for their customer.
Rules:
- Keep every fact from the note exactly (prices, %, dates, times, names). Never add facts, offers, promises or links that are not in the note.
- Use the booking and chat context only to make it clear (e.g. which booking), not to add new information.
- Warm, polite, short: 1 to 4 short lines. At most one emoji. WhatsApp formatting only (*bold*), no markdown headings or bullet lists.
- Write in the customer's language: if their recent messages are in Hindi or Hinglish, reply in the same style; otherwise English.
- Write as the operator's team ("we"). Greet the customer by first name if known.
- Output ONLY the message text, nothing else.`;

export async function polishMessage(opts: {
  operatorName: string;
  customerId: string;
  text: string;
  purpose: PolishPurpose;
  title?: string;
}): Promise<{ text: string; polished: boolean; reason?: string }> {
  const rough = opts.text.trim();
  if (!process.env.GEMINI_API_KEY?.trim()) return { text: rough, polished: false, reason: "AI polish is off because GEMINI_API_KEY is empty in .env.local (restart npm run dev after adding it). Your own words are kept, and you can send them as they are." };

  const db = supabase();
  const [{ data: customer }, { data: bookings }, { data: chat }] = await Promise.all([
    db.from("customers").select("name, language").eq("id", opts.customerId).maybeSingle(),
    db
      .from("bookings")
      .select("date, slot, group_size, total_amount, payment_status, status, activity:activities(name)")
      .eq("customer_id", opts.customerId)
      .gte("date", todayIST())
      .neq("status", "cancelled")
      .order("date")
      .limit(3),
    db.from("conversations").select("role, content").eq("customer_id", opts.customerId).order("created_at", { ascending: false }).limit(6),
  ]);

  const purposeLine =
    opts.purpose === "approved"
      ? `This text is appended right after the automatic line "Good news! ${opts.operatorName} approved your request: ${opts.title}." Write only the extra lines that follow it. Don't repeat the approval.`
      : opts.purpose === "declined"
        ? `This text is appended right after the automatic line "Sorry, ${opts.operatorName} couldn't approve "${opts.title}" this time." Write only the extra lines that follow it.`
        : opts.purpose === "note"
          ? `This text is appended after an automatic line telling the customer whether ${opts.operatorName} approved their request "${opts.title}". Write only the extra lines (the details), don't say approved or declined yourself.`
          : `This is a complete message from ${opts.operatorName} to the customer.`;

  const prompt = [
    `Operator: ${opts.operatorName}`,
    `Customer: ${customer?.name ?? "unknown name"}${customer?.language ? `, language ${customer.language}` : ""}`,
    bookings?.length
      ? `Upcoming bookings:\n${bookings
          .map((b) => `- ${(b.activity as unknown as { name: string } | null)?.name} on ${prettyDate(b.date)} at ${prettySlot(b.slot)}, ${b.group_size} people, ₹${b.total_amount}, payment ${b.payment_status}`)
          .join("\n")}`
      : "No upcoming bookings.",
    chat?.length ? `Recent chat (newest last):\n${[...chat].reverse().map((m) => `${m.role}: ${String(m.content).slice(0, 200)}`).join("\n")}` : "",
    purposeLine,
    `Operator's rough note:\n"""${rough}"""`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const out = (await geminiText(SYSTEM, prompt)).replace(/^"+|"+$/g, "").trim();
    if (!out) return { text: rough, polished: false, reason: "Gemini gave an empty answer. Your own words are kept, and you can send them as they are." };
    return { text: out, polished: true };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    console.error("[bookie] polish failed:", why);
    return { text: rough, polished: false, reason: `AI couldn't polish it: ${why} Your own words are kept, and you can send them as they are.` };
  }
}
