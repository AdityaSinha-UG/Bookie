// app/LoginForm.tsx
"use client";

import { useState } from "react";
import { readJson } from "@/lib/readJson";

const DEMO = [
  ["Sky High Rishikesh", "bookings@skyhighrishikesh.in"],
  ["Ghumo Treks Manali", "hello@ghumotreks.in"],
  ["Bir Sky Flyers", "fly@birskyflyers.in"],
  ["Tidal Waves Goa", "surf@tidalwavesgoa.in"],
  ["Blue Lagoon Andaman", "dive@bluelagoonandaman.in"],
] as const;

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Could not log in");
      // Full page load: the new login cookie is picked up cleanly, and we avoid
      // two overlapping router navigations (that caused a React "use()" warning).
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload on purpose after login/logout
      window.location.assign("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log in");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" type="email" autoComplete="email" required className="input py-2.5" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          className="input py-2.5"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full rounded-lg py-3 text-[15px] shadow-[0_10px_20px_-10px_var(--color-brand)]">
        {busy ? "Logging in…" : "Log in"}
      </button>
      <div className="rounded-xl bg-stone-50 p-3">
        <p className="text-xs font-medium text-stone-500">Demo accounts (password bookie123). Tap one to fill it in:</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DEMO.map(([label, mail]) => (
            <button
              key={mail}
              type="button"
              onClick={() => {
                setEmail(mail);
                setPassword("bookie123");
                setError(null);
              }}
              className={`rounded-full px-2.5 py-1 text-xs transition ${email === mail ? "bg-navy text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:ring-brand"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
