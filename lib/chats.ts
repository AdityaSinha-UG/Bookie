// lib/chats.ts
// Helpers for the operator's Chats page: read a customer's conversation and label operator messages.
import "server-only";
import { hasV6Columns } from "./dbUpgrade";
import { supabase } from "./supabase";

/** How an operator's message appears to the customer on WhatsApp / the phone demo. */
export function operatorText(company: string, text: string) {
  return `👤 *Message from ${company} (operator):* ${text.trim()}`;
}

export type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "operator";
  content: string;
  created_at: string;
  media_url?: string | null;
  media_type?: "image" | "audio" | null;
};

/** Full conversation (last 200 messages), media markers turned back into media. */
export async function getConversation(customerId: string): Promise<ChatMessage[]> {
  const cols = (await hasV6Columns()) ? "id, role, content, created_at, media_url, media_type" : "id, role, content, created_at";
  const { data } = await supabase()
    .from("conversations")
    .select(cols as "*")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(200);
  return ((data ?? []) as ChatMessage[]).reverse().map((m) => {
    const match = m.content.match(/^\[\[(image|audio)\|([^\]]+)\]\]\s*([\s\S]*)$/);
    return match ? { ...m, media_type: match[1] as "image" | "audio", media_url: match[2], content: match[3] } : m;
  });
}
