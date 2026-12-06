// app/api/booking/[token]/route.ts
// Actions from the customer's one-click manage page.
// POST { action: "reschedule", date, slot } | { action: "cancel" }
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { cancelBooking, closeWeatherAlerts, getActivity, hasOpenWeatherAlert, rescheduleBooking } from "@/lib/bookingOps";
import { inr, prettyDate, prettySlot } from "@/lib/dates";
import { manageLink, notifyCustomer } from "@/lib/notify";
import { supabase, type Booking } from "@/lib/supabase";

async function handlePOST(req: NextRequest, ctx: RouteContext<"/api/booking/[token]">) {
  const { token } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: string; date?: string; slot?: string };

  const { data } = await supabase().from("bookings").select("*").eq("link_token", token).maybeSingle();
  const booking = data as Booking | null;
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  const activity = await getActivity(booking.activity_id);
  const name = activity?.name ?? "your activity";

  if (body.action === "reschedule") {
    if (!body.date || !body.slot) return NextResponse.json({ error: "Pick a date and slot" }, { status: 400 });
    const weather = await hasOpenWeatherAlert(booking.id);
    const res = await rescheduleBooking(booking, body.date, body.slot, { waiveFee: weather });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    await closeWeatherAlerts(booking.id);
    const b = res.data.booking;
    const feeLine = res.data.fee > 0 ? `\nReschedule fee: ${inr(res.data.fee)} (new total ${inr(b.total_amount)}).` : "\nNo extra charge 🙌";
    const wa = await notifyCustomer(
      booking.customer_id,
      `✅ Done! Your *${name}* is now on *${prettyDate(b.date)} at ${prettySlot(b.slot)}* for ${b.group_size}.${feeLine}\nManage: ${manageLink(b.link_token)}`,
    );
    return NextResponse.json({ ok: true, booking: b, fee: res.data.fee, whatsapp: wa });
  }

  if (body.action === "cancel") {
    const res = await cancelBooking(booking);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    await closeWeatherAlerts(booking.id);
    const refund =
      res.data.refund_amount > 0
        ? `Refund of ${inr(res.data.refund_amount)} (${res.data.refund_percent}%) will reach your account in 5-7 working days.`
        : "No refund applies as per the operator's policy.";
    const wa = await notifyCustomer(booking.customer_id, `Your *${name}* on ${prettyDate(booking.date)} is cancelled. ${refund}\nHope to see you on another adventure soon 🧡`);
    return NextResponse.json({ ok: true, booking: res.data.booking, refund_amount: res.data.refund_amount, whatsapp: wa });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export const POST = withErrors(handlePOST);
