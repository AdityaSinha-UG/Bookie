// app/dashboard/page.tsx
// "Today": key numbers, the weekend's schedule, what needs the operator, demo tools.
import { connection } from "next/server";
import Link from "next/link";
import { PaymentBadge } from "@/components/badges";
import {
  addDays,
  inr,
  prettyDate,
  prettySlot,
  timeAgo,
  todayIST,
  weekendIST,
} from "@/lib/dates";
import { getOperatorContext } from "@/lib/operator";
import { getBookings, getInbox } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { LiveFeed } from "@/components/Live";
import { getTheme } from "@/lib/themeStore";
import { customerScope } from "@/lib/scope";
import { DemoButtons } from "./DemoButtons";
import { AddCustomer } from "@/components/AddCustomer";

const TASK_LABEL = {
  approval: "Approval",
  flagged: "Chat",
  weather: "Weather",
} as const;

export default async function DashboardHome() {
  await connection();
  const { current } = await getOperatorContext();
  if (!current) return null;
  const theme = await getTheme(current.id);

  const today = todayIST();
  const { sat, sun } = weekendIST();
  const from = today < sat ? today : sat;

  const weekEnd = addDays(today, 6);
  const [bookings, inbox, missed, customers, week] = await Promise.all([
    getBookings(current.id, { from, to: sun }),
    getInbox(current.id),
    supabase()
      .from("missed_calls")
      .select("id", { count: "exact", head: true })
      .eq("operator_id", current.id)
      .gte("created_at", `${today}T00:00:00+05:30`),
    supabase()
      .from("customers")
      .select("id, phone, name")
      .order("created_at", { ascending: true }),
    getBookings(current.id, {
      from: addDays(today, -30),
      to: addDays(weekEnd > sun ? weekEnd : sun, 30),
    }),
  ]);

  // Chart data: bookings and guests per activity, last 30 days + upcoming
  const weekLive = week.filter((b) => b.status !== "cancelled");
  const byActivity = new Map<
    string,
    { name: string; bookings: number; guests: number }
  >();
  for (const b of weekLive) {
    const row = byActivity.get(b.activity.id) ?? {
      name: b.activity.name.replace(/\s*\(.*\)$/, ""),
      bookings: 0,
      guests: 0,
    };
    row.bookings += 1;
    row.guests += b.group_size;
    byActivity.set(b.activity.id, row);
  }
  const chartRows = [...byActivity.values()]
    .sort((a, b) => b.guests - a.guests)
    .slice(0, 7);
  const maxGuests = Math.max(4, ...chartRows.map((c) => c.guests));
  const pay = { paid: 0, partial: 0, pending: 0 };
  for (const b of weekLive)
    if (b.payment_status in pay)
      pay[b.payment_status as keyof typeof pay] += b.total_amount;
  const payTotal = pay.paid + pay.partial + pay.pending || 1;
  const paidPct = Math.round((pay.paid / payTotal) * 100);
  const partialPct = Math.round((pay.partial / payTotal) * 100);

  const live = bookings.filter((b) => b.status !== "cancelled");
  const todays = live.filter((b) => b.date === today);
  const weekendRevenue = live
    .filter((b) => b.date === sat || b.date === sun)
    .reduce((sum, b) => sum + b.total_amount, 0);
  const openTasks = inbox.filter((t) => t.status === "open");
  const upcoming = live.filter((b) => b.date >= today);

  const stats = [
    {
      label: "Bookings today",
      href: "/dashboard/calendar",
      value: String(todays.length),
      sub: `${todays.reduce((s, b) => s + b.group_size, 0)} guests`,
    },
    {
      label: "Missed calls answered",
      href: "/dashboard/customers",
      value: String(missed.count ?? 0),
      sub: "by Bookie, today",
    },
    {
      label: "Waiting for you",
      href: "/dashboard/inbox",
      value: String(openTasks.length),
      sub: "in the inbox",
      warn: openTasks.length > 0,
    },
    {
      label: "Weekend revenue",
      href: "/dashboard/bookings",
      value: inr(weekendRevenue),
      sub: `${prettyDate(sat)} and ${prettyDate(sun)}`,
    },
  ];

  const scope = await customerScope(current.id);
  const allCustomers = customers.data ?? [];
  const mineOnly = allCustomers.filter((c) => scope.mine.has(c.id));
  const myCustomers = (
    mineOnly.length ? mineOnly : allCustomers.filter((c) => scope.canSee(c.id))
  ).map(({ phone, name }) => ({ phone, name }));

  const hourIST = Number(
    new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Kolkata",
    }).format(new Date()),
  );
  const greeting =
    hourIST < 5
      ? "Up late"
      : hourIST < 12
        ? "Good morning"
        : hourIST < 17
          ? "Good afternoon"
          : "Good evening";

  // group the schedule by day
  const days = [...new Set(upcoming.map((b) => b.date))];

  return (
    <div>
      <div className="fade-up flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">
            {prettyDate(today)} · {current.city}
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-navy sm:text-[28px]">
            {greeting}, {theme.name || current.company_name} 👋
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AddCustomer className="btn-outline" />
          {openTasks.length > 0 ? (
            <Link
              href="/dashboard/inbox"
              className="lift inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              {openTasks.length}{" "}
              {openTasks.length === 1 ? "thing needs" : "things need"} you
            </Link>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-green-50 px-4 py-2 text-sm font-medium text-green-800">
              ✓ All caught up
            </span>
          )}
        </div>
      </div>

      {/* Numbers */}
      <dl className="stagger mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Link
            href={s.href}
            key={s.label}
            className={`lift relative block rounded-xl p-4 sm:p-5 shadow-[0_10px_25px_-15px_rgba(24,38,79,0.5)] ${i === 0 ? "bg-navy text-white" : "bg-white"}`}
          >
            <span
              className={`absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full ${i === 0 ? "bg-white text-navy" : "bg-brand-light text-brand"}`}
            >
              <StatIcon i={i} />
            </span>
            <dt
              className={`pr-9 text-[13px] ${i === 0 ? "text-white/70" : "text-stone-500"}`}
            >
              {s.label}
            </dt>
            <dd
              className={`mt-2 text-[24px] font-semibold leading-none sm:text-[30px] tracking-tight ${s.warn && i !== 0 ? "text-brand-dark" : ""}`}
            >
              {s.value}
            </dd>
            <dd
              className={`mt-2 text-xs ${i === 0 ? "text-white/60" : "text-stone-400"}`}
            >
              {s.sub}
            </dd>
          </Link>
        ))}
      </dl>

      {/* Charts */}
      <div className="fade-up mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              Bookings by activity{" "}
              <span className="font-normal text-stone-400">
                · last 30 days + upcoming
              </span>
            </h2>
            <div className="flex gap-4 text-xs text-stone-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-navy" /> Bookings
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand" /> Guests
              </span>
            </div>
          </div>
          {chartRows.length === 0 ? (
            <p className="py-16 text-center text-sm text-stone-400">
              No bookings yet.
            </p>
          ) : (
            <>
              <div className="relative mt-6 flex h-44 items-end gap-3 border-b border-stone-200">
                {[0.25, 0.5, 0.75, 1].map((f) => (
                  <div
                    key={f}
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-stone-100"
                    style={{ bottom: `${f * 100}%` }}
                  />
                ))}
                {chartRows.map((c) => (
                  <div
                    key={c.name}
                    className="relative flex h-full flex-1 items-end justify-center gap-1"
                  >
                    <div
                      className="grow-up relative w-1/3 max-w-6 rounded-t bg-navy"
                      style={{
                        height: `${(c.bookings / maxGuests) * 100}%`,
                        minHeight: 4,
                      }}
                    >
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-stone-500">
                        {c.bookings}
                      </span>
                    </div>
                    <div
                      className="grow-up relative w-1/3 max-w-6 rounded-t bg-brand"
                      style={{
                        height: `${(c.guests / maxGuests) * 100}%`,
                        minHeight: 4,
                      }}
                    >
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-stone-500">
                        {c.guests}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-3">
                {chartRows.map((c) => (
                  <div
                    key={c.name}
                    className="line-clamp-2 flex-1 text-center text-[11px] leading-tight text-stone-500"
                  >
                    {c.name}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="panel flex flex-col items-center p-5">
          <h2 className="self-start text-sm font-semibold">
            Payments{" "}
            <span className="font-normal text-stone-400">· same period</span>
          </h2>
          <div
            className="relative mt-4 h-36 w-36 rounded-full"
            style={{
              background: `conic-gradient(var(--color-navy) 0 ${paidPct}%, var(--color-brand) ${paidPct}% ${paidPct + partialPct}%, #e7e5e4 ${paidPct + partialPct}% 100%)`,
            }}
          >
            <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-white">
              <span className="text-2xl font-semibold">{paidPct}%</span>
              <span className="text-[11px] text-stone-400">fully paid</span>
            </div>
          </div>
          <ul className="mt-4 w-full space-y-1.5 text-[13px]">
            <li className="flex justify-between border-b border-stone-100 pb-1.5">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-navy" />
                Paid
              </span>
              <b>{inr(pay.paid)}</b>
            </li>
            <li className="flex justify-between border-b border-stone-100 pb-1.5">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                Partial
              </span>
              <b>{inr(pay.partial)}</b>
            </li>
            <li className="flex justify-between">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
                Pending
              </span>
              <b>{inr(pay.pending)}</b>
            </li>
          </ul>
          <Link
            href="/dashboard/bookings"
            className="mt-4 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark"
          >
            View bookings
          </Link>
        </section>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Schedule */}
        <section className="panel min-w-0">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
            <h2 className="text-sm font-semibold">Schedule</h2>
            <Link
              href="/dashboard/calendar"
              className="text-sm text-stone-500 hover:text-ink"
            >
              Calendar
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-stone-500">
              No bookings for the rest of the weekend yet.
            </p>
          ) : (
            days.map((d) => (
              <div key={d}>
                <div className="bg-stone-50 px-4 py-1.5 text-xs font-medium text-stone-500">
                  {d === today ? `Today, ${prettyDate(d)}` : prettyDate(d)}
                </div>
                <ul className="text-sm">
                  {upcoming
                    .filter((b) => b.date === d)
                    .map((b) => (
                      <li
                        key={b.id}
                        className="flex items-center gap-3 border-t border-stone-100 px-4 py-2.5 transition hover:bg-stone-50/70"
                      >
                        <span className="w-[68px] shrink-0 whitespace-nowrap font-mono text-[12.5px] text-stone-600 sm:w-24">
                          {prettySlot(b.slot)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">
                            {b.activity.name}
                          </span>
                          <span className="block truncate text-xs text-stone-500">
                            {b.customer?.name ?? `+${b.customer?.phone}`},{" "}
                            {b.group_size}{" "}
                            {b.group_size > 1 ? "people" : "person"}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-medium">
                            {inr(b.total_amount)}
                          </span>
                          <PaymentBadge status={b.payment_status} />
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <div className="space-y-5">
          <LiveFeed />
          {/* Needs you */}
          <section className="panel">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <h2 className="text-sm font-semibold">Needs you</h2>
              <Link
                href="/dashboard/inbox"
                className="text-sm text-stone-500 hover:text-ink"
              >
                Inbox
              </Link>
            </div>
            {openTasks.length === 0 ? (
              <p className="px-4 py-6 text-sm text-stone-500">
                Nothing right now. Bookie is handling every chat.
              </p>
            ) : (
              <ul>
                {openTasks.slice(0, 5).map((t) => (
                  <li
                    key={t.id}
                    className="border-t border-stone-100 first:border-0"
                  >
                    <Link
                      href="/dashboard/inbox"
                      className="block px-4 py-2.5 hover:bg-stone-50"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-xs text-stone-500">
                        <span
                          className={
                            t.type === "flagged"
                              ? "font-medium text-red-700"
                              : "font-medium text-stone-700"
                          }
                        >
                          {TASK_LABEL[t.type]}
                        </span>
                        <span>{timeAgo(t.created_at)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-sm">{t.title}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <DemoButtons customers={myCustomers} />
        </div>
      </div>
    </div>
  );
}

function StatIcon({ i }: { i: number }) {
  const paths = [
    <path key="a" d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
    <path
      key="b"
      d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"
    />,
    <path key="c" d="M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5" />,
    <path key="d" d="M7 4h10M7 8h10M7 4c4 0 6 2 6 4s-2 4-6 4l7 8" />,
  ];
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[i]}
    </svg>
  );
}
