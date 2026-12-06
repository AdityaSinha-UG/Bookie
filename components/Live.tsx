// components/Live.tsx
// Live dashboard: polls /api/live every few seconds, pops toasts for new messages, approvals,
// bookings and mood changes, keeps the inbox badge current and refreshes the page data quietly.
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

export type LiveEvent = {
  id: string;
  kind: "message" | "approval" | "flagged" | "weather" | "booking" | "vibe";
  title: string;
  text: string;
  at: string;
  href: string;
};

export type Prefs = { sound: boolean; toasts: boolean };
const DEFAULT_PREFS: Prefs = { sound: true, toasts: true };
const PREFS_KEY = "bookie_prefs";
const PREFS_EVENT = "bookie-prefs";

function subscribePrefs(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(PREFS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(PREFS_EVENT, cb);
  };
}
function readPrefsRaw() {
  return localStorage.getItem(PREFS_KEY) ?? "{}";
}

type LiveState = {
  openInbox: number;
  feed: LiveEvent[];
  online: boolean;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  ping: (e: Omit<LiveEvent, "id" | "at">) => void;
};

const LiveContext = createContext<LiveState | null>(null);

export function useLive() {
  return useContext(LiveContext);
}

export const VIBE_LABEL: Record<string, string> = {
  chill: "Chill 😌",
  curious: "Curious 🤔",
  haggler: "Haggler 🤑",
  timepass: "Timepass 🙃",
  rude: "Rude 😤",
  confused: "Confused 😵",
  new: "New 👋",
};

export const KIND_STYLE: Record<LiveEvent["kind"], { icon: string; tint: string }> = {
  message: { icon: "💬", tint: "bg-sky-50 text-sky-700" },
  approval: { icon: "✋", tint: "bg-amber-50 text-amber-700" },
  flagged: { icon: "🚩", tint: "bg-red-50 text-red-700" },
  weather: { icon: "⛈️", tint: "bg-indigo-50 text-indigo-700" },
  booking: { icon: "🎉", tint: "bg-green-50 text-green-700" },
  vibe: { icon: "✨", tint: "bg-violet-50 text-violet-700" },
};

function beep(kind: LiveEvent["kind"]) {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    const notes = kind === "booking" ? [660, 880] : kind === "approval" || kind === "flagged" ? [520, 520] : [740];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      const t = ctx.currentTime + i * 0.14;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* sound is optional */
  }
}

