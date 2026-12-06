// app/dashboard/calendar/CalendarClient.tsx
// Loads FullCalendar in the browser only (it depends on the browser's clock/timezone, so SSR would mismatch).
"use client";

import dynamic from "next/dynamic";
import type { CalendarBooking } from "./BookingCalendar";

const BookingCalendar = dynamic(() => import("./BookingCalendar").then((m) => m.BookingCalendar), {
  ssr: false,
  loading: () => <div className="panel h-[760px]" />,
});

export function CalendarClient(props: { bookings: CalendarBooking[]; initialDate: string }) {
  return <BookingCalendar {...props} />;
}
