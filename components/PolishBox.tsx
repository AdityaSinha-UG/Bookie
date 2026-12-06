// components/PolishBox.tsx
// Text box for operator messages with a "Polish with AI" button.
// The operator types a rough note, Polish rewrites it in place (editable), then the parent sends it.
"use client";

import { useState } from "react";
import { readJson } from "@/lib/readJson";

export function PolishBox({
  value,
  onChange,
  target,
  placeholder,
  rows = 3,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  /** What the message is about, so the AI gets the right booking/chat context. */
  target: { task_id?: string; booking_id?: string; customer_id?: string; purpose?: "message" | "note" | "approved" | "declined" };
  placeholder?: string;
  rows?: number;
  id?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [original, setOriginal] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function polish() {
    if (!value.trim()) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/messages/polish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, text: value }),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't polish");
      if (json.polished) {
        setOriginal(value);
        onChange(json.text);
        setNote({ ok: true, text: "Rewritten by AI. Check it, edit if you like, then send." });
      } else {
        setNote({ ok: false, text: json.reason ?? "Kept your text as typed." });
      }
    } catch (e) {
      setNote({ ok: false, text: `${e instanceof Error ? e.message : "Couldn't polish"}. Your own words are kept, and you can send them as they are.` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          if (!e.target.value) {
            setOriginal(null);
            setNote(null);
          }
        }}
        rows={rows}
        placeholder={placeholder ?? "Type a quick note, e.g. ok 10% off, new total 16200"}
        className="input resize-y leading-relaxed"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <button type="button" onClick={polish} disabled={busy || !value.trim()} className="font-medium text-brand-dark underline underline-offset-4 disabled:text-stone-400 disabled:no-underline">
          {busy ? "Polishing…" : "Polish with AI"}
        </button>
        {original !== null && (
          <button
            type="button"
            onClick={() => {
              onChange(original);
              setOriginal(null);
              setNote(null);
            }}
            className="text-stone-500 underline underline-offset-4 hover:text-ink"
          >
            Undo
          </button>
        )}
        {note && <span className={note.ok ? "text-green-700" : "rounded bg-amber-50 px-1.5 py-0.5 text-amber-800"}>{note.text}</span>}
      </div>
    </div>
  );
}
