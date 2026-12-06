// app/dashboard/DemoButtons.tsx
// Demo tools: simulate a missed call, run the weather check, reset demo data.
"use client";

import { useRouter } from "next/navigation";
import { useState, startTransition } from "react";
import { readJson } from "@/lib/readJson";

type CustomerOption = { phone: string; name: string | null };
type Toast = { kind: "ok" | "warn" | "error"; text: string } | null;

export function DemoButtons({ customers }: { customers: CustomerOption[] }) {
  const router = useRouter();
  const [phone, setPhone] = useState(customers[0]?.phone ?? "");
  const [force, setForce] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  function show(t: Toast) {
    setToast(t);
    setTimeout(() => setToast(null), 6000);
  }

  async function call(key: string, url: string, body: object) {
    setBusy(key);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Failed");
      startTransition(() => router.refresh());
      return json;
    } catch (e) {
      show({ kind: "error", text: e instanceof Error ? e.message : "Failed" });
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function missedCall() {
    const json = await call("missed", "/api/simulate/missed-call", { phone });
    if (!json) return;
    show(json.whatsapp?.sent ? { kind: "ok", text: "Bookie sent a WhatsApp to the caller." } : { kind: "warn", text: `Logged. WhatsApp not sent: ${json.whatsapp?.error}` });
  }

  async function weather() {
    const json = await call("weather", "/api/weather/check", { force });
    if (!json) return;
    const n = json.alerts?.length ?? 0;
    const errs = json.errors?.length ? ` (${json.errors.length} forecast errors)` : "";
    show({
      kind: n ? "ok" : "warn",
      text: n ? `${n} weather alert${n > 1 ? "s" : ""} sent. See the inbox.${errs}` : `Checked ${json.checked} bookings in the next 72h. All within limits.${errs}`,
    });
  }

  async function reset() {
    setConfirmReset(false);
    const json = await call("reset", "/api/demo/reset", {});
    if (json) show({ kind: "ok", text: "Demo data restored." });
  }

  return (
    <section className="panel">
      <div className="border-b border-stone-200 px-4 py-3">
        <h2 className="text-sm font-semibold">Demo tools</h2>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <div className="label">Simulate a missed call from</div>
          <div className="flex gap-2">
            <select value={phone} onChange={(e) => setPhone(e.target.value)} className="input min-w-0 flex-1">
              {customers.map((c) => (
                <option key={c.phone} value={c.phone}>
                  {c.name ?? "Unknown"} (+{c.phone})
                </option>
              ))}
            </select>
            <button onClick={missedCall} disabled={!!busy || !phone} className="btn-primary">
              {busy === "missed" ? "Sending…" : "Call"}
            </button>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-4">
          <div className="label">Weather check, next 72 hours</div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-600">
              <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="h-4 w-4 accent-brand" />
              Force bad weather
            </label>
            <button onClick={weather} disabled={!!busy} className="btn-outline">
              {busy === "weather" ? "Checking…" : "Run check"}
            </button>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-4">
          {confirmReset ? (
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-red-800">Wipe and reload all data?</span>
              <span className="flex gap-2">
                <button onClick={() => setConfirmReset(false)} className="btn-ghost">
                  Cancel
                </button>
                <button onClick={reset} className="btn bg-red-700 text-white hover:bg-red-800">
                  Reset
                </button>
              </span>
            </div>
          ) : (
            <button onClick={() => setConfirmReset(true)} disabled={!!busy} className="text-sm text-stone-500 underline underline-offset-4 hover:text-ink">
              {busy === "reset" ? "Resetting…" : "Reset demo data"}
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-md px-4 py-2.5 text-sm shadow-lg ${
            toast.kind === "ok" ? "bg-stone-900 text-white" : toast.kind === "warn" ? "bg-amber-100 text-amber-950" : "bg-red-700 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}
    </section>
  );
}
