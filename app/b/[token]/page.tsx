// app/b/[token]/page.tsx
// Customer's one-click manage page (opened from WhatsApp). Mobile first.
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { TYPE_LABEL } from "@/components/badges";
import { getActivity, getRescheduleOptions, hasOpenWeatherAlert } from "@/lib/bookingOps";
import { inr, prettyDate, prettySlot } from "@/lib/dates";
import { cancelQuote, rescheduleQuote } from "@/lib/rules";
import { supabase, type Booking } from "@/lib/supabase";
import { ManageActions } from "./ManageActions";

export default async function ManagePage({ params }: PageProps<"/b/[token]">) {
  await connection();
  const { token } = await params;
  const { data } = await supabase()
    .from("bookings")
    .select("*, customer:customers(name), activity:activities(operator:operators(company_name, phone))")
    .eq("link_token", token)
    .maybeSingle();
  if (!data) notFound();
  const booking = data as Booking & {
    customer: { name: string | null } | null;
    activity: { operator: { company_name: string; phone: string | null } | null } | null;
  };
  const activity = await getActivity(booking.activity_id);
  if (!activity) notFound();

  const weather = await hasOpenWeatherAlert(booking.id);
  const resQuote = rescheduleQuote(activity.rules, booking.date, booking.slot);
  const canQuote = cancelQuote(activity.rules, booking.date, booking.slot, booking.total_amount, booking.payment_status);
  const options = booking.status === "cancelled" ? [] : await getRescheduleOptions(booking, activity);
  const operator = booking.activity?.operator;

  return (
    <main className="min-h-screen bg-stone-50">
      <div className="mx-auto max-w-md px-4 pb-16 pt-6">
        <div className="mb-5 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-ink">
            Bookie<span className="text-brand">.</span>
          </span>
          <span className="text-xs text-stone-500">{operator?.company_name}</span>
        </div>

        {weather && booking.status !== "cancelled" && (
          <div className="mb-4 rounded-md border-l-4 border-sky-600 bg-white p-3 text-sm text-stone-800">
            <b>Weather alert:</b> conditions look unsafe for your slot. Moving it is <b>free</b>.
          </div>
        )}

        <div className="panel p-5">
          <div>
            <div className="eyebrow">{TYPE_LABEL[activity.type] ?? "Activity"} booking</div>
            <div className="mt-1 min-w-0">
              <h1 className="font-semibold leading-snug">{activity.name}</h1>
              <div className="text-sm text-stone-500">{activity.location_name}</div>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-stone-200 bg-stone-200 text-sm">
            <div className="bg-white p-3">
              <dt className="text-xs text-stone-500">Date</dt>
              <dd className="font-semibold">{prettyDate(booking.date)}</dd>
            </div>
            <div className="bg-white p-3">
              <dt className="text-xs text-stone-500">Time</dt>
              <dd className="font-semibold">{prettySlot(booking.slot)}</dd>
            </div>
            <div className="bg-white p-3">
              <dt className="text-xs text-stone-500">Guests</dt>
              <dd className="font-semibold">{booking.group_size}</dd>
            </div>
            <div className="bg-white p-3">
              <dt className="text-xs text-stone-500">Total</dt>
              <dd className="font-semibold">
                {inr(booking.total_amount)} <span className="text-xs font-medium capitalize text-stone-500">· {booking.payment_status}</span>
              </dd>
            </div>
          </dl>
          <div className="mt-4 text-xs text-stone-500">
            Booked by {booking.customer?.name ?? "you"} · Status:{" "}
            <span className={`font-semibold capitalize ${booking.status === "cancelled" ? "text-red-600" : "text-emerald-600"}`}>{booking.status}</span>
          </div>
        </div>

        <ManageActions
          token={token}
          bookingDate={booking.date}
          cancelled={booking.status === "cancelled"}
          options={options.map((o) => ({ ...o, label: prettyDate(o.date), slotLabels: o.slots.map(prettySlot) }))}
          rescheduleFee={weather ? 0 : resQuote.fee}
          reschedulePolicy={weather ? "Free because of the weather alert." : resQuote.policy}
          refundAmount={canQuote.refund_amount}
          refundPercent={canQuote.refund_percent}
          cancelPolicy={canQuote.policy}
        />

        {operator?.phone && (
          <p className="mt-8 text-center text-xs text-stone-400">
            Need help? WhatsApp {operator.company_name} at +{operator.phone}
          </p>
        )}
      </div>
    </main>
  );
}
