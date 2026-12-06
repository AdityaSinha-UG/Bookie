// lib/gemini.ts
// Bookie's brain on Google Gemini (free key from https://aistudio.google.com/apikey).
// Same system prompt, same tools, same rules as the Claude version; only the API call differs.
// Uses the plain REST API (no extra npm package).
import "server-only";
import { TOOL_DEFINITIONS, runTool, type ToolContext } from "./tools";

// Models to try, in order. If one isn't available for your key (404) or is out of free quota (429),
// Bookie moves to the next one automatically. Set GEMINI_MODEL to force your own first choice.
const MODELS = [
  ...new Set(
    [process.env.GEMINI_MODEL?.trim(), "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash", "gemini-3-flash-preview", "gemini-2.5-flash"].filter(
      (m): m is string => !!m,
    ),
  ),
];
const MAX_TOOL_ROUNDS = 8;
const BASE = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
const ENDPOINT = (model: string) => `${BASE}/v1beta/models/${model}:generateContent`;
let activeModel = 0;

type Part = {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
  thoughtSignature?: string;
  thought?: boolean;
};
export type GeminiContent = { role: "user" | "model"; parts: Part[] };

/** Last Gemini problem, shown on /api/health and the phone demo so failures aren't silent. */
export const geminiStatus: { lastError: string | null; lastOk: string | null; model: string | null } = { lastError: null, lastOk: null, model: null };

export class GeminiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Gemini accepts an OpenAPI subset: drop JSON-schema keys it rejects. */
function cleanSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(cleanSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "additionalProperties" || k === "minimum" || k === "maximum") continue;
    out[k] = cleanSchema(v);
  }
  return out;
}

const FUNCTION_DECLARATIONS = TOOL_DEFINITIONS.map((t) => ({
  name: t.name,
  description: t.description,
  parameters: cleanSchema(t.input_schema),
}));

let thinkingSupported = true;

type GenResponse = {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

/** Plain-English reason + fix for a Gemini error, shown on /api/health and the phone demo. */
export function explainGeminiError(status: number, msg: string): string {
  const m = msg.toLowerCase();
  if (status === 0) return `Can't reach Google (${msg}). Check your internet connection.`;
  if (m.includes("api key not valid") || m.includes("api_key_invalid"))
    return "Your GEMINI_API_KEY is wrong. Create a new key at aistudio.google.com/apikey, paste it into .env.local (no quotes, no spaces) and restart npm run dev.";
  if (status === 403)
    return `Google refused the key (403: ${msg}). Make the key in AI Studio (aistudio.google.com/apikey), not Google Cloud, and make sure the "Generative Language API" is enabled for it.`;
  if (status === 429) return "Free Gemini limit reached for now. Wait a minute (or until tomorrow for daily limits), or use another Google account's key.";
  if (status === 404) return `None of the Gemini models are available for this key (${msg}). Set GEMINI_MODEL in .env.local to a model listed in AI Studio.`;
  if (m.includes("location") || m.includes("region")) return "Gemini's free API isn't available in this region for this account. Try another Google account or a VPN.";
  return `Gemini error ${status}: ${msg}`;
}

/** POST to Gemini, trying the next model on 404/429 and dropping thinkingLevel if a model rejects it. */
async function callGemini(body: Record<string, unknown>): Promise<GenResponse> {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  let lastErr: GeminiError | null = null;
  for (let i = activeModel; i < MODELS.length; i++) {
    const model = MODELS[i];
    const gen = (body.generationConfig ?? {}) as Record<string, unknown>;
    const payload = { ...body, generationConfig: { ...gen, ...(thinkingSupported ? { thinkingConfig: { thinkingLevel: "low" } } : {}) } };
    let res: Response;
    try {
      res = await fetch(ENDPOINT(model), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(40_000),
      });
    } catch (e) {
      const msg = e instanceof Error ? (e.cause instanceof Error ? e.cause.message : e.message) : String(e);
      lastErr = new GeminiError(/timeout|abort/i.test(msg) ? "Gemini took too long to answer (over 40 seconds). Try again." : explainGeminiError(0, msg), 0);
      break;
    }
    const raw = await res.text();
    if (res.ok) {
      if (activeModel !== i) console.log(`[bookie] Gemini: using model ${model}`);
      activeModel = i;
      geminiStatus.lastOk = new Date().toISOString();
      geminiStatus.lastError = null;
      geminiStatus.model = model;
      return JSON.parse(raw) as GenResponse;
    }
    let msg = raw.slice(0, 300);
    try {
      msg = JSON.parse(raw).error?.message ?? msg;
    } catch {}
    if (res.status === 400 && thinkingSupported && /thinking/i.test(msg)) {
      thinkingSupported = false;
      i--; // same model again, without thinkingLevel
      continue;
    }
    lastErr = new GeminiError(explainGeminiError(res.status, msg), res.status);
    console.warn(`[bookie] Gemini ${model} failed: ${res.status} ${msg.slice(0, 160)}`);
    if (res.status === 404 || res.status === 429 || (res.status === 400 && /model|not supported|not found/i.test(msg))) continue; // try next model
    break; // key problems etc.: another model won't help
  }
  activeModel = 0; // next message starts from the preferred model again
  geminiStatus.lastError = lastErr?.message ?? "Gemini failed";
  throw lastErr ?? new GeminiError("Gemini failed", 500);
}

