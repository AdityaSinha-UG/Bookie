// lib/supabase.ts
// Server-side Supabase client using the service role key.
// NEVER import this into a client component: the service role key bypasses all security.
import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export const CERT_BUCKET = "certificates";

// ---- Shared row types ----

export type Brand = "bucketlistt" | "okghumo";
export type ActivityType =
  | "skydiving"
  | "rafting"
  | "paragliding"
  | "trekking"
  | "bungee"
  | "scuba"
  | "camping"
  | "other";

export const ACTIVITY_TYPES: ActivityType[] = [
  "skydiving",
  "rafting",
  "paragliding",
  "trekking",
  "bungee",
  "scuba",
  "camping",
  "other",
];

export type Operator = {
  id: string;
  company_name: string;
  brand: Brand;
  description: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  certificate_url: string | null;
  status: "pending" | "approved";
  guidelines_text: string | null;
  created_at: string;
};

export type Activity = {
  id: string;
  operator_id: string;
  name: string;
  type: ActivityType;
  location_name: string | null;
  lat: number | null;
  lng: number | null;
  price_per_person: number;
  duration_mins: number;
  slots_per_day: string[];
  capacity_per_slot: number;
};

export type ActivityRules = {
  activity_id: string;
  min_age: number | null;
  max_age: number | null;
  max_weight_kg: number | null;
  min_group: number | null;
  max_group: number | null;
  cancel_free_hours: number | null;
  reschedule_free_hours: number | null;
  reschedule_fee: number | null;
  refund_percent_after_window: number | null;
  max_wind_kmh: number | null;
  max_rain_mm: number | null;
  extra_notes: string | null;
};

export type Customer = {
  id: string;
  phone: string;
  name: string | null;
  language: string | null;
  preferences: Record<string, unknown>;
  memory_summary: string | null;
  whatsapp_opt_in: boolean;
  created_at: string;
  // v6 fun layer (optional so older rows/types still work)
  vibe?: string;
  vibe_score?: number;
  fun_mode?: boolean;
  msg_count?: number;
  haggle_count?: number;
  timepass_count?: number;
  playful_count?: number;
  rude_count?: number;
  respect_count?: number;
  perk_percent?: number;
  perk_note?: string | null;
};

export type PaymentStatus = "paid" | "partial" | "pending" | "refunded";
export type BookingStatus = "confirmed" | "rescheduled" | "cancelled";

export type Booking = {
  id: string;
  customer_id: string;
  activity_id: string;
  date: string; // YYYY-MM-DD
  slot: string; // HH:MM
  group_size: number;
  ages: number[];
  total_amount: number;
  payment_status: PaymentStatus;
  status: BookingStatus;
  link_token: string;
  created_at: string;
};

export type InboxTask = {
  id: string;
  operator_id: string | null;
  customer_id: string | null;
  booking_id: string | null;
  type: "approval" | "flagged" | "weather";
  title: string;
  details: string | null;
  status: "open" | "approved" | "declined" | "resolved";
  operator_reply: string | null;
  created_at: string;
};
