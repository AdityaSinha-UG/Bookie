// app/b/[token]/ManageActions.tsx
// Postpone / Prepone / Cancel buttons on the customer manage page.
"use client";

import { useRouter } from "next/navigation";
import { useState, startTransition } from "react";
import { readJson } from "@/lib/readJson";

type Option = { date: string; label: string; slots: string[]; slotLabels: string[] };

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function ManageActions(props: {
  token: string;
  bookingDate: string;
  cancelled: boolean;
  options: Option[];
  rescheduleFee: number;
  reschedulePolicy: string;
  refundAmount: number;
  refundPercent: number;
  cancelPolicy: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "postpone" | "prepone" | "cancel">("none");
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (props.cancelled) {
    return <div className="mt-5 rounded-md border border-stone-200 bg-white p-4 text-center text-sm text-stone-600">This booking has been cancelled.</div>;
  }

  if (done) {
    return (
      <div className="mt-5 rounded-md border-l-4 border-emerald-600 bg-white p-4">
        <div className="font-semibold text-emerald-900">{done}</div>
        <div className="mt-1 text-sm text-stone-600">We&apos;ve sent the confirmation on WhatsApp.</div>
      </div>
    );
  }

  const later = props.options.filter((o) => o.date >= props.bookingDate);
  const earlier = props.options.filter((o) => o.date <= props.bookingDate);
  const list = mode === "postpone" ? later : earlier;
  const picked = list.find((o) => o.date === date);

  function choose(m: typeof mode) {
    setMode(m === mode ? "none" : m);
    setDate(null);
    setSlot(null);
    setError(null);
  }

  async function submit(body: object, successText: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/booking/${props.token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      setDone(successText);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const btn = (m: typeof mode, label: string) => (
    <button
      onClick={() => choose(m)}
      className={`rounded-md border py-3 text-sm font-medium ${
        mode === m
          ? m === "cancel"
            ? "border-red-700 bg-red-700 text-white"
            : "border-stone-900 bg-stone-900 text-white"
          : "border-stone-300 bg-white text-stone-800 hover:border-stone-500"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-5">
      <div className="grid grid-cols-3 gap-2">
        {btn("postpone", "Postpone")}
        {btn("prepone", "Prepone")}
        {btn("cancel", "Cancel")}
      </div>

      {(mode === "postpone" || mode === "prepone") && (
        <div className="panel mt-3 p-4">
          {list.length === 0 ? (
            <div className="text-center text-sm text-stone-500">No {mode === "postpone" ? "later" : "earlier"} slots available in the next 2 weeks.</div>
          ) : (
            <>
              <div className="label">Day</div>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                {list.map((o) => (
                  <button
                    key={o.date}
                    onClick={() => {
                      setDate(o.date);
                      setSlot(null);
                    }}
                    className={`shrink-0 rounded-md border px-3 py-2 text-sm ${
                      date === o.date ? "border-brand bg-brand-light font-medium text-ink" : "border-stone-300 bg-white text-stone-700"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {picked && (
                <>
                  <div className="label mt-3">Time</div>
                  <div className="grid grid-cols-3 gap-2">
                    {picked.slots.map((s, i) => (
                      <button
                        key={s}
                        onClick={() => setSlot(s)}
                        className={`rounded-md border py-2 font-mono text-[13px] ${slot === s ? "border-brand bg-brand-light font-medium text-ink" : "border-stone-300 bg-white text-stone-700"}`}
                      >
                        {picked.slotLabels[i]}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="mt-4 border-t border-stone-200 pt-3 text-xs text-stone-600">
                {props.rescheduleFee > 0 ? (
                  <>
                    Reschedule fee: <b className="text-stone-900">{inr(props.rescheduleFee)}</b>.{" "}
                  </>
                ) : (
                  <>
                    <b className="text-emerald-700">Free reschedule.</b>{" "}
                  </>
                )}
                {props.reschedulePolicy}
              </div>
              <button
                disabled={!date || !slot || busy}
                onClick={() => submit({ action: "reschedule", date, slot }, `Moved to ${picked?.label} at ${picked?.slotLabels[picked.slots.indexOf(slot!)]}`)}
                className="btn-primary mt-4 w-full py-3"
              >
                {busy ? "Updating…" : `Confirm ${mode}`}
              </button>
            </>
          )}
        </div>
      )}

      {mode === "cancel" && (
        <div className="panel mt-3 p-4">
          <div className="text-sm text-stone-700">
            {props.refundAmount > 0 ? (
              <>
                You&apos;ll get a refund of <b>{inr(props.refundAmount)}</b> ({props.refundPercent}%).
              </>
            ) : (
              <>No refund applies to this cancellation.</>
            )}
          </div>
          <div className="mt-1 text-xs text-stone-500">{props.cancelPolicy}</div>
          <button
            disabled={busy}
            onClick={() => submit({ action: "cancel" }, "Your booking is cancelled")}
            className="btn mt-4 w-full bg-red-700 py-3 text-white hover:bg-red-800"
          >
            {busy ? "Cancelling…" : "Yes, cancel my booking"}
          </button>
        </div>
      )}

      {error && <div className="mt-3 text-sm text-red-700">{error}</div>}
    </div>
  );
}
