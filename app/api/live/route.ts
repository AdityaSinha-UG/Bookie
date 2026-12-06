// app/api/live/route.ts
// GET ?since=ISO -> what happened since then, for the dashboard's live updates (polled every few seconds).
// Returns new customer messages, new inbox items, new bookings and the current mood of active customers.
import { NextRequest, NextResponse } from "next/server";
import { withErrors } from "@/lib/apiErrors";
import { hasV6Columns } from "@/lib/dbUpgrade";
import { getOperatorContext } from "@/lib/operator";
import { countOpenInbox } from "@/lib/queries";
import { customerScope } from "@/lib/scope";
import { supabase } from "@/lib/supabase";

export type LiveEvent = {
  id: string;
  kind: "message" | "approval" | "flagged" | "weather" | "booking" | "vibe";
  title: string;
  text: string;
  at: string;
  href: string;
};

const MEDIA_MARKER = /\[\[(image|audio)\|[^\]]*\]\]\s*/g;

async function handleGET(req: NextRequest) {
  const { current } = await getOperatorContext();
  if (!current) return NextResponse.json({ error: "Please log in again" }, { status: 401 });

  const now = new Date().toISOString();
  const sinceRaw = req.nextUrl.searchParams.get("since");
  const since = sinceRaw && !Number.isNaN(Date.parse(sinceRaw)) ? new Date(sinceRaw).toISOString() : now;
  const db = supabase();
  const moodOn = await hasV6Columns();

  const [openInbox, msgs, tasks, books] = await Promise.all([
    countOpenInbox(current.id),
    db
      .from("conversations")
      .select("id, customer_id, content, created_at, customer:customers(name, phone)")
      .eq("role", "user")
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20),
    db
      .from("inbox_tasks")
      .select("id, type, title, created_at")
      .eq("operator_id", current.id)
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10),
    db
      .from("bookings")
      .select("id, date, slot, group_size, created_at, activity:activities!inner(name, operator_id), customer:customers(name, phone)")
      .eq("activity.operator_id", current.id)
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  type Who = { name: string | null; phone: string } | null;
  const who = (c: Who) => c?.name || c?.phone || "A customer";
  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

  const scope = await customerScope(current.id);
  const events: LiveEvent[] = [];
  for (const m of (msgs.data ?? []).filter((x) => scope.canSee(x.customer_id))) {
    const text = String(m.content).replace(MEDIA_MARKER, "").trim() || "Sent a photo";
    events.push({ id: `m-${m.id}`, kind: "message", title: who(one(m.customer as Who | Who[])), text: text.slice(0, 120), at: m.created_at, href: `/dashboard/chats?c=${m.customer_id}` });
  }
  for (const t of tasks.data ?? []) {
    const kind = t.type === "approval" ? "approval" : t.type === "weather" ? "weather" : "flagged";
    const label = kind === "approval" ? "Needs your approval" : kind === "weather" ? "Weather alert" : "Chat needs you";
    events.push({ id: `t-${t.id}`, kind, title: label, text: t.title, at: t.created_at, href: "/dashboard/inbox" });
  }
  for (const b of books.data ?? []) {
    const act = one(b.activity as { name: string } | { name: string }[]);
    events.push({
      id: `b-${b.id}`,
      kind: "booking",
      title: "New booking",
      text: `${who(one(b.customer as Who | Who[]))} booked ${act?.name ?? "an activity"} for ${b.group_size} on ${b.date} at ${b.slot}`,
      at: b.created_at,
      href: "/dashboard/bookings",
    });
  }
  events.sort((a, b) => a.at.localeCompare(b.at));

  // Current mood of customers who wrote just now, so the browser can spot vibe changes.
  let moods: Record<string, { name: string; vibe: string }> = {};
  if (moodOn) {
    const recent = await db
      .from("conversations")
      .select("customer_id")
      .eq("role", "user")
      .gt("created_at", new Date(Date.now() - 3 * 60_000).toISOString())
      .limit(200);
    const active = [...new Set((recent.data ?? []).map((m) => m.customer_id as string))].filter((id) => scope.canSee(id)).slice(0, 30);
    if (active.length) {
      const { data } = await db.from("customers").select("id, name, phone, vibe").in("id", active);
      moods = Object.fromEntries((data ?? []).map((c) => [c.id, { name: c.name || c.phone, vibe: c.vibe ?? "new" }]));
    }
  }

  // Next poll asks for everything after the newest thing we saw (or now, if nothing new).
  const next = events.length ? events[events.length - 1].at : since;
  return NextResponse.json({ now, next, openInbox, events, moods }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withErrors(handleGET);
