// app/signup/page.tsx
// Operator sign up. Starts with the basics (account), then business, locations, activities, rules, guidelines.
// Submits to POST /api/operators, which creates a pending operator and logs them in.
"use client";

import Link from "next/link";
import { useState } from "react";
import { SimpleHeader } from "@/components/Wordmark";
import { readJson } from "@/lib/readJson";

// ---------------------------------------------------------------------------
// Types + defaults
// ---------------------------------------------------------------------------
type Brand = "bucketlistt" | "okghumo";
type Location = { name: string; lat: string; lng: string };
type Rules = {
  min_age: string;
  max_age: string;
  max_weight_kg: string;
  min_group: string;
  max_group: string;
  cancel_free_hours: string;
  reschedule_free_hours: string;
  reschedule_fee: string;
  refund_percent_after_window: string;
  max_wind_kmh: string;
  max_rain_mm: string;
  extra_notes: string;
};
type Activity = {
  name: string;
  type: string;
  location: number;
  price_per_person: string;
  duration_mins: string;
  slots: string;
  capacity_per_slot: string;
  rules: Rules;
};

const TYPES = ["skydiving", "rafting", "paragliding", "trekking", "bungee", "scuba", "camping", "other"];

const LOCATION_PRESETS: Location[] = [
  { name: "Rishikesh", lat: "30.0869", lng: "78.2676" },
  { name: "Solang Valley, Manali", lat: "32.3166", lng: "77.1550" },
  { name: "Bir Billing", lat: "32.0450", lng: "76.7180" },
  { name: "Havelock, Andaman", lat: "11.9761", lng: "92.9876" },
  { name: "Grande Island, Goa", lat: "15.3600", lng: "73.7700" },
  { name: "Auli", lat: "30.5285", lng: "79.5669" },
];

const emptyRules = (): Rules => ({
  min_age: "",
  max_age: "",
  max_weight_kg: "",
  min_group: "1",
  max_group: "",
  cancel_free_hours: "24",
  reschedule_free_hours: "24",
  reschedule_fee: "0",
  refund_percent_after_window: "0",
  max_wind_kmh: "",
  max_rain_mm: "",
  extra_notes: "",
});

const emptyActivity = (): Activity => ({
  name: "",
  type: "other",
  location: 0,
  price_per_person: "",
  duration_mins: "60",
  slots: "09:00, 12:00, 15:00",
  capacity_per_slot: "10",
  rules: emptyRules(),
});

const STEPS = ["Account", "Business", "Locations", "Activities", "Rules", "Guidelines"];

// ---------------------------------------------------------------------------
// Small UI helpers
// ---------------------------------------------------------------------------
function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

