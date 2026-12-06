// lib/whatsapp.ts
// Thin wrapper around the WhatsApp Cloud API (Meta Graph API).
// Server-only: never import this from a client component.

const API_VERSION = process.env.WHATSAPP_API_VERSION || "v23.0";

function config() {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) {
    throw new Error("WHATSAPP_TOKEN and WHATSAPP_PHONE_ID must be set in .env.local");
  }
  return { token, phoneId };
}

async function callMessagesApi(payload: Record<string, unknown>) {
  const { token, phoneId } = config();
  const res = await fetch(`https://graph.facebook.com/${API_VERSION}/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("[whatsapp] send failed", res.status, JSON.stringify(data));
    throw new Error(`WhatsApp API error ${res.status}: ${data?.error?.message ?? "unknown"}`);
  }
  return data as { messages?: { id: string }[] };
}

/** Normalise a phone number to the digits-only format Meta expects (e.g. 919876543210). */
export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

/** Send a plain text message. Only works inside the 24h customer-service window. */
export async function sendText(to: string, body: string) {
  return callMessagesApi({
    recipient_type: "individual",
    to: normalizePhone(to),
    type: "text",
    text: { preview_url: true, body },
  });
}

/**
 * Send an approved template message (works outside the 24h window).
 * The Meta test number ships with the "hello_world" template (language en_US).
 */
export async function sendTemplate(to: string, name: string, languageCode = "en_US") {
  return callMessagesApi({
    to: normalizePhone(to),
    type: "template",
    template: { name, language: { code: languageCode } },
  });
}

/** Mark an incoming message as read (shows blue ticks to the customer). Best effort. */
export async function markAsRead(messageId: string) {
  try {
    await callMessagesApi({ status: "read", message_id: messageId });
  } catch {
    // not important for the demo
  }
}

// ---- Incoming webhook parsing ----

export type IncomingMessage = {
  id: string;
  from: string; // customer phone, digits only
  name?: string; // WhatsApp profile name
  text: string;
  timestamp: string;
};

/**
 * Extract text messages from a webhook payload.
 * Ignores delivery/read status callbacks. Non-text messages (images, voice notes, etc.)
 * are returned with a placeholder so the bot can politely ask for text.
 */
export function parseIncoming(body: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b = body as any;
  if (b?.object !== "whatsapp_business_account") return out;

  for (const entry of b.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const contacts: { wa_id: string; profile?: { name?: string } }[] = value.contacts ?? [];
      for (const msg of value.messages ?? []) {
        const contact = contacts.find((c) => c.wa_id === msg.from);
        let text: string;
        if (msg.type === "text") text = msg.text?.body ?? "";
        else if (msg.type === "button") text = msg.button?.text ?? "";
        else if (msg.type === "interactive")
          text = msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title ?? "";
        else text = `[${msg.type} message]`;

        out.push({
          id: msg.id,
          from: msg.from,
          name: contact?.profile?.name,
          text,
          timestamp: msg.timestamp,
        });
      }
    }
  }
  return out;
}

/** Send an image by public URL (meme card or adventure photo). */
export async function sendImage(to: string, link: string, caption?: string) {
  return callMessagesApi({
    recipient_type: "individual",
    to: normalizePhone(to),
    type: "image",
    image: { link, ...(caption ? { caption } : {}) },
  });
}

/** Send an audio file by public URL (mp3 voice note). */
export async function sendAudio(to: string, link: string) {
  return callMessagesApi({
    recipient_type: "individual",
    to: normalizePhone(to),
    type: "audio",
    audio: { link },
  });
}
