// app/api/weather/check/route.ts
// POST { force?: boolean } -> check the forecast for every booking in the next 72h.
// For each booking over the operator's wind/rain limits: create a "weather" inbox task
// and WhatsApp the customer their one-click reschedule link.
// force = true pretends the weather is bad (demo on a sunny day).
import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { getActivity } from "@/lib/bookingOps";
import { addDays, prettyDate, prettySlot, todayIST } from "@/lib/dates";
import { manageLink, notifyCustomer } from "@/lib/notify";
import { hoursUntil, weatherBreach } from "@/lib/rules";
import { getOperatorContext } from "@/lib/operator";
import { supabase, type Booking } from "@/lib/supabase";
import { getForecast, worstDuring } from "@/lib/weather";

type Row = Booking & { customer: { id: string; name: string | null } | null };

async function handlePOST(req: NextRequest) {
  const { force } = (await req.json().catch(() => ({}))) as { force?: boolean };
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  const db = supabase();
  const today = todayIST();

  const { data } = await db
    .from("bookings")
    .select("*, customer:customers(id, name), activity:activities!inner(operator_id)")
    .eq("activity.operator_id", current.id)
    .gte("date", today)
    .lte("date", addDays(today, 3))
    .neq("status", "cancelled");
  const bookings = ((data ?? []) as Row[]).filter((b) => {
    const h = hoursUntil(b.date, b.slot);
    return h > 0 && h <= 72;
  });

  const alerts: { booking_id: string; customer: string | null; activity: string; reasons: string[]; whatsapp_sent: boolean }[] = [];
  const errors: string[] = [];
  let checked = 0;

  for (const b of bookings) {
    const activity = await getActivity(b.activity_id);
    if (!activity || activity.lat == null || activity.lng == null) continue;
    const rules = activity.rules;
    if (rules?.max_wind_kmh == null && rules?.max_rain_mm == null) continue;

    let wind: number;
    let rain: number;
    if (force) {
      // Demo mode: invent weather just over the limits
      wind = (rules?.max_wind_kmh ?? 30) + 12;
      rain = rules?.max_rain_mm != null ? Number(rules.max_rain_mm) + 3 : 0;
    } else {
      try {
        const forecast = await getForecast(activity.lat, activity.lng);
        const worst = worstDuring(forecast, b.date, b.slot, Math.ceil(activity.duration_mins / 60));
        if (!worst.found) continue;
        wind = worst.wind;
        rain = worst.rain;
      } catch (err) {
        errors.push(`${activity.name}: ${err instanceof Error ? err.message : "forecast failed"}`);
        continue;
      }
    }
    checked++;

    const breach = weatherBreach(rules, wind, rain);
    if (!breach.breach) continue;

    // Don't alert twice for the same booking
    const { count } = await db
      .from("inbox_tasks")
      .select("id", { count: "exact", head: true })
      .eq("booking_id", b.id)
      .eq("type", "weather")
      .eq("status", "open");
    if (count) continue;

    const when = `${prettyDate(b.date)} ${prettySlot(b.slot)}`;
    await db.from("inbox_tasks").insert({
      operator_id: activity.operator_id,
      customer_id: b.customer_id,
      booking_id: b.id,
      type: "weather",
      title: `Bad weather forecast: ${activity.name}, ${when}`,
      details: `Forecast ${breach.reasons.join(" and ")}${force ? " (demo: forced bad weather)" : ""}. ${b.customer?.name ?? "The customer"} was sent the reschedule link.`,
    });

    const firstName = b.customer?.name?.split(" ")[0] ?? "there";
    const text =
      `Hi ${firstName} ⛅ Heads-up about your *${activity.name}* on ${when}: the forecast shows ${breach.reasons.join(" and ")}, ` +
      `which is above the operator's safety limit.\n\nYou can move it to another day for free here 👇\n${manageLink(b.link_token)}`;
    const wa = await notifyCustomer(b.customer_id, text, "assistant");
    alerts.push({ booking_id: b.id, customer: b.customer?.name ?? null, activity: activity.name, reasons: breach.reasons, whatsapp_sent: wa.sent });
  }

  return NextResponse.json({ ok: true, forced: !!force, bookings_in_window: bookings.length, checked, alerts, errors });
}

export const POST = withErrors(handlePOST);
