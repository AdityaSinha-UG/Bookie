// app/dashboard/inbox/page.tsx
// Operator inbox: discount approvals, flagged chats, weather alerts. List on the left, detail on the right.
// Polls every 3 seconds so new items show up during the demo.
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { InboxItem } from "@/lib/queries";
import { readJson } from "@/lib/readJson";
import { PolishBox } from "@/components/PolishBox";

type Toast = { kind: "ok" | "warn" | "error"; text: string } | null;

const TYPE_LABEL = { approval: "Approval", flagged: "Chat with customer", weather: "Weather" } as const;

export default function InboxPage() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [tab, setTab] = useState<"open" | "done">("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<Toast>(null);
  const [error, setError] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/inbox", { cache: "no-store" });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Failed to load inbox");
      setItems(json.items);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load inbox");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, then poll
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  function showToast(t: Toast) {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }

  async function act(id: string, path: string, body?: object, okText = "Done") {
    setBusy(id + path);
    try {
      const res = await fetch(`/api/inbox/${id}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Failed");
      if (json.whatsapp && !json.whatsapp.sent) showToast({ kind: "warn", text: `${okText}. Saved, but WhatsApp not sent: ${json.whatsapp.error}` });
      else showToast({ kind: "ok", text: `${okText}${json.whatsapp?.sent ? ". Sent on WhatsApp." : "."}` });
      await load();
      return true;
    } catch (e) {
      showToast({ kind: "error", text: e instanceof Error ? e.message : "Failed" });
      return false;
    } finally {
      setBusy(null);
    }
  }

  const open = (items ?? []).filter((i) => i.status === "open");
  const done = (items ?? []).filter((i) => i.status !== "open");
  const list = tab === "open" ? open : done;
  const selected = list.find((i) => i.id === selectedId) ?? list[0] ?? null;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-navy">Inbox</h1>
        <span className="text-xs text-stone-400">Updates every few seconds</span>
      </div>
      <p className="mt-1 text-sm text-stone-600">What Bookie needs a person for. Your answer goes straight to the customer on WhatsApp.</p>

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

      <div className="panel mt-5 grid min-h-[560px] grid-cols-[minmax(0,1fr)] md:grid-cols-[320px_minmax(0,1fr)]">
        {/* List */}
        <div className="border-b border-stone-200 md:border-b-0 md:border-r">
          <div className="flex border-b border-stone-200 text-sm">
            {(["open", "done"] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setSelectedId(null);
                }}
                className={`-mb-px flex-1 border-b-2 py-2.5 ${tab === t ? "border-brand font-medium" : "border-transparent text-stone-500 hover:text-ink"}`}
              >
                {t === "open" ? "Open" : "Done"} <span className="text-stone-400">{t === "open" ? open.length : done.length}</span>
              </button>
            ))}
          </div>
          {items === null ? (
            <p className="p-4 text-sm text-stone-500">Loading…</p>
          ) : list.length === 0 ? (
            <p className="p-4 text-sm text-stone-500">{tab === "open" ? "Nothing waiting. Bookie is handling every chat." : "Nothing handled yet."}</p>
          ) : (
            <ul>
              {list.map((item) => (
                <li key={item.id}>
                  <button
                    onClick={() => setSelectedId(item.id)}
                    className={`block w-full border-b border-l-2 border-b-stone-100 px-4 py-3 text-left ${
                      selected?.id === item.id ? "border-l-brand bg-stone-50" : "border-l-transparent hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className={item.type === "flagged" ? "font-medium text-red-700" : "font-medium text-stone-600"}>{TYPE_LABEL[item.type]}</span>
                      <span className="text-stone-400">{ago(item.created_at)}</span>
                    </div>
                    <div className="mt-0.5 truncate text-sm font-medium">{item.title}</div>
                    <div className="truncate text-xs text-stone-500">{item.customer?.name ?? `+${item.customer?.phone}`}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Detail */}
        <div className="min-w-0 p-5">
          {!selected ? (
            <p className="text-sm text-stone-500">Select an item.</p>
          ) : (
            <Detail
              item={selected}
              busy={busy}
              draft={drafts[selected.id] ?? ""}
              setDraft={(v) => setDrafts((d) => ({ ...d, [selected.id]: v }))}
              act={act}
            />
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-md px-4 py-2.5 text-sm shadow-lg ${
            toast.kind === "ok" ? "bg-stone-900 text-white" : toast.kind === "warn" ? "bg-amber-100 text-amber-950" : "bg-red-700 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function Detail({
  item,
  busy,
  draft,
  setDraft,
  act,
}: {
  item: InboxItem;
  busy: string | null;
  draft: string;
  setDraft: (v: string) => void;
  act: (id: string, path: string, body?: object, okText?: string) => Promise<boolean>;
}) {
  const isOpen = item.status === "open";
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-stone-500">
            {TYPE_LABEL[item.type]} · {ago(item.created_at)}
            {!isOpen && <span className="ml-2 font-medium capitalize text-stone-700">{item.status}</span>}
          </div>
          <h2 className="mt-1 text-lg font-semibold leading-snug">{item.title}</h2>
          <div className="mt-0.5 text-sm text-stone-600">
            {item.customer?.name ?? "Customer"} <span className="font-mono text-xs text-stone-400">+{item.customer?.phone}</span>
          </div>
        </div>
        {item.customer_id && (
          <Link href={`/dashboard/chats?c=${item.customer_id}`} className="btn-outline shrink-0">
            💬 Open chat
          </Link>
        )}
      </div>

      {item.details && <p className="mt-4 text-sm leading-relaxed text-stone-700">{item.details}</p>}

      {item.booking && (
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 border-y border-stone-200 py-3 text-sm sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-4">
            <dt className="sr-only">Activity</dt>
            <dd className="font-medium">{item.booking.activity?.name}</dd>
          </div>
          <Info k="Date" v={prettyDate(item.booking.date)} />
          <Info k="Time" v={item.booking.slot} />
          <Info k="Guests" v={String(item.booking.group_size)} />
          <Info k="Amount" v={`₹${item.booking.total_amount.toLocaleString("en-IN")}`} />
        </dl>
      )}

      {/* Approval */}
      {item.type === "approval" && isOpen && (
        <div className="mt-5">
          <label className="label" htmlFor="note">
            Note to the customer (optional)
          </label>
          <PolishBox
            id="note"
            value={draft}
            onChange={setDraft}
            target={{ task_id: item.id, purpose: "note" }}
            rows={2}
            placeholder="e.g. ok 10% off, new total 16200, pay at the counter"
          />
          <div className="mt-3 flex gap-2">
            <button disabled={!!busy} onClick={() => act(item.id, "decide", { decision: "approved", note: draft }, "Approved")} className="btn-dark">
              {busy === item.id + "decide" ? "Sending…" : "Approve"}
            </button>
            <button disabled={!!busy} onClick={() => act(item.id, "decide", { decision: "declined", note: draft }, "Declined")} className="btn-outline">
              Decline
            </button>
          </div>
        </div>
      )}
      {item.type === "approval" && !isOpen && item.operator_reply && <p className="mt-4 text-sm text-stone-500">Your note: {item.operator_reply}</p>}

      {/* Flagged chat */}
      {item.type === "flagged" && (
        <div className="mt-5 flex min-h-0 flex-1 flex-col">
          <div className="flex max-h-80 flex-col-reverse overflow-y-auto rounded-md border border-stone-200 bg-stone-50 p-3">
            <div className="space-y-2">
              {(item.conversation ?? []).map((m) => (
                <div key={m.id} className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[80%] whitespace-pre-wrap rounded-md px-3 py-2 text-sm ${
                      m.role === "user" ? "border border-stone-200 bg-white" : m.role === "operator" ? "bg-brand-light" : "bg-stone-200/70"
                    }`}
                  >
                    <div className="mb-0.5 text-[11px] text-stone-500">
                      {m.role === "user" ? item.customer?.name ?? "Customer" : m.role === "operator" ? "You" : "Bookie"} · {clock(m.created_at)}
                    </div>
                    {m.content}
                  </div>
                </div>
              ))}
              {(item.conversation ?? []).length === 0 && <p className="py-6 text-center text-xs text-stone-500">No messages yet.</p>}
            </div>
          </div>
          {isOpen && (
            <form
              className="mt-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                if (await act(item.id, "reply", { message: draft.trim() }, "Message sent")) setDraft("");
              }}
            >
              <PolishBox
                value={draft}
                onChange={setDraft}
                target={{ task_id: item.id, purpose: "message" }}
                rows={2}
                placeholder="Type a quick note, e.g. sorry, slot moved to 10am, no extra charge"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                <span>Sent from your company name. Bookie stays quiet until you hand back.</span>
                <button type="submit" disabled={!!busy || !draft.trim()} className="btn-primary">
                  {busy === item.id + "reply" ? "Sending…" : "Send on WhatsApp"}
                </button>
              </div>
              <div className="mt-2 flex justify-end text-xs">
                <button type="button" disabled={!!busy} onClick={() => act(item.id, "resolve", {}, "Handed back to Bookie")} className="btn-outline py-1 text-xs">
                  Hand back to Bookie
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Weather */}
      {item.type === "weather" && isOpen && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-stone-500">The customer already got a free reschedule link.</span>
          <button disabled={!!busy} onClick={() => act(item.id, "resolve", {}, "Marked as handled")} className="btn-outline">
            Mark handled
          </button>
        </div>
      )}
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
}

function prettyDate(isoDate: string) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}
