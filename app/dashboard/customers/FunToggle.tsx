// app/dashboard/customers/FunToggle.tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, startTransition } from "react";
import { readJson } from "@/lib/readJson";

export function FunToggle({ id, on }: { id: string; on: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    const next = !value;
    const res = await fetch(`/api/customers/${id}/fun`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fun_mode: next }),
    });
    const json = await readJson(res);
    setBusy(false);
    if (!res.ok) return alert(json.error ?? "Couldn't update");
    setValue(next);
    startTransition(() => router.refresh());
  }
  return (
    <button
      onClick={toggle}
      disabled={busy}
      role="switch"
      aria-checked={value}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${value ? "bg-brand" : "bg-stone-300"}`}
      title={value ? "Fun mode on: jokes, roasts, memes" : "No fun mode: plain and polite"}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${value ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}
