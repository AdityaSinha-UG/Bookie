// components/ResetChats.tsx
// "Reset demo" button: clears every chat and Bookie's memory for this operator's customers (and new leads),
// so the demo can be run again from a fresh start. Bookings stay.
"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { readJson } from "@/lib/readJson";

export function ResetChats({ className = "btn-ghost" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function reset() {
    if (!window.confirm("Reset the demo? This clears ALL your customers' chats and Bookie's memory of them (mood, haggling, perks). Bookings and customers stay.")) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/chats/reset", { method: "POST" });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't reset");
      setNote(`Cleared ${json.cleared} chats`);
      startTransition(() => router.refresh());
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't reset");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      {note && <span className="fade-up hidden text-xs text-stone-500 sm:inline">{note}</span>}
      <button type="button" onClick={reset} disabled={busy} className={className} title="Clear every chat and Bookie's memory. Bookings stay.">
        {busy ? "Resetting…" : "🧹 Reset demo"}
      </button>
    </span>
  );
}
