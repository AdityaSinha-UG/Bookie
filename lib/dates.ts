// lib/dates.ts
// Date helpers. The business runs on India time (IST, UTC+5:30).

const TZ = "Asia/Kolkata";

/** YYYY-MM-DD for a Date, in IST. */
export function isoDateIST(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function todayIST(): string {
  return isoDateIST(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** This weekend's Saturday + Sunday (Sunday counts the Saturday before it). */
export function weekendIST(): { sat: string; sun: string } {
  const today = todayIST();
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sun ... 6 = Sat
  const sat = dow === 0 ? addDays(today, -1) : addDays(today, 6 - dow);
  return { sat, sun: addDays(sat, 1) };
}

/** "Sat, 5 Dec" */
export function prettyDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** "07:00" -> "7:00 AM" */
export function prettySlot(slot: string): string {
  const [h, m] = slot.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function inr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} days ago`;
}
