// lib/notify.ts
// Send a WhatsApp message to a customer AND log it in the conversation history.
// If WhatsApp isn't configured (or the 24h window is closed) the message is still logged,
// and the caller gets { sent: false, error } so the UI can show it.
import "server-only";
import { supabase } from "./supabase";
import { sendAudio, sendImage, sendText } from "./whatsapp";
import type { Media } from "./fun";
import { hasV6Columns } from "./dbUpgrade";

/** Turn /memes/x.jpg into a full URL WhatsApp can download (needs APP_BASE_URL, e.g. your ngrok URL). */
function publicUrl(url: string): string | null {
  if (/^https?:\/\//.test(url)) return url;
  const base = process.env.APP_BASE_URL?.replace(/\/$/, "");
  return base ? `${base}${url}` : null;
}

export async function notifyCustomer(
  customerId: string,
  text: string,
  role: "assistant" | "operator" = "assistant",
  media: Media[] = [],
): Promise<{ sent: boolean; error?: string }> {
  const db = supabase();
  const { data: customer } = await db.from("customers").select("phone").eq("id", customerId).single();

  const v6 = media.length ? await hasV6Columns() : true;
  // Log text first, then each meme / voice note / photo as its own chat bubble (a few ms apart so order is stable).
  const now = Date.now();
  await db.from("conversations").insert([
    ...(text ? [{ customer_id: customerId, role, content: text, created_at: new Date(now).toISOString() }] : []),
    ...media.map((m, i) => {
      const caption = m.caption ?? (m.kind === "audio" ? "🎤 Voice note" : "📷 Photo");
      const at = new Date(now + (i + 1) * 5).toISOString();
      // Before upgrade-v6.sql there are no media columns: keep the media in the text as a marker instead.
      return v6
        ? { customer_id: customerId, role, content: caption, media_url: m.url, media_type: m.kind, created_at: at }
        : { customer_id: customerId, role, content: `[[${m.kind}|${m.url}]] ${caption}`, created_at: at };
    }),
  ]);

  if (!customer?.phone) return { sent: false, error: "Customer has no phone number" };
  try {
    if (text) await sendText(customer.phone, text);
    for (const m of media) {
      const link = publicUrl(m.kind === "image" && m.url.endsWith(".gif") ? m.url.replace("/memes/img/", "/memes/stills/").replace(/\.gif$/, ".jpg") : m.url);
      if (!link) continue; // no APP_BASE_URL: memes still show in the phone simulator / test chat
      if (m.kind === "image") await sendImage(customer.phone, link, m.caption);
      else await sendAudio(customer.phone, link);
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Public link to the customer's one-click manage page. */
export function manageLink(token: string): string {
  const base = (process.env.APP_BASE_URL ?? "").replace(/\/$/, "");
  return `${base}/b/${token}`;
}
