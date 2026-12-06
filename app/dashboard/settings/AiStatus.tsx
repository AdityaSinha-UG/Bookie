// app/dashboard/settings/AiStatus.tsx
// "Is the AI working?" One click sends Gemini a tiny test and shows the answer in plain English.
"use client";

import { useState } from "react";
import { readJson } from "@/lib/readJson";

export function AiStatus() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function test() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/health?test=1", { cache: "no-store" });
      const h = await readJson(res);
      if (h.brain === "gemini") {
        const ok = typeof h.ai === "string" && h.ai.startsWith("Gemini connected");
        setResult({ ok, text: ok ? `${h.ai}. Bookie replies and "Polish with AI" use real AI.` : `Gemini is not working: ${h.ai ?? h.gemini_last_error ?? "unknown reason"}` });
      } else if (h.brain === "claude") setResult({ ok: true, text: "Claude AI is set up. Polish with AI needs a GEMINI_API_KEY." });
      else setResult({ ok: false, text: "No AI key in .env.local, so Bookie uses built-in replies and Polish keeps your words. Add GEMINI_API_KEY and restart npm run dev." });
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "Couldn't check" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel p-5">
      <h2 className="text-sm font-semibold">AI status</h2>
      <p className="mt-0.5 text-xs text-stone-500">Checks that your Gemini key works right now (uses 1 free request).</p>
      <button type="button" onClick={test} disabled={busy} className="btn-outline mt-3">
        {busy ? "Testing…" : "Test AI now"}
      </button>
      {result && (
        <p className={`fade-up mt-3 rounded-lg px-3 py-2 text-[13px] ${result.ok ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>{result.text}</p>
      )}
    </section>
  );
}
