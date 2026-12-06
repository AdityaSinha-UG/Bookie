// app/dashboard/calendar/BookingCalendar.tsx
// FullCalendar (v7) week view of bookings, coloured by payment status.
"use client";

import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";
import { useState } from "react";
import { PAYMENT_COLORS, PaymentBadge, StatusBadge } from "@/components/badges";
import type { BookingStatus, PaymentStatus } from "@/lib/supabase";

export type CalendarBooking = {
  id: string;
  title: string;
  start: string; // ISO local, e.g. 2026-12-05T07:00
  end: string;
  emoji: string;
  activityName: string;
  location: string;
  customerName: string;
  customerPhone: string;
  groupSize: number;
  ages: number[];
  amountLabel: string;
  payment: PaymentStatus;
  status: BookingStatus;
  whenLabel: string;
  manageUrl: string;
};

export function BookingCalendar({ bookings, initialDate }: { bookings: CalendarBooking[]; initialDate: string }) {
  const [selected, setSelected] = useState<CalendarBooking | null>(null);
  const [copied, setCopied] = useState(false);

  const events = bookings.map((b) => {
    const grey = b.status === "cancelled" || b.payment === "refunded";
    const color = grey ? PAYMENT_COLORS.refunded.hex : PAYMENT_COLORS[b.payment].hex;
    return {
      id: b.id,
      title: b.title,
      start: b.start,
      end: b.end,
      color,
      contrastColor: "#ffffff",
      extendedProps: { booking: b },
    };
  });

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-stone-600">
        {(["paid", "partial", "pending", "refunded"] as PaymentStatus[]).map((p) => (
          <span key={p} className="flex items-center gap-1.5 capitalize">
            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: PAYMENT_COLORS[p].hex }} />
            {p === "refunded" ? "Refunded / cancelled" : p}
          </span>
        ))}
      </div>

      <div className="bookie-calendar panel p-3">
        <FullCalendar
          plugins={[timeGridPlugin, dayGridPlugin, classicThemePlugin]}
          initialView={typeof window !== "undefined" && window.innerWidth < 640 ? "timeGridDay" : "timeGridWeek"}
          initialDate={initialDate}
          firstDay={1}
          headerToolbar={{ start: "prev,next today", center: "title", end: "timeGridWeek,timeGridDay,dayGridMonth" }}
          allDaySlot={false}
          slotMinTime="05:00:00"
          slotMaxTime="21:00:00"
          height="auto"
          nowIndicator
          events={events}
          eventClick={(info) => {
            info.jsEvent.preventDefault();
            setSelected(info.event.extendedProps.booking as CalendarBooking);
            setCopied(false);
          }}
        />
      </div>

      {/* Details modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setSelected(null)}>
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-stone-500">{selected.emoji}</div>
                <h3 className="mt-0.5 text-lg font-semibold">{selected.activityName}</h3>
                <div className="text-sm text-stone-500">{selected.whenLabel}</div>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-lg px-2 py-1 text-stone-400 hover:bg-stone-100" aria-label="Close">
                ✕
              </button>
            </div>
            <dl className="mt-5 grid grid-cols-[110px_1fr] gap-y-2 text-sm">
              <dt className="text-stone-500">Customer</dt>
              <dd className="font-medium">{selected.customerName}</dd>
              <dt className="text-stone-500">Phone</dt>
              <dd className="font-mono text-xs leading-5">+{selected.customerPhone}</dd>
              <dt className="text-stone-500">Group</dt>
              <dd>
                {selected.groupSize} {selected.ages.length > 0 && <span className="text-stone-400">(ages {selected.ages.join(", ")})</span>}
              </dd>
              <dt className="text-stone-500">Location</dt>
              <dd>{selected.location}</dd>
              <dt className="text-stone-500">Amount</dt>
              <dd className="font-semibold">{selected.amountLabel}</dd>
              <dt className="text-stone-500">Payment</dt>
              <dd>
                <PaymentBadge status={selected.payment} />
              </dd>
              <dt className="text-stone-500">Status</dt>
              <dd>
                <StatusBadge status={selected.status} />
              </dd>
            </dl>
            <div className="mt-5 border-t border-stone-200 pt-3">
              <div className="eyebrow">Customer link</div>
              <div className="mt-1 flex items-center gap-2">
                <a href={selected.manageUrl} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-[13px] underline underline-offset-4">
                  {selected.manageUrl}
                </a>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(selected.manageUrl);
                    setCopied(true);
                  }}
                  className="btn-outline shrink-0 px-2 py-1 text-xs"
                >
                  {copied ? "Copied ✓" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
