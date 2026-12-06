// app/phone/PhoneSim.tsx
// A generic messaging app inside a realistic phone frame. The "Bookie" chat is real (same brain as WhatsApp);
// the other chats are only there so the phone looks lived-in.
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readJson } from "@/lib/readJson";

type Msg = {
  id: string;
  role: "user" | "assistant" | "operator";
  content: string;
  created_at: string;
  media_url?: string | null;
  media_type?: "image" | "audio" | null;
  failed?: boolean;
};

type Health = { brain?: string; ai?: string; gemini_last_error?: string | null; mood_memory?: string; problems?: { what: string; fix: string }[] };

const DUMMY_CHATS = [
  {
    id: "mummy",
    name: "Mummy ❤️",
    grad: "from-rose-400 to-pink-600",
    time: "21:12",
    unread: 2,
    messages: [
      { me: false, text: "Khana kha liya?", t: "21:10" },
      { me: false, text: "Aur ye weekend pe kahan ja rahe ho? Batake jaana 😠", t: "21:12" },
    ],
  },
  {
    id: "gang",
    name: "College Gang 🎒",
    grad: "from-violet-400 to-indigo-600",
    time: "20:47",
    unread: 14,
    group: true,
    messages: [
      { me: false, text: "Rohan: Goa plan cancel 😭", t: "20:31" },
      { me: false, text: "Aisha: Rishikesh chalein? Rafting + cafe hopping ☕", t: "20:35" },
      { me: true, text: "Main booking dekh raha hoon, ruko", t: "20:40" },
      { me: false, text: "Kabir: budget 2k max bhai 🙏", t: "20:47" },
    ],
  },
  {
    id: "rohan",
    name: "Rohan",
    grad: "from-sky-400 to-cyan-600",
    time: "Yesterday",
    unread: 0,
    messages: [
      { me: false, text: "bhai DBMS ke notes bhej de", t: "18:02" },
      { me: true, text: "kal pakka", t: "18:30" },
    ],
  },
  {
    id: "didi",
    name: "Priya Didi",
    grad: "from-amber-400 to-orange-600",
    time: "Yesterday",
    unread: 0,
    messages: [{ me: false, text: "Call me when free. Mom ka birthday plan karna hai 🎂", t: "16:44" }],
  },
];

const SUGGESTIONS = [
  "Hi 👋",
  "Is weekend kya karun? Bored hoon",
  "Rafting kal, 2 log, ages 21 and 22",
  "Discount do na bhai",
  "50% off do warna nahi aaunga",
  "lol bas timepass kar raha tha 😂",
  "Mujhe Everest jana hai bina training",
];

