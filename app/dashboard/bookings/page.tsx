// app/dashboard/bookings/page.tsx
import { connection } from "next/server";
import { inr, prettyDate, prettySlot, todayIST } from "@/lib/dates";
import { manageLink } from "@/lib/notify";
import { getOperatorContext } from "@/lib/operator";
import { getBookings } from "@/lib/queries";
import { BookingsTable, type BookingView } from "./BookingsTable";

export default async function BookingsPage() {
  await connection();
  const { current } = await getOperatorContext();
  if (!current) return null;

  const today = todayIST();
  const bookings = await getBookings(current.id);
  const rows: BookingView[] = bookings.map((b) => ({
    id: b.id,
    date: b.date,
    dateLabel: b.date === today ? "Today" : prettyDate(b.date),
    slotLabel: prettySlot(b.slot),
    activityName: b.activity.name,
    activityType: b.activity.type,
    customerName: b.customer?.name ?? "Unknown",
    customerPhone: b.customer?.phone ?? "",
    groupSize: b.group_size,
    ages: b.ages ?? [],
    amountLabel: inr(b.total_amount),
    payment: b.payment_status,
    status: b.status,
    manageUrl: manageLink(b.link_token),
    isPast: b.date < today,
  }));

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-navy">Bookings</h1>
        <p className="mt-1 text-sm text-stone-600">Everything booked by Bookie and your team.</p>
      </div>
      <BookingsTable rows={rows} />
    </div>
  );
}
