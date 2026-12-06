// app/dashboard/Sidebar.tsx
// Navigation for the operator dashboard: desktop sidebar, phone bottom tabs, log out.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLive } from "@/components/Live";

const NAV = [
  { href: "/dashboard", label: "Today" },
  { href: "/dashboard/inbox", label: "Inbox" },
  { href: "/dashboard/calendar", label: "Calendar" },
  { href: "/dashboard/bookings", label: "Bookings" },
  { href: "/dashboard/customers", label: "Customers" },
  { href: "/dashboard/chats", label: "Chats" },
];

const ICONS: Record<string, React.ReactNode> = {
  Today: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  Inbox: <path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5" />,
  Calendar: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  Bookings: <path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h4" />,
  Customers: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6" />,
  Chats: <path d="M4 5h16v11H9l-5 4z" />,
  Settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  Phone: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </>
  ),
  More: (
    <>
      <circle cx="5" cy="12" r="1.3" />
      <circle cx="12" cy="12" r="1.3" />
      <circle cx="19" cy="12" r="1.3" />
    </>
  ),
};

const SETTINGS = { href: "/dashboard/settings", label: "Settings" };

function useInboxCount(fallback: number) {
  const live = useLive();
  return live ? live.openInbox : fallback;
}

function isActive(path: string, href: string) {
  return href === "/dashboard" ? path === "/dashboard" : path.startsWith(href);
}

function Icon({ name, className = "" }: { name: string; className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {ICONS[name]}
    </svg>
  );
}

/** Vertical navigation for the sidebar (desktop). */
export function SideNav({ openInbox: initial }: { openInbox: number }) {
  const path = usePathname();
  const openInbox = useInboxCount(initial);
  return (
    <nav className="flex flex-col gap-1 text-[14.5px]">
      {[...NAV, SETTINGS].map((item) => {
        const active = isActive(path, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 transition ${active ? "bg-white/12 font-medium text-white" : "text-white/65 hover:bg-white/6 hover:text-white"}`}
          >
            <Icon name={item.label} className={`transition-transform group-hover:scale-110 ${active ? "text-brand" : ""}`} />
            <span className="flex-1">{item.label}</span>
            {item.label === "Inbox" && openInbox > 0 && (
              <span key={openInbox} className="toast-in rounded-full bg-brand px-2 text-[11px] font-semibold leading-5 text-white">{openInbox}</span>
            )}
          </Link>
        );
      })}
      <a href="/phone" target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-3 rounded-lg border border-white/15 px-3 py-2.5 text-white/80 hover:bg-white/6 hover:text-white">
        <Icon name="Phone" />
        Phone demo ↗
      </a>
    </nav>
  );
}

const TABS = ["Today", "Inbox", "Chats", "Bookings"];

/** Bottom tab bar for phones: 4 main tabs + "More" sheet. */
export function MobileTabBar({ openInbox: initial }: { openInbox: number }) {
  const path = usePathname();
  const openInbox = useInboxCount(initial);
  const [more, setMore] = useState(false);
  const moreItems = [...NAV.filter((n) => !TABS.includes(n.label)), SETTINGS];
  const moreActive = moreItems.some((m) => isActive(path, m.href));

  return (
    <>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.filter((n) => TABS.includes(n.label)).map((item) => {
            const active = isActive(path, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                className={`relative flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[11px] ${active ? "font-semibold text-brand" : "text-stone-500"}`}
              >
                {active && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-brand" />}
                <span className="relative">
                  <Icon name={item.label} />
                  {item.label === "Inbox" && openInbox > 0 && (
                    <span key={openInbox} className="toast-in absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-brand px-1 text-center text-[10px] font-bold leading-[18px] text-white">
                      {openInbox}
                    </span>
                  )}
                </span>
                {item.label}
              </Link>
            );
          })}
          <button
            onClick={() => setMore(true)}
            aria-label="More"
            className={`relative flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[11px] ${moreActive ? "font-semibold text-brand" : "text-stone-500"}`}
          >
            {moreActive && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-brand" />}
            <Icon name="More" />
            More
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="More">
          <button aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setMore(false)} />
          <div className="sheet-up pb-safe absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-300" />
            <div className="grid grid-cols-2 gap-2">
              {moreItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMore(false)}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3.5 text-sm ${isActive(path, item.href) ? "border-brand bg-brand-light font-semibold text-brand-dark" : "border-stone-200 text-stone-700"}`}
                >
                  <Icon name={item.label} />
                  {item.label}
                </Link>
              ))}
              <a href="/phone" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-stone-200 px-4 py-3.5 text-sm text-stone-700">
                <Icon name="Phone" />
                Phone demo ↗
              </a>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
              <LogoutButton />
              <button onClick={() => setMore(false)} className="btn-ghost">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function LogoutButton({ light }: { light?: boolean } = {}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        await fetch("/api/auth/logout", { method: "POST" });
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload on purpose after login/logout
        window.location.assign("/");
      }}
      disabled={busy}
      className={light ? "text-sm text-white/60 hover:text-white" : "text-sm text-stone-500 hover:text-ink"}
    >
      {busy ? "Logging out…" : "Log out"}
    </button>
  );
}
