// app/dashboard/calendar/page.tsx
import { connection } from "next/server";
import { TYPE_LABEL } from "@/components/badges";
import { addDays, inr, prettyDate, prettySlot, todayIST } from "@/lib/dates";
import { manageLink } from "@/lib/notify";
import { getOperatorContext } from "@/lib/operator";
import { getBookings } from "@/lib/queries";
import type { CalendarBooking } from "./BookingCalendar";
import { CalendarClient } from "./CalendarClient";

function endTime(date: string, slot: string, mins: number) {
  const [h, m] = slot.split(":").map(Number);
  const total = Math.min(h * 60 + m + Math.min(mins, 240), 23 * 60 + 59); // cap long activities (camping) so they fit the day
  return `${date}T${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export default async function CalendarPage() {
  await connection();
  const { current } = await getOperatorContext();
  if (!current) return null;

  const today = todayIST();
  const bookings = await getBookings(current.id, { from: addDays(today, -60), to: addDays(today, 90) });

  const events: CalendarBooking[] = bookings.map((b) => ({
    id: b.id,
    title: `${b.customer?.name ?? "Guest"} ×${b.group_size}`,
    start: `${b.date}T${b.slot}`,
    end: endTime(b.date, b.slot, b.activity.duration_mins),
    emoji: TYPE_LABEL[b.activity.type] ?? "Activity",
    activityName: b.activity.name,
    location: b.activity.location_name ?? "—",
    customerName: b.customer?.name ?? "Guest",
    customerPhone: b.customer?.phone ?? "",
    groupSize: b.group_size,
    ages: b.ages ?? [],
    amountLabel: inr(b.total_amount),
    payment: b.payment_status,
    status: b.status,
    whenLabel: `${prettyDate(b.date)} · ${prettySlot(b.slot)}`,
    manageUrl: manageLink(b.link_token),
  }));

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-navy">Calendar</h1>
        <p className="mt-1 text-sm text-stone-600">Click a booking for details and the customer&apos;s link.</p>
      </div>
      <CalendarClient bookings={events} initialDate={today} />
    </div>
  );
}