export function LiveProvider({ initialOpenInbox, children }: { initialOpenInbox: number; children: React.ReactNode }) {
  const router = useRouter();
  const [openInbox, setOpenInbox] = useState(initialOpenInbox);
  const [feed, setFeed] = useState<LiveEvent[]>([]);
  const [toasts, setToasts] = useState<LiveEvent[]>([]);
  const [online, setOnline] = useState(true);
  const prefsRaw = useSyncExternalStore(subscribePrefs, readPrefsRaw, () => "{}");
  const prefs = useMemo<Prefs>(() => {
    try {
      return { ...DEFAULT_PREFS, ...JSON.parse(prefsRaw) };
    } catch {
      return DEFAULT_PREFS;
    }
  }, [prefsRaw]);
  const prefsRef = useRef(prefs);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);
  const since = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const moods = useRef(new Map<string, string>());

  const setPrefs = useCallback((p: Prefs) => {
    prefsRef.current = p;
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
    window.dispatchEvent(new Event(PREFS_EVENT));
  }, []);

  const dismiss = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const announce = useCallback(
    (events: LiveEvent[]) => {
      if (!events.length) return;
      setFeed((f) => [...events.slice().reverse(), ...f].slice(0, 30));
      if (prefsRef.current.toasts) {
        setToasts((t) => [...t, ...events].slice(-3));
        for (const e of events) setTimeout(() => dismiss(e.id), 6000);
      }
      if (prefsRef.current.sound) beep(events[events.length - 1].kind);
    },
    [dismiss],
  );

  const ping = useCallback(
    (e: Omit<LiveEvent, "id" | "at">) => announce([{ ...e, id: `local-${Date.now()}-${Math.random()}`, at: new Date().toISOString() }]),
    [announce],
  );

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let first = true;

    async function poll() {
      if (document.hidden) {
        timer = setTimeout(poll, 4000);
        return;
      }
      try {
        // First call fetches the last few hours for the activity feed (no toasts for those).
        const since6h = new Date(Date.now() - 6 * 3600_000).toISOString();
        const res = await fetch(`/api/live?since=${encodeURIComponent(since.current ?? since6h)}`, { cache: "no-store" });
        if (res.status === 401) return; // logged out
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as {
          next: string;
          openInbox: number;
          events: LiveEvent[];
          moods: Record<string, { name: string; vibe: string }>;
        };
        if (stop) return;
        setOnline(true);
        since.current = data.next;
        setOpenInbox(data.openInbox);

        const fresh = data.events.filter((e) => !seen.current.has(e.id));
        fresh.forEach((e) => seen.current.add(e.id));

        // Mood changes
        const vibeEvents: LiveEvent[] = [];
        for (const [id, m] of Object.entries(data.moods ?? {})) {
          const before = moods.current.get(id);
          moods.current.set(id, m.vibe);
          if (!first && before && before !== m.vibe && m.vibe !== "new") {
            vibeEvents.push({
              id: `v-${id}-${m.vibe}-${Date.now()}`,
              kind: "vibe",
              title: `${m.name}'s mood changed`,
              text: `${VIBE_LABEL[before] ?? before} → ${VIBE_LABEL[m.vibe] ?? m.vibe}`,
              at: new Date().toISOString(),
              href: `/dashboard/chats?c=${id}`,
            });
          }
        }

        if (first) {
          setFeed(fresh.slice().reverse().slice(0, 30));
        } else if (fresh.length || vibeEvents.length) {
          announce([...fresh, ...vibeEvents]);
          startTransition(() => router.refresh());
        }
        first = false;
      } catch {
        if (!stop) setOnline(false);
      }
      if (!stop) timer = setTimeout(poll, 4000);
    }

    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [announce, router]);

  return (
    <LiveContext.Provider value={{ openInbox, feed, online, prefs, setPrefs, ping }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-16 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto"
      >
        {toasts.map((t) => (
          <Toast key={t.id} event={t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </LiveContext.Provider>
  );
}

function Toast({ event, onClose }: { event: LiveEvent; onClose: () => void }) {
  const style = KIND_STYLE[event.kind];
  return (
    <div className="toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-stone-200 bg-white p-3 shadow-[0_18px_40px_-18px_rgba(24,38,79,0.45)]">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${style.tint}`}>{style.icon}</span>
      <Link href={event.href} onClick={onClose} className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-ink">{event.title}</div>
        <div className="line-clamp-2 text-[13px] text-stone-600">{event.text}</div>
      </Link>
      <button onClick={onClose} aria-label="Dismiss" className="-mr-1 -mt-1 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700">
        ✕
      </button>
    </div>
  );
}

/** Small "Live" pill: green dot when connected. */
export function LiveDot({ light }: { light?: boolean }) {
  const live = useLive();
  const on = live?.online ?? true;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${light ? "bg-white/10 text-white/80" : "bg-stone-100 text-stone-600"}`}>
      <span className="relative flex h-2 w-2">
        {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${on ? "bg-green-500" : "bg-stone-400"}`} />
      </span>
      {on ? "Live" : "Reconnecting"}
    </span>
  );
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

/** The "Live activity" panel on the dashboard home. */
export function LiveFeed() {
  const live = useLive();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const feed = live?.feed ?? [];
  return (
    <section className="panel flex flex-col p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Live activity</h2>
        <LiveDot />
      </div>
      {feed.length === 0 ? (
        <p className="py-10 text-center text-sm text-stone-400">
          Quiet for now. New messages, approvals and bookings show up here the moment they happen.
        </p>
      ) : (
        <ul className="mt-3 max-h-80 space-y-1 overflow-y-auto pr-1">
          {feed.slice(0, 12).map((e) => (
            <li key={e.id} className="fade-up">
              <Link href={e.href} className="flex items-start gap-3 rounded-lg p-2 transition hover:bg-stone-50">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm ${KIND_STYLE[e.kind].tint}`}>
                  {KIND_STYLE[e.kind].icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13.5px] font-medium">{e.title}</span>
                    <span className="shrink-0 text-[11px] text-stone-400">{ago(e.at)}</span>
                  </span>
                  <span className="line-clamp-1 text-[12.5px] text-stone-500">{e.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