function NumberField({ label, value, onChange, suffix }: { label: string; value: string; onChange: (v: string) => void; suffix?: string }) {
  return (
    <Field label={label}>
      <div className="relative">
        <input type="number" min={0} className={`input ${suffix ? "pr-20" : ""}`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="No limit" />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-stone-400">{suffix}</span>}
      </div>
    </Field>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function SignupPage() {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [account, setAccount] = useState({ company_name: "", email: "", password: "", phone: "", brand: "bucketlistt" as Brand });
  const [business, setBusiness] = useState({ description: "", city: "", address: "" });
  const [locations, setLocations] = useState<Location[]>([{ name: "", lat: "", lng: "" }]);
  const [activities, setActivities] = useState<Activity[]>([emptyActivity()]);
  const [ruleTab, setRuleTab] = useState(0);
  const [guidelines, setGuidelines] = useState("");
  const [certificate, setCertificate] = useState<File | null>(null);

  const setLoc = (i: number, patch: Partial<Location>) => setLocations((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const setAct = (i: number, patch: Partial<Activity>) => setActivities((as) => as.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const setRule = (i: number, key: keyof Rules, value: string) =>
    setActivities((as) => as.map((a, j) => (j === i ? { ...a, rules: { ...a.rules, [key]: value } } : a)));

  function fillDemo() {
    const n = Math.floor(Math.random() * 900 + 100);
    setAccount({ company_name: "Bir Billing Flyers", email: `fly${n}@birbillingflyers.in`, password: "bookie123", phone: "919810000009", brand: "okghumo" });
    setBusiness({
      description: "Tandem paragliding from Billing, one of the best take-off sites in the world, plus sunrise treks.",
      city: "Bir",
      address: "Landing Site Road, Bir, Kangra, Himachal Pradesh 176077",
    });
    setLocations([{ name: "Bir Billing", lat: "32.0450", lng: "76.7180" }]);
    setActivities([
      {
        name: "Tandem Paragliding (Billing take-off)",
        type: "paragliding",
        location: 0,
        price_per_person: "3200",
        duration_mins: "30",
        slots: "09:30, 11:30, 14:00",
        capacity_per_slot: "10",
        rules: { ...emptyRules(), min_age: "8", max_age: "70", max_weight_kg: "100", max_group: "10", reschedule_fee: "300", refund_percent_after_window: "50", max_wind_kmh: "25", max_rain_mm: "2", extra_notes: "GoPro video ₹700 extra. Pilot has final say on weather." },
      },
      {
        name: "Sunrise Trek to Billing",
        type: "trekking",
        location: 0,
        price_per_person: "900",
        duration_mins: "240",
        slots: "05:30",
        capacity_per_slot: "15",
        rules: { ...emptyRules(), min_age: "10", min_group: "2", max_group: "15", max_wind_kmh: "50", max_rain_mm: "15" },
      },
    ]);
    setGuidelines("Report 20 minutes early at the Bir landing site office. Wear closed shoes and carry a jacket. No flying under the influence of alcohol. If our pilots call off a flight for weather, you get a free reschedule or a full refund.");
    setError(null);
  }

  function validate(s: number): string | null {
    if (s === 0) {
      if (!account.company_name.trim()) return "Enter your company name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email.trim())) return "Enter a valid email.";
      if (account.password.length < 6) return "Password needs at least 6 characters.";
      if (!account.phone.trim()) return "Enter a WhatsApp number.";
    }
    if (s === 2 && locations.some((l) => !l.name.trim())) return "Every location needs a name.";
    if (s === 3) {
      for (const a of activities) {
        if (!a.name.trim()) return "Every activity needs a name.";
        if (!a.price_per_person) return `Add a price for "${a.name}".`;
        if (!parseSlots(a.slots).length) return `Add at least one time slot (HH:MM) for "${a.name}".`;
      }
    }
    return null;
  }

  function next() {
    const err = validate(step);
    if (err) return setError(err);
    setError(null);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  async function submit() {
    for (let s = 0; s < STEPS.length; s++) {
      const err = validate(s);
      if (err) {
        setStep(s);
        return setError(err);
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = {
        ...account,
        ...business,
        guidelines_text: guidelines,
        activities: activities.map((a) => {
          const loc = locations[a.location] ?? locations[0];
          return {
            name: a.name,
            type: a.type,
            location_name: loc?.name ?? "",
            lat: loc?.lat ? Number(loc.lat) : null,
            lng: loc?.lng ? Number(loc.lng) : null,
            price_per_person: Number(a.price_per_person),
            duration_mins: Number(a.duration_mins),
            slots_per_day: parseSlots(a.slots),
            capacity_per_slot: Number(a.capacity_per_slot),
            rules: a.rules,
          };
        }),
      };
      const form = new FormData();
      form.append("data", JSON.stringify(data));
      if (certificate) form.append("certificate", certificate);
      const res = await fetch("/api/operators", { method: "POST", body: form });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      // Full page load: the new login cookie is picked up cleanly, and we avoid
      // two overlapping router navigations (that caused a React "use()" warning).
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload on purpose after login/logout
      window.location.assign("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-[#eef1f6]">
      <SimpleHeader
        right={
          <>
            <span className="hidden text-white/60 sm:inline">Already have an account?</span>
            <Link href="/" className="btn rounded-full bg-white/10 text-white hover:bg-white/20">
              Log in
            </Link>
          </>
        }
      />

      <main className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-5 md:grid-cols-[210px_minmax(0,1fr)] md:gap-8 md:py-10">
        {/* Steps */}
        <aside className="panel h-fit min-w-0 p-3 md:sticky md:top-6 md:p-4">
          <ol className="flex gap-4 overflow-x-auto text-sm md:flex-col md:gap-1">
            {STEPS.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => i < step && setStep(i)}
                  className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-md py-1.5 text-left md:px-2 ${
                    i === step ? "font-semibold text-navy" : i < step ? "text-stone-600 hover:text-ink" : "cursor-default text-stone-400"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                      i < step ? "border-navy bg-navy text-white" : i === step ? "border-brand bg-brand text-white" : "border-stone-300"
                    }`}
                  >
                    {i < step ? "✓" : i + 1}
                  </span>
                  {label}
                </button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={fillDemo} className="mt-6 hidden text-xs text-stone-500 underline underline-offset-4 hover:text-ink md:block">
            Fill with sample data
          </button>
        </aside>

        <section className="panel fade-up min-w-0 p-5 sm:p-7">
          <div className="mb-6">
            <div className="eyebrow">
              Step {step + 1} of {STEPS.length}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy">{HEADINGS[step].title}</h1>
            <p className="mt-1 text-stone-600">{HEADINGS[step].sub}</p>
          </div>

          {/* 1. Account */}
          {step === 0 && (
            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <Field label="Company name" className="sm:col-span-2">
                <input className="input" value={account.company_name} onChange={(e) => setAccount({ ...account, company_name: e.target.value })} placeholder="Sky High Rishikesh" />
              </Field>
              <Field label="Email" className="sm:col-span-2">
                <input type="email" autoComplete="email" className="input" value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} placeholder="bookings@company.in" />
              </Field>
              <Field label="Password" hint="At least 6 characters">
                <input type="password" autoComplete="new-password" className="input" value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} />
              </Field>
              <Field label="WhatsApp number" hint="With country code, e.g. 919876543210">
                <input className="input" value={account.phone} onChange={(e) => setAccount({ ...account, phone: e.target.value })} placeholder="91" />
              </Field>
              <div className="sm:col-span-2">
                <span className="label">Platform</span>
                <div className="inline-flex rounded-md border border-stone-300 p-0.5">
                  {(["bucketlistt", "okghumo"] as Brand[]).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setAccount({ ...account, brand: b })}
                      className={`rounded px-4 py-1.5 text-sm ${account.brand === b ? "bg-navy font-medium text-white" : "text-stone-600 hover:text-ink"}`}
                    >
                      {b === "bucketlistt" ? "BucketListt" : "OkGhumo"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. Business */}
          {step === 1 && (
            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <Field label="Short description" className="sm:col-span-2">
                <textarea rows={3} className="input" value={business.description} onChange={(e) => setBusiness({ ...business, description: e.target.value })} />
              </Field>
              <Field label="City">
                <input className="input" value={business.city} onChange={(e) => setBusiness({ ...business, city: e.target.value })} placeholder="Rishikesh" />
              </Field>
              <Field label="Office address">
                <input className="input" value={business.address} onChange={(e) => setBusiness({ ...business, address: e.target.value })} />
              </Field>
            </div>
          )}

          {/* 3. Locations */}
          {step === 2 && (
            <div className="max-w-2xl space-y-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="text-stone-500">Quick add:</span>
                {LOCATION_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setLocations((ls) => (ls.length === 1 && !ls[0].name ? [p] : [...ls, p]))}
                    className="text-stone-700 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-900"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="panel divide-y divide-stone-200">
                {locations.map((l, i) => (
                  <div key={i} className="grid items-end gap-3 p-4 sm:grid-cols-[2fr_1fr_1fr_auto]">
                    <Field label="Name">
                      <input className="input" value={l.name} onChange={(e) => setLoc(i, { name: e.target.value })} placeholder="Shivpuri, Rishikesh" />
                    </Field>
                    <Field label="Latitude">
                      <input className="input font-mono" value={l.lat} onChange={(e) => setLoc(i, { lat: e.target.value })} placeholder="30.0869" />
                    </Field>
                    <Field label="Longitude">
                      <input className="input font-mono" value={l.lng} onChange={(e) => setLoc(i, { lng: e.target.value })} placeholder="78.2676" />
                    </Field>
                    <button
                      type="button"
                      disabled={locations.length === 1}
                      onClick={() => {
                        setLocations((ls) => ls.filter((_, j) => j !== i));
                        setActivities((as) => as.map((a) => ({ ...a, location: a.location === i ? 0 : a.location > i ? a.location - 1 : a.location })));
                      }}
                      className="btn-ghost disabled:invisible"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setLocations((ls) => [...ls, { name: "", lat: "", lng: "" }])} className="btn-outline">
                Add location
              </button>
            </div>
          )}

          {/* 4. Activities */}
          {step === 3 && (
            <div className="max-w-2xl space-y-4">
              {activities.map((a, i) => (
                <div key={i} className="panel p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-semibold">Activity {i + 1}</span>
                    {activities.length > 1 && (
                      <button type="button" onClick={() => setActivities((as) => as.filter((_, j) => j !== i))} className="text-sm text-stone-500 hover:text-red-700">
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name" className="sm:col-span-2">
                      <input className="input" value={a.name} onChange={(e) => setAct(i, { name: e.target.value })} placeholder="Ganga River Rafting (16 km)" />
                    </Field>
                    <Field label="Type">
                      <select className="input" value={a.type} onChange={(e) => setAct(i, { type: e.target.value })}>
                        {TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t[0].toUpperCase() + t.slice(1)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Location">
                      <select className="input" value={a.location} onChange={(e) => setAct(i, { location: Number(e.target.value) })}>
                        {locations.map((l, j) => (
                          <option key={j} value={j}>
                            {l.name || `Location ${j + 1}`}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Price per person (₹)">
                      <input type="number" min={0} className="input" value={a.price_per_person} onChange={(e) => setAct(i, { price_per_person: e.target.value })} placeholder="1500" />
                    </Field>
                    <Field label="Duration (min)">
                      <input type="number" min={0} className="input" value={a.duration_mins} onChange={(e) => setAct(i, { duration_mins: e.target.value })} />
                    </Field>
                    <Field label="Daily slots" hint="24h, comma separated" className="sm:col-span-2">
                      <input className="input font-mono" value={a.slots} onChange={(e) => setAct(i, { slots: e.target.value })} placeholder="07:00, 10:00, 14:00" />
                    </Field>
                    <Field label="Capacity per slot">
                      <input type="number" min={1} className="input" value={a.capacity_per_slot} onChange={(e) => setAct(i, { capacity_per_slot: e.target.value })} />
                    </Field>
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setActivities((as) => [...as, emptyActivity()])} className="btn-outline">
                Add activity
              </button>
            </div>
          )}

          {/* 5. Rules */}
          {step === 4 && (
            <div className="max-w-2xl">
              <div className="mb-5 flex flex-wrap gap-1 border-b border-stone-200">
                {activities.map((a, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setRuleTab(i)}
                    className={`-mb-px border-b-2 px-3 py-2 text-sm ${ruleTab === i ? "border-brand font-medium text-ink" : "border-transparent text-stone-500 hover:text-ink"}`}
                  >
                    {a.name || `Activity ${i + 1}`}
                  </button>
                ))}
              </div>
              {activities[ruleTab] && <RulesEditor rules={activities[ruleTab].rules} onChange={(k, v) => setRule(ruleTab, k, v)} />}
            </div>
          )}

          {/* 6. Guidelines + certificate */}
          {step === 5 && (
            <div className="max-w-xl space-y-5">
              <Field label="Guidelines for customers" hint="Reporting time, what to carry, add-ons. Bookie shares these with customers.">
                <textarea rows={6} className="input" value={guidelines} onChange={(e) => setGuidelines(e.target.value)} />
              </Field>
              <div>
                <span className="label">Safety / registration certificate</span>
                <div className="flex items-center gap-3">
                  <label className="btn-outline cursor-pointer">
                    Choose file
                    <input type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => setCertificate(e.target.files?.[0] ?? null)} />
                  </label>
                  <span className="truncate text-sm text-stone-600">
                    {certificate ? `${certificate.name} (${(certificate.size / 1024).toFixed(0)} KB)` : "PDF or image, up to 10 MB"}
                  </span>
                </div>
              </div>
              <div className="border-t border-stone-200 pt-4 text-sm text-stone-600">
                {account.company_name || "Your company"} · {account.brand === "okghumo" ? "OkGhumo" : "BucketListt"} · {locations.length} location
                {locations.length > 1 ? "s" : ""} · {activities.length} activit{activities.length > 1 ? "ies" : "y"}
                <p className="mt-1 text-stone-500">Your account will be reviewed before Bookie starts answering for you.</p>
              </div>
            </div>
          )}

          {error && <p className="mt-5 text-sm text-red-700">{error}</p>}

          <div className="mt-8 flex max-w-2xl items-center gap-3 border-t border-stone-200 pt-5">
            {step > 0 && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((s) => s - 1);
                }}
                className="btn-outline"
              >
                Back
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={next} className="btn-dark">
                Continue
              </button>
            ) : (
              <button type="button" onClick={submit} disabled={submitting} className="btn-primary">
                {submitting ? "Creating account…" : "Create account"}
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

const HEADINGS = [
  { title: "Create your account", sub: "You'll use this email and password to log in." },
  { title: "About your business", sub: "Shown to customers when they ask about you." },
  { title: "Where you operate", sub: "Coordinates are used for weather alerts." },
  { title: "Your activities", sub: "Bookie only ever quotes the prices and slots you enter here." },
  { title: "Rules", sub: "Enforced by code, not by the AI. Leave a field blank for no limit." },
  { title: "Guidelines and certificate", sub: "Last step." },
];

function RulesEditor({ rules, onChange }: { rules: Rules; onChange: (k: keyof Rules, v: string) => void }) {
  const n = (k: keyof Rules, label: string, suffix?: string) => <NumberField label={label} value={rules[k]} onChange={(v) => onChange(k, v)} suffix={suffix} />;
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="eyebrow mb-3">Who can join</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {n("min_age", "Min age", "years")}
          {n("max_age", "Max age", "years")}
          {n("max_weight_kg", "Max weight", "kg")}
          {n("min_group", "Min group", "people")}
          {n("max_group", "Max group", "people")}
        </div>
      </fieldset>
      <fieldset>
        <legend className="eyebrow mb-3">Cancelling and rescheduling</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {n("cancel_free_hours", "Free cancellation until", "hrs before")}
          {n("refund_percent_after_window", "Refund after that", "%")}
          {n("reschedule_free_hours", "Free reschedule until", "hrs before")}
          {n("reschedule_fee", "Reschedule fee after that", "₹")}
        </div>
      </fieldset>
      <fieldset>
        <legend className="eyebrow mb-3">Weather limits</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {n("max_wind_kmh", "Max wind", "km/h")}
          {n("max_rain_mm", "Max rain", "mm/hr")}
        </div>
      </fieldset>
      <Field label="Notes for Bookie" hint="Free text. Shared with customers as information, not enforced.">
        <textarea rows={2} className="input" value={rules.extra_notes} onChange={(e) => onChange("extra_notes", e.target.value)} placeholder="Govt photo ID mandatory. GoPro ₹500 extra." />
      </Field>
    </div>
  );
}

function parseSlots(s: string): string[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter((x) => /^\d{1,2}:\d{2}$/.test(x))
    .map((x) => x.padStart(5, "0"));
}
