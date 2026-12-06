// app/page.tsx
// First screen: Bookie + tagline + log in. New operators go to /signup.
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionOperator } from "@/lib/auth";
import { TAGLINE } from "@/components/Wordmark";
import { LoginForm } from "./LoginForm";
import { checkSetup } from "@/lib/setupCheck";

export default async function Home() {
  await connection();
  const problems = await checkSetup();
  if (!problems.length && (await getSessionOperator())) redirect("/dashboard");

  return (
    <main className="grid flex-1 bg-[#eef1f6] lg:grid-cols-[1.05fr_1fr]">
      {/* Left (desktop) / top (phone): navy brand panel */}
      <aside className="relative overflow-hidden bg-gradient-to-br from-navy to-navy-deep px-6 pb-10 pt-7 text-white sm:px-12 lg:flex lg:flex-col lg:py-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-gold/15 blur-3xl" />
        <div className="relative flex items-center justify-between">
          <span className="text-xl font-bold tracking-tight">
            Bookie<span className="text-brand">.</span>
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80">For BucketListt and OkGhumo operators</span>
        </div>

        <div className="relative mt-8 lg:my-auto lg:max-w-md">
          <h2 className="text-[26px] font-semibold leading-tight tracking-tight sm:text-[34px]">
            Never miss a booking, <span className="text-gold">even when you can&apos;t pick up.</span>
          </h2>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/70">{TAGLINE} Bookie handles bookings, reschedules and questions using only your prices and rules.</p>

          <div className="stagger mt-8 hidden space-y-2.5 lg:block">
            <Row icon="📞" tint="bg-sky-400/15 text-sky-200" who="Missed call" what="Bookie replied on WhatsApp" t="8:01" />
            <Row icon="🎉" tint="bg-green-400/15 text-green-200" who="Priya M." what="Booked rafting for 2, Sat 10 AM" t="8:02" />
            <Row icon="✋" tint="bg-amber-400/20 text-amber-200" who="Vikram S." what="Asked 10% off for 12 people" t="8:03" highlight />
            <Row icon="😄" tint="bg-violet-400/15 text-violet-200" who="Arjun N." what="Tried to haggle. Got a meme instead" t="8:04" />
          </div>

          <dl className="mt-8 hidden grid-cols-3 gap-3 lg:grid">
            {[
              ["24/7", "replies"],
              ["3 sec", "average answer"],
              ["0", "missed bookings"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-xl bg-white/8 px-3 py-3 ring-1 ring-white/10">
                <dt className="text-xl font-semibold text-gold">{v}</dt>
                <dd className="text-[12px] text-white/60">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>

      {/* Right: the form */}
      <section className="flex flex-col items-center justify-center px-4 py-8 sm:px-10">
        <div className="fade-up -mt-14 w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_60px_-30px_rgba(24,38,79,0.45)] ring-1 ring-stone-200/70 sm:p-8 lg:mt-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-navy">Welcome back 👋</h1>
          <p className="mt-1 text-sm text-stone-500">Log in to your operator dashboard.</p>

          {problems.length > 0 && (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <p className="font-semibold">Setup isn&apos;t finished</p>
              <ul className="mt-2 space-y-2">
                {problems.map((p) => (
                  <li key={p.what}>
                    <span className="font-medium">{p.what}.</span> {p.fix}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-red-800">Edit .env.local, then stop and restart npm run dev.</p>
            </div>
          )}

          <LoginForm />

          <div className="mt-6 border-t border-stone-100 pt-5 text-center text-sm text-stone-600">
            New operator?{" "}
            <Link href="/signup" className="font-semibold text-brand-dark underline decoration-2 underline-offset-4 hover:text-brand">
              Create an account
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

function Row({ icon, tint, who, what, t, highlight }: { icon: string; tint: string; who: string; what: string; t: string; highlight?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-xl px-3.5 py-3 ring-1 backdrop-blur ${highlight ? "bg-white/14 ring-gold/50" : "bg-white/7 ring-white/10"}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${tint}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{who}</span>
        <span className="block truncate text-[13px] text-white/65">{what}</span>
      </span>
      <span className="font-mono text-[11px] text-white/45">{t}</span>
    </div>
  );
}
