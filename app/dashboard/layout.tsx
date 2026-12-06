// app/dashboard/layout.tsx
// Dashboard shell for the logged-in operator. Not logged in -> login page. Pending -> review screen.
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/Wordmark";
import { getSessionOperator } from "@/lib/auth";
import { countOpenInbox } from "@/lib/queries";
import { LiveDot, LiveProvider } from "@/components/Live";
import { themeVars } from "@/lib/theme";
import { getTheme } from "@/lib/themeStore";
import { LogoutButton, MobileTabBar, SideNav } from "./Sidebar";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  await connection();
  const operator = await getSessionOperator();
  if (!operator) redirect("/");

  const brand = operator.brand === "okghumo" ? "OkGhumo" : "BucketListt";

  if (operator.status !== "approved") {
    return (
      <div className="flex min-h-screen flex-col">
        <header className="border-b border-stone-200">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
            <Wordmark href="/dashboard" />
            <LogoutButton />
          </div>
        </header>
        <main className="mx-auto w-full max-w-xl flex-1 px-5 py-20">
          <div className="eyebrow">Account under review</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Thanks, {operator.company_name}.</h1>
          <p className="mt-3 leading-relaxed text-stone-600">
            The {brand} team is checking your details and certificate. Once you&apos;re approved, this page becomes your
            dashboard and Bookie starts answering your customers on WhatsApp.
          </p>
          <p className="mt-6 text-sm text-stone-500">Signed in as {operator.email}</p>
        </main>
      </div>
    );
  }

  const [openInbox, theme] = await Promise.all([countOpenInbox(operator.id), getTheme(operator.id)]);
  const displayName = theme.name || operator.company_name;

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-[#eef1f6]" style={themeVars(theme) as React.CSSProperties}>
      <LiveProvider initialOpenInbox={openInbox}>
        {/* Sidebar (desktop) */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-gradient-to-b from-navy to-navy-deep px-4 py-6 text-white lg:flex">
          <div className="flex items-center justify-between px-2">
            <span className="text-lg font-semibold tracking-tight">
              Bookie<span className="text-brand">.</span>
            </span>
            <LiveDot light />
          </div>
          <div className="mt-7 flex flex-col items-center text-center">
            {theme.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={theme.logo} alt="" className="h-20 w-20 rounded-full bg-white object-cover shadow-[0_0_0_6px_rgba(255,255,255,0.08)]" />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-2xl font-bold text-navy shadow-[0_0_0_6px_rgba(255,255,255,0.08)]">{initials}</div>
            )}
            <div className="mt-3 text-[15px] font-semibold uppercase tracking-wide">{displayName}</div>
            <div className="mt-0.5 max-w-full truncate text-[12.5px] text-white/55">{operator.email}</div>
            <div className="mt-2 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-white/75">{brand} partner</div>
          </div>
          <div className="mt-8 flex-1 overflow-y-auto">
            <SideNav openInbox={openInbox} />
          </div>
          <div className="mt-4 border-t border-white/10 px-3 pt-4">
            <LogoutButton light />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Phones / small screens: compact top bar + bottom tabs */}
          <header className="sticky top-0 z-30 bg-navy text-white shadow-md lg:hidden">
            <div className="flex h-14 items-center gap-3 px-4">
              {theme.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={theme.logo} alt="" className="h-8 w-8 rounded-full bg-white object-cover" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-bold text-navy">{initials}</span>
              )}
              <span className="min-w-0 flex-1 truncate font-semibold">{displayName}</span>
              <LiveDot light />
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-5 lg:px-8 lg:pb-10 lg:pt-7">{children}</main>
          <MobileTabBar openInbox={openInbox} />
        </div>
      </LiveProvider>
    </div>
  );
}