export function PhoneSim({ customers, startPhone }: { customers: { phone: string; name: string | null }[]; startPhone?: string }) {
  const [phone, setPhone] = useState(startPhone ?? customers[0]?.phone ?? "919000000099");
  const [screen, setScreen] = useState<string>("list"); // "list" | "bookie" | dummy chat id
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [banner, setBanner] = useState<Msg | null>(null);
  const [seen, setSeen] = useState(0);
  const [health, setHealth] = useState<Health | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const lastCount = useRef<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const me = customers.find((c) => c.phone === phone)?.name ?? "New customer";

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/simulate/chat?phone=${phone}`, { cache: "no-store" });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      const list: Msg[] = json.messages ?? [];
      setLoadError(null);
      setMessages((prev) => {
        // keep a failed local message visible until the next real one
        const failed = prev.filter((m) => m.failed);
        return [...list, ...failed];
      });
      if (lastCount.current !== null && list.length > lastCount.current) {
        const incoming = list.slice(lastCount.current).filter((m) => m.role !== "user");
        if (incoming.length) setBanner(incoming[incoming.length - 1]);
      }
      lastCount.current = list.length;
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Can't load chat");
    }
  }, [phone]);

  useEffect(() => {
    lastCount.current = null;
     
    setMessages([]);
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  const checkAi = useCallback(() => {
    setHealth(null);
    fetch("/api/health?test=1", { cache: "no-store" })
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ai: "Couldn't reach the app's health check" }));
  }, []);
  useEffect(() => {
    checkAi();
  }, [checkAi]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 3500);
    return () => clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    const el = scroller.current;
    if (screen === "bookie" && el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing, screen]);

  const incomingCount = messages.filter((m) => m.role !== "user").length;
  const unread = screen === "bookie" ? 0 : Math.max(0, incomingCount - seen);
  useEffect(() => {
     
    if (screen === "bookie") setSeen(incomingCount);
  }, [incomingCount, screen]);

  function openBookie() {
    setScreen("bookie");
    setBanner(null);
  }

  async function send(message: string) {
    const body = message.trim();
    if (!body || typing) return;
    setText("");
    if (/^\/clear$/i.test(body)) {
      // Start this customer's chat over (server wipes the chat and Bookie's memory of them).
      setTyping(true);
      try {
        const res = await fetch("/api/simulate/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, message: "/clear" }) });
        if (!res.ok) throw new Error((await readJson(res)).error ?? `Error ${res.status}`);
        setMessages([]);
        setBanner(null);
        setSeen(0);
        lastCount.current = 0;
        await load();
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Couldn't clear the chat");
      } finally {
        setTyping(false);
      }
      return;
    }
    setTyping(true);
    const tmp: Msg = { id: `tmp-${Date.now()}`, role: "user", content: body, created_at: new Date().toISOString() };
    setMessages((m) => [...m.filter((x) => !x.failed), tmp]);
    lastCount.current = (lastCount.current ?? 0) + 1;
    try {
      const res = await fetch("/api/simulate/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, message: body }),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      await new Promise((r) => setTimeout(r, 350));
      await load();
    } catch (e) {
      setMessages((m) => [
        ...m,
        { id: `err-${Date.now()}`, role: "assistant", failed: true, content: `⚠️ Bookie couldn't reply: ${e instanceof Error ? e.message : "error"}`, created_at: new Date().toISOString() },
      ]);
    } finally {
      setTyping(false);
    }
  }

  async function clearChat() {
    if (!window.confirm(`Clear ${me}'s chat? Bookie also forgets their mood, haggling and perks. Bookings stay.`)) return;
    await send("/clear");
  }

  const last = [...messages].reverse().find((m) => !m.failed);
  const dummy = DUMMY_CHATS.find((d) => d.id === screen);
  const aiLabel =
    health?.brain === "gemini"
      ? health.ai?.startsWith("Gemini connected")
        ? { ok: true, text: `${health.ai}: Bookie is using real AI.` }
        : { ok: false, text: `Gemini is NOT working, so Bookie uses built-in replies. Reason: ${health.ai ?? health.gemini_last_error ?? "unknown"}` }
      : health?.brain === "claude"
        ? { ok: true, text: "Claude AI connected" }
        : health
          ? { ok: false, text: "No AI key: using built-in replies. Add GEMINI_API_KEY to .env.local for a fully natural AI." }
          : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 bg-[radial-gradient(ellipse_at_top,#fff7ed,#e7e5e4_60%)] px-4 py-6 lg:flex-row lg:items-center lg:gap-16">
      {/* ---------------- Phone ---------------- */}
      <div className="phone-shell relative shrink-0" style={{ height: "min(844px, calc(100dvh - 48px))", width: "calc(min(844px, calc(100dvh - 48px)) * 390 / 844)" }}>
        {/* side buttons */}
        <span className="absolute -left-[3px] top-[17%] h-[4%] w-[3px] rounded-l bg-stone-700" />
        <span className="absolute -left-[3px] top-[24%] h-[7%] w-[3px] rounded-l bg-stone-700" />
        <span className="absolute -left-[3px] top-[33%] h-[7%] w-[3px] rounded-l bg-stone-700" />
        <span className="absolute -right-[3px] top-[26%] h-[10%] w-[3px] rounded-r bg-stone-700" />
        <div className="phone-frame h-full w-full rounded-[13%/6%] bg-gradient-to-b from-stone-700 via-stone-800 to-stone-900 p-[11px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)]">
          <div className="phone-screen relative flex h-full w-full flex-col overflow-hidden rounded-[11%/5.2%] bg-white text-[15px] text-stone-900">
            <StatusBar />

            {/* notification banner */}
            <div
              className={`absolute left-2 right-2 top-11 z-30 transition-all duration-300 ${banner && screen !== "bookie" ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-4 opacity-0"}`}
            >
              <button onClick={openBookie} className="flex w-full gap-3 rounded-[22px] bg-white/90 p-3 text-left shadow-xl ring-1 ring-black/5 backdrop-blur">
                <BookieAvatar size={38} />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-[13px]">
                    <b>Bookie</b>
                    <span className="text-stone-400">now</span>
                  </div>
                  <div className="line-clamp-2 text-[13px] text-stone-600">{banner ? preview(banner) : ""}</div>
                </div>
              </button>
            </div>

            {screen === "list" && (
              <ChatList
                last={last}
                unread={unread}
                typing={typing}
                onOpenBookie={openBookie}
                onOpenDummy={(id) => setScreen(id)}
              />
            )}

            {screen === "bookie" && (
              <div className="flex min-h-0 flex-1 flex-col">
                <ChatHeader title="Bookie" verified sub={typing ? "typing…" : "online"} avatar={<BookieAvatar size={36} />} onBack={() => setScreen("list")} />
                <div ref={scroller} className="chat-wallpaper min-h-0 flex-1 overflow-y-auto px-2.5 pb-2 pt-3">
                  <div className="mx-auto mb-2 w-fit rounded-lg bg-[#fff6c9] px-3 py-1.5 text-center text-[11.5px] leading-snug text-stone-600 shadow-sm">
                    🔒 This business uses Bookie AI to reply instantly.
                    <br />A real person can join the chat any time.
                  </div>
                  <DateChip label="Today" />
                  {loadError && <div className="mx-auto my-2 w-fit rounded-lg bg-red-50 px-3 py-1.5 text-[12px] text-red-700 shadow-sm">Can&apos;t load chat: {loadError}</div>}
                  {messages.length === 0 && !loadError && (
                    <div className="mx-auto mt-6 w-fit rounded-lg bg-white/80 px-3 py-1.5 text-[12.5px] text-stone-500 shadow-sm">Say hi to start 👋</div>
                  )}
                  {messages.map((m, i) => (
                    <Bubble key={m.id} m={m} grouped={i > 0 && messages[i - 1].role === m.role && !messages[i - 1].failed} />
                  ))}
                  {typing && <TypingBubble />}
                </div>
                {!text && (
                  <div className="flex gap-1.5 overflow-x-auto bg-[#f0ebe4] px-2 pb-1 pt-1.5 [scrollbar-width:none]">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        onClick={() => send(s)}
                        disabled={typing}
                        className="shrink-0 rounded-full bg-white px-3 py-1 text-[12.5px] text-stone-700 shadow-sm ring-1 ring-black/5 active:scale-95 disabled:opacity-50"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                <Composer text={text} setText={setText} onSend={() => send(text)} disabled={typing} />
              </div>
            )}

            {dummy && (
              <div className="flex min-h-0 flex-1 flex-col">
                <ChatHeader
                  title={dummy.name}
                  sub={dummy.group ? "Rohan, Aisha, Kabir, You" : "last seen today at 21:40"}
                  avatar={<Avatar name={dummy.name} grad={dummy.grad} size={36} />}
                  onBack={() => setScreen("list")}
                />
                <div className="chat-wallpaper min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
                  <DateChip label="Today" />
                  {dummy.messages.map((m, i) => (
                    <div key={i} className={`mb-1 flex ${m.me ? "justify-end" : ""}`}>
                      <div className={`relative max-w-[78%] rounded-[18px] px-3 pb-1.5 pt-1.5 shadow-sm ${m.me ? "rounded-br-[6px] bg-[#ffe1c7]" : "rounded-bl-[6px] bg-white"}`}>
                        <span className="text-[14.5px] leading-snug">{m.text}</span>
                        <Meta time={m.t} mine={m.me} />
                      </div>
                    </div>
                  ))}
                </div>
                <Composer text="" setText={() => {}} onSend={() => {}} disabled placeholder="Demo chat" />
              </div>
            )}

            {/* home indicator */}
            <div className="pointer-events-none absolute bottom-[7px] left-1/2 z-40 h-[5px] w-[36%] -translate-x-1/2 rounded-full bg-black/85" />
          </div>
        </div>
      </div>

      {/* ---------------- Presenter panel ---------------- */}
      <aside className="w-full max-w-sm space-y-4 text-sm">
        <div>
          <div className="text-2xl font-semibold tracking-tight">
            Bookie<span className="text-brand">.</span> phone demo
          </div>
          <p className="mt-1 text-stone-600">A customer&apos;s phone, talking to the real Bookie. Keep the dashboard open next to it: approvals and messages from there pop up here.</p>
        </div>

        {aiLabel && (
          <div className={`rounded-md border px-3 py-2 text-[13px] ${aiLabel.ok ? "border-green-200 bg-green-50 text-green-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
            <span className="font-medium">{aiLabel.ok ? "● " : "▲ "}</span>
            {aiLabel.text}
            {health?.mood_memory && health.mood_memory !== "on" && <div className="mt-1 text-[12px]">Mood memory {health.mood_memory}.</div>}
            <button onClick={checkAi} className="mt-1.5 block text-[12px] font-medium underline underline-offset-2">
              Check again
            </button>
          </div>
        )}
        {!aiLabel && <div className="rounded-md border border-stone-200 bg-white px-3 py-2 text-[13px] text-stone-500">Checking the AI connection…</div>}

        <div>
          <label className="label" htmlFor="who">
            Phone belongs to
          </label>
          <select id="who" value={phone} onChange={(e) => setPhone(e.target.value)} className="input">
            {customers.map((c) => (
              <option key={c.phone} value={c.phone}>
                {c.name ?? "Customer"} (+{c.phone})
              </option>
            ))}
            {!customers.some((c) => c.phone === "919000000099") && <option value="919000000099">New customer (+919000000099)</option>}
            {startPhone && !customers.some((c) => c.phone === startPhone) && startPhone !== "919000000099" && <option value={startPhone}>New customer (+{startPhone})</option>}
          </select>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-xs text-stone-500">Now chatting as {me}.</p>
            <button type="button" onClick={clearChat} disabled={typing} className="shrink-0 text-xs font-medium text-red-700 hover:underline disabled:opacity-50">
              🧹 Clear this chat
            </button>
          </div>
          <p className="mt-1 text-[11.5px] text-stone-400">Tip: type /clear in the chat to start over. Bookie forgets this customer too; bookings stay.</p>
        </div>

        <div className="panel p-4 text-[13px] leading-relaxed text-stone-600">
          <div className="mb-1.5 font-medium text-ink">Demo script</div>
          <ol className="list-decimal space-y-1 pl-4">
            <li>Open <b>Bookie</b> and just talk normally, e.g. &quot;bored hoon, weekend plan batao&quot;.</li>
            <li>Ask for a discount 3 to 4 times: line, meme, voice note, then a freebie.</li>
            <li>Approve it in the dashboard Inbox: it lands here in 2 seconds.</li>
            <li>Dashboard → Today → simulate a missed call for this customer.</li>
          </ol>
        </div>
        <Link href="/dashboard" target="_blank" className="btn-outline inline-flex">
          Open dashboard ↗
        </Link>
      </aside>
    </main>
  );
}

/* ------------------------------------------------------------------ */

function ChatList({ last, unread, typing, onOpenBookie, onOpenDummy }: { last?: Msg; unread: number; typing: boolean; onOpenBookie: () => void; onOpenDummy: (id: string) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-4 pt-1">
        <span className="text-[15px] text-brand">Edit</span>
        <div className="flex gap-4 text-brand">
          <IconCamera />
          <IconCompose />
        </div>
      </div>
      <div className="px-4 pb-2">
        <div className="mt-1 text-[32px] font-bold tracking-tight">Chats</div>
        <div className="mt-2 flex items-center gap-2 rounded-[10px] bg-stone-100 px-2.5 py-[7px] text-[15px] text-stone-400">
          <IconSearch /> Search
        </div>
        <div className="mt-2.5 flex gap-1.5 text-[13px]">
          {["All", "Unread", "Favourites", "Groups"].map((f, i) => (
            <span key={f} className={`rounded-full px-3 py-1 ${i === 0 ? "bg-brand-light font-medium text-brand-dark" : "bg-stone-100 text-stone-600"}`}>
              {f}
            </span>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Row
          avatar={<BookieAvatar size={52} />}
          name="Bookie"
          verified
          pinned
          time={last ? clock(last.created_at) : ""}
          preview={typing ? <span className="text-brand">typing…</span> : last ? (last.role === "user" ? <><Ticks /> {preview(last)}</> : preview(last)) : "Tap to start chatting"}
          unread={unread}
          onClick={onOpenBookie}
        />
        {DUMMY_CHATS.map((d) => (
          <Row
            key={d.id}
            avatar={<Avatar name={d.name} grad={d.grad} size={52} />}
            name={d.name}
            time={d.time}
            preview={d.messages[d.messages.length - 1].me ? <><Ticks /> {d.messages[d.messages.length - 1].text}</> : d.messages[d.messages.length - 1].text}
            unread={d.unread}
            onClick={() => onOpenDummy(d.id)}
          />
        ))}
        <div className="px-4 py-4 text-center text-[12px] text-stone-400">🔒 Your personal messages are end-to-end encrypted</div>
      </div>
      <TabBar />
    </div>
  );
}

function Row(props: { avatar: React.ReactNode; name: string; verified?: boolean; pinned?: boolean; time: string; preview: React.ReactNode; unread: number; onClick: () => void }) {
  return (
    <button onClick={props.onClick} aria-label={`Open chat ${props.name}`} className="flex w-full items-center gap-3 pl-4 text-left active:bg-stone-100">
      {props.avatar}
      <div className="min-w-0 flex-1 border-b border-stone-200/80 py-3 pr-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1 truncate text-[16px] font-semibold">
            {props.name}
            {props.verified && <IconVerified />}
          </span>
          <span className={`shrink-0 text-[13px] ${props.unread ? "font-medium text-brand" : "text-stone-400"}`}>{props.time}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span className="line-clamp-2 text-[14px] leading-snug text-stone-500">{props.preview}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            {props.pinned && !props.unread && <IconPin />}
            {props.unread > 0 && <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-[12px] font-semibold leading-5 text-white">{props.unread}</span>}
          </span>
        </div>
      </div>
    </button>
  );
}

function ChatHeader({ title, sub, avatar, verified, onBack }: { title: string; sub: string; avatar: React.ReactNode; verified?: boolean; onBack: () => void }) {
  return (
    <div className="z-10 flex items-center gap-2 border-b border-stone-200 bg-[#f9f9f9]/95 py-1.5 pl-1 pr-3 backdrop-blur">
      <button onClick={onBack} className="flex items-center text-brand" aria-label="Back">
        <IconChevron />
      </button>
      {avatar}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 truncate text-[16px] font-semibold leading-tight">
          {title}
          {verified && <IconVerified />}
        </div>
        <div className={`truncate text-[12px] leading-tight ${sub === "typing…" ? "text-brand" : "text-stone-500"}`}>{sub}</div>
      </div>
      <div className="flex gap-5 text-brand">
        <IconVideo />
        <IconPhone />
      </div>
    </div>
  );
}

function Composer({ text, setText, onSend, disabled, placeholder }: { text: string; setText: (v: string) => void; onSend: () => void; disabled?: boolean; placeholder?: string }) {
  return (
    <form
      className="flex items-end gap-2 bg-[#f6f6f6] px-2 pb-7 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <span className="pb-1.5 text-brand">
        <IconPlus />
      </span>
      <div className="flex min-w-0 flex-1 items-center rounded-full border border-stone-200 bg-white px-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder ?? "Message"}
          disabled={disabled && !!placeholder}
          className="min-w-0 flex-1 bg-transparent py-[7px] text-[15px] outline-none placeholder:text-stone-400"
        />
        <span className="text-stone-400">
          <IconSticker />
        </span>
      </div>
      {text.trim() ? (
        <button type="submit" disabled={disabled} className="mb-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white disabled:opacity-50" aria-label="Send">
          <IconSend />
        </button>
      ) : (
        <span className="flex gap-3 pb-1.5 text-brand">
          <IconCamera />
          <IconMic />
        </span>
      )}
    </form>
  );
}

function Bubble({ m, grouped }: { m: Msg; grouped: boolean }) {
  const mine = m.role === "user";
  const tail = grouped ? "" : mine ? "rounded-tr-[6px]" : "rounded-tl-[6px]";
  const base = `relative max-w-[80%] rounded-[18px] shadow-[0_1px_0.5px_rgba(0,0,0,0.13)] ${tail} ${mine ? "bg-[#ffe1c7]" : "bg-white"}`;
  if (m.failed)
    return (
      <div className="my-2 flex justify-center">
        <div className="max-w-[90%] rounded-lg bg-red-50 px-3 py-1.5 text-center text-[12px] text-red-700 shadow-sm">{m.content}</div>
      </div>
    );
  return (
    <div className={`bubble-in flex ${mine ? "justify-end" : ""} ${grouped ? "mt-[3px]" : "mt-2"}`}>
      {m.media_type === "image" && m.media_url ? (
        <div className={`${base} overflow-hidden p-[3px]`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- memes and internet photos, any host */}
          <img src={m.media_url} alt={m.content} className="max-h-72 w-60 rounded-[15px] object-cover" />
          <div className="px-2 pb-1 pt-1 text-[14px] leading-snug">
            {m.content}
            <Meta time={clock(m.created_at)} mine={mine} />
          </div>
        </div>
      ) : m.media_type === "audio" && m.media_url ? (
        <VoiceNote url={m.media_url} caption={m.content} time={clock(m.created_at)} className={base} />
      ) : (
        <div className={`${base} px-3 pb-1.5 pt-1.5`}>
          {m.role === "operator" && <div className="mb-0.5 text-[12px] font-semibold text-brand-dark">Team</div>}
          <span className="whitespace-pre-wrap break-words text-[15px] leading-[1.35]">
            <Formatted text={m.content} />
          </span>
          <Meta time={clock(m.created_at)} mine={mine} />
        </div>
      )}
    </div>
  );
}

function Meta({ time, mine }: { time: string; mine: boolean }) {
  return (
    <span className="float-right ml-2 mt-1.5 flex translate-y-[3px] items-center gap-0.5 text-[11px] leading-none text-stone-400">
      {time}
      {mine && <Ticks read />}
    </span>
  );
}

function VoiceNote({ url, caption, time, className }: { url: string; caption: string; time: string; className: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const bars = useMemo(() => Array.from({ length: 30 }, (_, i) => 5 + Math.round(Math.abs(Math.sin(i * 1.7 + url.length)) * 16)), [url]);
  return (
    <div className={`${className} w-[250px] px-2.5 py-2`}>
      <div className="flex items-center gap-2">
        <BookieAvatar size={36} mic />
        <button
          onClick={() => {
            const a = audio.current;
            if (!a) return;
            if (a.paused) void a.play();
            else a.pause();
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center text-stone-600"
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <div className="flex h-7 flex-1 items-center gap-[2px]">
          {bars.map((h, i) => (
            <span key={i} className={`w-[2.5px] rounded-full ${i / bars.length < progress ? "bg-brand" : "bg-stone-300"}`} style={{ height: h }} />
          ))}
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between pl-[44px] text-[11px] text-stone-400">
        <span>{duration ? `0:${String(Math.round(playing ? duration * progress : duration)).padStart(2, "0")}` : ""}</span>
        <span>{time}</span>
      </div>
      <div className="mt-1 border-t border-stone-100 pt-1 text-[13px] text-stone-600">{caption}</div>
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
      />
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="bubble-in mt-2 flex">
      <div className="rounded-[18px] rounded-tl-[6px] bg-white px-4 py-3 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
        <span className="flex gap-1">
          {[0, 160, 320].map((d) => (
            <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-stone-400" style={{ animationDelay: `${d}ms` }} />
          ))}
        </span>
      </div>
    </div>
  );
}

function DateChip({ label }: { label: string }) {
  return <div className="mx-auto my-2 w-fit rounded-lg bg-white/90 px-2.5 py-0.5 text-[12px] font-medium text-stone-500 shadow-sm">{label}</div>;
}

/** *bold*, _italic_ and links, like a messaging app. */
function Formatted({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_|https?:\/\/\S+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\*[^*]+\*$/.test(p) ? (
          <b key={i}>{p.slice(1, -1)}</b>
        ) : /^_[^_]+_$/.test(p) ? (
          <i key={i}>{p.slice(1, -1)}</i>
        ) : /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-sky-600 underline">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function StatusBar() {
  const [now, setNow] = useState("");
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }));
    tick();
    const t = setInterval(tick, 10000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="relative z-20 flex h-[46px] shrink-0 items-center justify-between px-[8%] pt-1 text-[15px] font-semibold">
      <span className="w-14">{now}</span>
      <span className="absolute left-1/2 top-[10px] h-[30px] w-[32%] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-1.5">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.5c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .7 10.4 10.4 0 0 0 .8 3.6L2 4.9a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3A6.6 6.6 0 0 0 8 4.3a6.6 6.6 0 0 0-4.6 1.8l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.6c.5 0 .9.2 1.2.5L8 11.5 6.8 10.2c.3-.3.7-.5 1.2-.5Z" /></svg>
        <span className="flex items-center">
          <span className="flex h-[12px] w-[24px] items-center rounded-[4px] border border-current/40 p-[1.5px]">
            <span className="h-full w-[80%] rounded-[2px] bg-current" />
          </span>
          <span className="ml-[1px] h-[4px] w-[1.5px] rounded-r bg-current/50" />
        </span>
      </span>
    </div>
  );
}

function TabBar() {
  const tabs = [
    { label: "Updates", icon: <IconUpdates /> },
    { label: "Calls", icon: <IconPhone /> },
    { label: "Communities", icon: <IconPeople /> },
    { label: "Chats", icon: <IconChats />, active: true },
    { label: "Settings", icon: <IconGear /> },
  ];
  return (
    <div className="grid grid-cols-5 border-t border-stone-200 bg-[#f9f9f9] pb-6 pt-1.5 text-center text-[10.5px]">
      {tabs.map((t) => (
        <span key={t.label} className={`flex flex-col items-center gap-0.5 ${t.active ? "font-semibold text-brand" : "text-stone-400"}`}>
          {t.icon}
          {t.label}
        </span>
      ))}
    </div>
  );
}

function BookieAvatar({ size, mic }: { size: number; mic?: boolean }) {
  return (
    <span className="relative flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 to-orange-600 font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      B<span className="text-orange-200">.</span>
      {mic && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] text-brand shadow">
          <IconMic small />
        </span>
      )}
    </span>
  );
}

function Avatar({ name, grad, size }: { name: string; grad: string; size: number }) {
  const letters = name
    .replace(/[^A-Za-z ]/g, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${grad} font-semibold text-white`} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {letters}
    </span>
  );
}

/* ---------------- tiny inline icons (no external assets) ---------------- */
const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
function Ticks({ read }: { read?: boolean }) {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" className={`inline-block ${read ? "text-sky-500" : "text-stone-400"}`} {...S} strokeWidth={1.6}>
      <path d="M1 6l3 3 6-7" />
      <path d="M6 9l1 1 6-8" />
    </svg>
  );
}
const IconChevron = () => (<svg width="28" height="28" viewBox="0 0 24 24" {...S} strokeWidth={2.4}><path d="M15 5l-7 7 7 7" /></svg>);
const IconVerified = () => (<svg width="15" height="15" viewBox="0 0 24 24" className="shrink-0 text-brand"><path fill="currentColor" d="M12 1l2.6 2.2 3.4-.3.9 3.3 3 1.6-1.2 3.2 1.2 3.2-3 1.6-.9 3.3-3.4-.3L12 23l-2.6-2.2-3.4.3-.9-3.3-3-1.6L3.3 13 2.1 9.8l3-1.6.9-3.3 3.4.3z" /><path d="M8 12.5l2.7 2.7L16.5 9" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>);
const IconPin = () => (<svg width="14" height="14" viewBox="0 0 24 24" className="text-stone-400" {...S}><path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7" /></svg>);
const IconSearch = () => (<svg width="16" height="16" viewBox="0 0 24 24" {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>);
const IconCamera = () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>);
const IconCompose = () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></svg>);
const IconVideo = () => (<svg width="24" height="24" viewBox="0 0 24 24" {...S}><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="M16 10l5-3v10l-5-3" /></svg>);
const IconPhone = () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>);
const IconPlus = () => (<svg width="26" height="26" viewBox="0 0 24 24" {...S}><path d="M12 5v14M5 12h14" /></svg>);
const IconSticker = () => (<svg width="20" height="20" viewBox="0 0 24 24" {...S}><circle cx="12" cy="12" r="8.5" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9.5 10h.01M14.5 10h.01" /></svg>);
const IconSend = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5l18-8.5L3 3.5l2.5 8.5z" /></svg>);
const IconMic = ({ small }: { small?: boolean }) => (<svg width={small ? 10 : 22} height={small ? 10 : 22} viewBox="0 0 24 24" {...S} strokeWidth={small ? 2.6 : 1.8}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>);
const IconPlay = () => (<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z" /></svg>);
const IconPause = () => (<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4" height="15" rx="1" /><rect x="14" y="4.5" width="4" height="15" rx="1" /></svg>);
const IconUpdates = () => (<svg width="24" height="24" viewBox="0 0 24 24" {...S}><circle cx="12" cy="12" r="8" strokeDasharray="4 2.5" /><circle cx="12" cy="12" r="4" /></svg>);
const IconPeople = () => (<svg width="24" height="24" viewBox="0 0 24 24" {...S}><circle cx="9" cy="9" r="3" /><circle cx="17" cy="10" r="2.3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M15 15.5a4 4 0 0 1 5.5 3.5" /></svg>);
const IconChats = () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H9l-4 4v-4.2A2.5 2.5 0 0 1 4 14.5z" /></svg>);
const IconGear = () => (<svg width="24" height="24" viewBox="0 0 24 24" {...S}><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.2 6l2.1 2.1M17.7 15.9l2.1 2.1M2.5 12h3M18.5 12h3M4.2 18l2.1-2.1M17.7 8.1L19.8 6" /></svg>);

function preview(m: Msg) {
  if (m.media_type === "audio") return `🎤 Voice message`;
  if (m.media_type === "image") return `📷 ${m.content}`;
  return m.content.replace(/\*/g, "");
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}