async function generate(system: string, contents: GeminiContent[]) {
  return callGemini({
    systemInstruction: { parts: [{ text: system }] },
    contents,
    tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
    generationConfig: { maxOutputTokens: 2048 },
  });
}

/** Run the tool loop. Throws GeminiError on API problems so the caller can fall back. */
export async function thinkWithGemini(system: string, history: GeminiContent[], ctx: ToolContext): Promise<string> {
  const contents = [...history];
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const data = await generate(system, contents);
    if (data.promptFeedback?.blockReason) {
      return "Sorry, I can only help with bookings, rescheduling, cancellations and activity questions 🙏";
    }
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall);
    if (!calls.length) {
      const text = parts
        .filter((p) => p.text && !p.thought)
        .map((p) => p.text)
        .join("\n")
        .trim();
      return text || "Sorry, could you say that again? 🙏";
    }
    // Send the model turn back exactly as received (keeps thought signatures valid).
    contents.push({ role: "model", parts });
    const responses = await Promise.all(
      calls.map(async (p) => {
        const { name, args } = p.functionCall!;
        const result = await runTool(name, args ?? {}, ctx);
        console.log(`[bookie] tool ${name}`, JSON.stringify(args), "->", JSON.stringify(result).slice(0, 300));
        return { functionResponse: { name, response: { result } as Record<string, unknown> } };
      }),
    );
    contents.push({ role: "user", parts: responses });
  }
  return "Let me get someone from the team to help you with this 🙏";
}

/** One plain Gemini call, no tools. Used to polish the operator's messages and for the health check. */
export async function geminiText(system: string, prompt: string): Promise<string> {
  // Thinking models can spend the whole token budget "thinking" and return no text
  // (Google counts that as a success). So: generous budget, and one retry with more room.
  let finish = "";
  for (const maxOutputTokens of [2048, 6144]) {
    const data = await callGemini({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens },
    });
    const cand = data.candidates?.[0];
    const text = (cand?.content?.parts ?? [])
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join("")
      .trim();
    if (text) return text;
    finish = data.promptFeedback?.blockReason ? `blocked: ${data.promptFeedback.blockReason}` : (cand?.finishReason ?? "no answer");
    if (finish !== "MAX_TOKENS") break;
  }
  const why = /SAFETY|blocked|PROHIBITED/i.test(finish) ? "Google's safety filter blocked it" : `Gemini gave an empty answer (${finish})`;
  geminiStatus.lastError = why;
  throw new GeminiError(why, 200);
}
