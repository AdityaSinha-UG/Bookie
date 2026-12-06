// app/dashboard/bookings/BookingsTable.tsx
"use client";

import { useMemo, useState } from "react";
import { PaymentBadge, StatusBadge } from "@/components/badges";
import type { PaymentStatus } from "@/lib/supabase";
import { PolishBox } from "@/components/PolishBox";
import { readJson } from "@/lib/readJson";

export type BookingView = {
  id: string;
  date: string;
  dateLabel: string;
  slotLabel: string;
  activityName: string;
  activityType: string;
  customerName: string;
  customerPhone: string;
  groupSize: number;
  ages: number[];
  amountLabel: string;
  payment: PaymentStatus;
  status: "confirmed" | "rescheduled" | "cancelled";
  manageUrl: string;
  isPast: boolean;
};

const FILTERS: { key: "upcoming" | "all" | PaymentStatus; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "all", label: "All" },
  { key: "paid", label: "Paid" },
  { key: "partial", label: "Partial" },
  { key: "pending", label: "Pending" },
  { key: "refunded", label: "Refunded" },
];

export function BookingsTable({ rows }: { rows: BookingView[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("upcoming");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [msgFor, setMsgFor] = useState<BookingView | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "upcoming" && r.isPast) return false;
      if (filter !== "upcoming" && filter !== "all" && r.payment !== filter) return false;
      if (!q) return true;
      return [r.customerName, r.customerPhone, r.activityName].some((s) => s.toLowerCase().includes(q));
    });
  }, [rows, filter, query]);

  return (
    <div className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 p-4">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded px-2.5 py-1 text-[13px] ${filter === f.key ? "bg-navy text-white" : "text-stone-600 hover:bg-stone-100"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, phone, activity…"
          className="input sm:w-64"
        />
      </div>

      {/* Phones: one card per booking */}
      <ul className="divide-y divide-stone-100 md:hidden">
        {shown.map((r) => (
          <li key={r.id} className={`fade-up px-4 py-3.5 ${r.status === "cancelled" ? "opacity-60" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-stone-500">
                  {r.dateLabel} · {r.slotLabel}
                </div>
                <div className="mt-0.5 font-medium leading-snug">{r.activityName}</div>
                <div className="mt-0.5 text-[13px] text-stone-600">
                  {r.customerName} · {r.groupSize} {r.groupSize > 1 ? "people" : "person"}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-semibold">{r.amountLabel}</div>
                <div className="mt-1 flex flex-col items-end gap-1">
                  <PaymentBadge status={r.payment} />
                  <StatusBadge status={r.status} />
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setMsgFor(r)} className="btn-outline py-2.5">
                Message
              </button>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(r.manageUrl);
                  setCopied(r.id);
                  setTimeout(() => setCopied(null), 1500);
                }}
                className="btn-outline py-2.5"
              >
                {copied === r.id ? "Copied ✓" : "Copy link"}
              </button>
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="px-4 py-12 text-center text-sm text-stone-500">No bookings match.</li>}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-stone-200 text-[13px] text-stone-500">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Activity</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Group</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {shown.map((r) => (
              <tr key={r.id} className={r.status === "cancelled" ? "opacity-60" : ""}>
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="font-medium">{r.dateLabel}</div>
                  <div className="text-xs text-stone-500">{r.slotLabel}</div>
                </td>
                <td className="px-4 py-3">
                  {r.activityName}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{r.customerName}</div>
                  <div className="font-mono text-xs text-stone-500">+{r.customerPhone}</div>
                </td>
                <td className="px-4 py-3">
                  <div>{r.groupSize}</div>
                  <div className="text-xs text-stone-400">ages {r.ages.join(", ") || "—"}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-medium">{r.amountLabel}</td>
                <td className="px-4 py-3">
                  <PaymentBadge status={r.payment} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <button onClick={() => setMsgFor(r)} className="mr-3 text-xs font-medium text-brand-dark underline underline-offset-4">
                    Message
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(r.manageUrl);
                      setCopied(r.id);
                      setTimeout(() => setCopied(null), 1500);
                    }}
                    className="text-xs text-stone-500 underline underline-offset-4 hover:text-ink"
                    title={r.manageUrl}
                  >
                    {copied === r.id ? "Copied ✓" : "Copy link"}
                  </button>
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-stone-500">
                  No bookings match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-stone-100 px-4 py-3 text-xs text-stone-400">
        Showing {shown.length} of {rows.length} bookings
      </div>
      {msgFor && <MessageDialog booking={msgFor} onClose={() => setMsgFor(null)} />}
    </div>
  );
}

function MessageDialog({ booking, onClose }: { booking: BookingView; onClose: () => void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  async function send() {
    setSending(true);
    setResult(null);
    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: booking.id, text }),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't send");
      if (json.whatsapp?.sent) {
        setResult({ kind: "ok", text: "Sent on WhatsApp." });
        setText("");
      } else setResult({ kind: "warn", text: `Saved in the chat, but WhatsApp not sent: ${json.whatsapp?.error}` });
    } catch (e) {
      setResult({ kind: "error", text: e instanceof Error ? e.message : "Couldn't send" });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={onClose}>
      <div className="sheet-up pb-safe max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">Message {booking.customerName}</h3>
            <p className="text-sm text-stone-500">
              {booking.activityName}, {booking.dateLabel} at {booking.slotLabel}
            </p>
          </div>
          <button onClick={onClose} className="text-sm text-stone-500 hover:text-ink">
            Close
          </button>
        </div>
        <div className="mt-4">
          <PolishBox value={text} onChange={setText} target={{ booking_id: booking.id, purpose: "message" }} rows={4} placeholder="e.g. river level high, 7am slot moved to 10am, same price" />
        </div>
        {result && (
          <p className={`mt-3 text-sm ${result.kind === "ok" ? "text-green-700" : result.kind === "warn" ? "text-amber-700" : "text-red-700"}`}>{result.text}</p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button onClick={send} disabled={sending || !text.trim()} className="btn-primary">
            {sending ? "Sending…" : "Send on WhatsApp"}
          </button>
        </div>
        <p className="mt-3 text-xs text-stone-400">Sent from your company name to +{booking.customerPhone}. Bookie keeps handling their replies.</p>
      </div>
    </div>
  );
}
