// app/dashboard/chats/ChatsClient.tsx
// Operator's view of every customer chat: read what Bookie said, write in yourself
// (exact words or polished by AI), and pause Bookie when you want to handle it alone.
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PolishBox } from "@/components/PolishBox";
import { readJson } from "@/lib/readJson";

type ChatRow = {
  id: string;
  name: string | null;
  phone: string;
  vibe: string | null;
  paused: boolean;
  needsYou: boolean;
  lead?: boolean;
  last: { role: string; text: string; at: string };
};

type Msg = {
  id: string;
  role: "user" | "assistant" | "operator";
  content: string;
  created_at: string;
  media_url?: string | null;
  media_type?: "image" | "audio" | null;
};

const LABEL = /^👤 \*([^*]+):\*\s*/;

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function initials(c: { name: string | null; phone: string }) {
  return (c.name ?? c.phone.slice(-2))
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function ChatsClient({ companyName }: { companyName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const selected = params.get("c");
  const [chats, setChats] = useState<ChatRow[] | null>(null);
  const [query, setQuery] = useState("");

  const loadList = useCallback(async () => {
    try {
      const res = await fetch("/api/chats", { cache: "no-store" });
      const json = await readJson(res);
      if (res.ok) setChats(json.chats);
    } catch {
      /* try again next tick */
    }
  }, []);

  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!document.hidden) await loadList();
      if (!stop) t = setTimeout(tick, 5000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [loadList]);

  const open = (id: string | null) => router.replace(id ? `/dashboard/chats?c=${id}` : "/dashboard/chats", { scroll: false });
  const q = query.trim().toLowerCase();
  const shown = (chats ?? []).filter((c) => !q || (c.name ?? "").toLowerCase().includes(q) || c.phone.includes(q));
  const current = chats?.find((c) => c.id === selected) ?? null;

  return (
    <div className="panel mt-5 grid h-[calc(100dvh-190px)] min-h-[480px] grid-cols-[minmax(0,1fr)] overflow-hidden md:h-[calc(100dvh-190px)] md:grid-cols-[300px_minmax(0,1fr)]">
      {/* List */}
      <div className={`flex min-h-0 flex-col border-stone-200 md:border-r ${selected ? "hidden md:flex" : "flex"}`}>
        <div className="border-b border-stone-200 p-3">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or phone" className="input" />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {chats === null && <li className="p-6 text-center text-sm text-stone-400">Loading chats…</li>}
          {chats && shown.length === 0 && <li className="p-6 text-center text-sm text-stone-400">No chats yet. When customers message Bookie, they show up here. Use &ldquo;+ Add customer&rdquo; to start one yourself.</li>}
          {shown.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => open(c.id)}
                aria-label={`Open chat ${c.name ?? c.phone}`}
                className={`flex w-full items-center gap-3 border-b border-stone-100 px-3 py-3 text-left transition hover:bg-stone-50 ${c.id === selected ? "bg-brand-light/60" : ""}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{initials(c)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{c.name ?? `+${c.phone}`}</span>
                    <span className="shrink-0 text-[11px] text-stone-400">{when(c.last.at)}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-stone-500">
                      {c.last.role === "assistant" ? "Bookie: " : c.last.role === "operator" ? "You: " : ""}
                      {c.last.text}
                    </span>
                    {c.needsYou && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" title="Needs you" />}
                    {c.paused && <span className="shrink-0 rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">YOU</span>}
                    {c.lead && <span className="shrink-0 rounded bg-sky-50 px-1.5 text-[10px] font-semibold text-sky-800">LEAD</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Conversation */}
      <div className={`min-h-0 flex-col ${selected ? "flex" : "hidden md:flex"}`}>
        {selected ? (
          <Thread key={selected} id={selected} row={current} companyName={companyName} onBack={() => open(null)} onChanged={loadList} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-stone-500">
            <span className="mb-3 text-4xl">💬</span>
            Pick a chat to read it and write to the customer yourself.
          </div>
        )}
      </div>
    </div>
  );
}

function Thread({
  id,
  row,
  companyName,
  onBack,
  onChanged,
}: {
  id: string;
  row: ChatRow | null;
  companyName: string;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [customer, setCustomer] = useState<{ name: string | null; phone: string } | null>(row ? { name: row.name, phone: row.phone } : null);
  const [mode, setMode] = useState<"bot" | "human">(row?.paused ? "human" : "bot");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/chats/${id}`, { cache: "no-store" });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't load the chat");
      setMessages(json.messages);
      setCustomer(json.customer);
      setMode(json.mode);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load the chat");
    }
  }, [id]);

  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!document.hidden) await load();
      if (!stop) t = setTimeout(tick, 3000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [load]);

  useEffect(() => {
    const n = messages?.length ?? 0;
    if (n !== lastCount.current) {
      bottom.current?.scrollIntoView({ behavior: lastCount.current ? "smooth" : "auto", block: "end" });
      lastCount.current = n;
    }
  }, [messages]);

  async function clearChat(ask = true) {
    if (ask && !window.confirm(`Clear the chat with ${name}? Bookie also forgets their mood, haggling and perks, so the demo starts fresh. Bookings stay.`)) return;
    setSending(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/chats/${id}/clear`, { method: "POST" });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't clear the chat");
      setText("");
      lastCount.current = 0;
      setStatus({ kind: "ok", text: "Chat cleared. Bookie will treat them like a brand-new customer." });
      await load();
      onChanged();
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof Error ? e.message : "Couldn't clear the chat" });
    } finally {
      setSending(false);
    }
  }

  async function send() {
    if (!text.trim()) return;
    if (/^\s*\/clear\s*$/i.test(text)) return clearChat(false);
    setSending(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/chats/${id}/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't send");
      setText("");
      setStatus(
        json.whatsapp?.sent
          ? { kind: "ok", text: "Sent on WhatsApp." }
          : { kind: "warn", text: `Shown in the chat and the phone demo. WhatsApp not sent: ${json.whatsapp?.error ?? "not set up"}` },
      );
      await load();
      onChanged();
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof Error ? e.message : "Couldn't send" });
    } finally {
      setSending(false);
    }
  }

  async function toggleMode() {
    const next = mode === "human" ? "bot" : "human";
    setMode(next);
    const res = await fetch(`/api/chats/${id}/mode`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: next }) });
    if (!res.ok) setMode(mode);
    onChanged();
  }

  const name = customer?.name ?? (customer ? `+${customer.phone}` : "Customer");

  return (
    <>
      <div className="flex items-center gap-3 border-b border-stone-200 px-3 py-2.5 sm:px-4">
        <button onClick={onBack} aria-label="Back to chats" className="-ml-1 rounded p-1.5 text-stone-500 hover:bg-stone-100 md:hidden">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
          {customer ? initials(customer) : "…"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name}</span>
          <span className="block truncate font-mono text-[11.5px] text-stone-500">{customer ? `+${customer.phone}` : ""}</span>
        </span>
        {customer && (
          <a
            href={`/phone?phone=${customer.phone}`}
            target="_blank"
            rel="noreferrer"
            className="hidden shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-stone-100 sm:inline-block"
            title="Open the phone demo as this customer"
          >
            📱 Be this customer
          </a>
        )}
        <button
          onClick={() => clearChat()}
          disabled={sending}
          aria-label="Clear chat"
          title="Clear this chat and Bookie's memory of this customer (bookings stay). You can also type /clear."
          className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          🧹<span className="hidden sm:inline"> Clear</span>
        </button>
        <button
          onClick={toggleMode}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${mode === "human" ? "bg-amber-100 text-amber-900 hover:bg-amber-200" : "bg-green-50 text-green-800 hover:bg-green-100"}`}
          title={mode === "human" ? "Bookie is paused. Click to let Bookie reply again." : "Bookie replies automatically. Click to pause Bookie and reply yourself."}
        >
          {mode === "human" ? "⏸ Bookie paused" : "🤖 Bookie on"}
        </button>
      </div>

      <div className="chat-wallpaper min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-4 sm:px-5">
        {error && <p className="rounded bg-red-50 px-3 py-2 text-center text-sm text-red-700">{error}</p>}
        {messages === null && !error && <p className="py-10 text-center text-sm text-stone-500">Loading…</p>}
        {messages?.length === 0 && <p className="py-10 text-center text-sm text-stone-500">No messages yet.</p>}
        {messages?.map((m) => {
          const mine = m.role !== "user";
          const label = m.content.match(LABEL);
          const body = label ? m.content.replace(LABEL, "") : m.content;
          return (
            <div key={m.id} className={`bubble-in flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[82%] rounded-2xl px-3 py-2 text-[14px] leading-snug shadow-[0_1px_0.5px_rgba(0,0,0,0.12)] ${
                  m.role === "user" ? "rounded-bl-md bg-white" : m.role === "operator" ? "rounded-br-md bg-navy text-white" : "rounded-br-md bg-brand-light"
                }`}
              >
                <div className={`mb-0.5 text-[11px] font-semibold ${m.role === "operator" ? "text-white/70" : m.role === "assistant" ? "text-brand-dark" : "text-stone-500"}`}>
                  {m.role === "user" ? name : m.role === "assistant" ? "🤖 Bookie" : `👤 ${label?.[1] ?? companyName}`}
                </div>
                {m.media_url && m.media_type === "image" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.media_url} alt={body} className="mb-1 max-h-56 rounded-lg object-cover" />
                )}
                {m.media_url && m.media_type === "audio" && <audio controls src={m.media_url} className="mb-1 h-9 w-56 max-w-full" />}
                <div className="whitespace-pre-wrap break-words">{body.replace(/\*([^*\n]+)\*/g, "$1")}</div>
                <div className={`mt-0.5 text-right text-[10.5px] ${m.role === "operator" ? "text-white/55" : "text-stone-400"}`}>{when(m.created_at)}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      <div className="border-t border-stone-200 bg-white p-3 sm:p-4">
        <div
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send();
            }
          }}
        >
          <PolishBox
            value={text}
            onChange={setText}
            target={{ customer_id: id, purpose: "message" }}
            rows={2}
            placeholder={`Write to ${name}. It's sent as "Message from ${companyName} (operator)".`}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11.5px] text-stone-400">
            {mode === "human" ? "Bookie is paused for this chat. Only you reply." : "Bookie keeps replying after your message and knows what you said."} Type /clear to start over.
          </p>
          <button onClick={send} disabled={sending || !text.trim()} className="btn-primary">
            {sending ? "Sending…" : "Send to customer"}
          </button>
        </div>
        {status && (
          <p className={`fade-up mt-2 text-[12.5px] ${status.kind === "ok" ? "text-green-700" : status.kind === "warn" ? "text-amber-700" : "text-red-700"}`}>{status.text}</p>
        )}
      </div>
    </>
  );
}
