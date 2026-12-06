// app/api/operators/route.ts
//   GET  -> list operators (with activity count)
//   POST -> operator signup (multipart form: "data" = JSON, "certificate" = file). Creates status = pending.

import { withErrors } from "@/lib/apiErrors";
import { NextRequest, NextResponse } from "next/server";
import { hashPassword, OPERATOR_COLUMNS, startSession } from "@/lib/auth";
import { ACTIVITY_TYPES, CERT_BUCKET, supabase } from "@/lib/supabase";

type RulesInput = {
  min_age?: number | null;
  max_age?: number | null;
  max_weight_kg?: number | null;
  min_group?: number | null;
  max_group?: number | null;
  cancel_free_hours?: number | null;
  reschedule_free_hours?: number | null;
  reschedule_fee?: number | null;
  refund_percent_after_window?: number | null;
  max_wind_kmh?: number | null;
  max_rain_mm?: number | null;
  extra_notes?: string | null;
};

type ActivityInput = {
  name: string;
  type: string;
  location_name: string;
  lat: number | null;
  lng: number | null;
  price_per_person: number;
  duration_mins: number;
  slots_per_day: string[];
  capacity_per_slot: number;
  rules: RulesInput;
};

type SignupPayload = {
  company_name: string;
  brand: "bucketlistt" | "okghumo";
  description?: string;
  phone?: string;
  email?: string;
  password?: string;
  city?: string;
  address?: string;
  guidelines_text?: string;
  activities: ActivityInput[];
};

const num = (v: unknown) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

async function handleGET() {
  const { data, error } = await supabase()
    .from("operators")
    .select(`${OPERATOR_COLUMNS}, activities(count)`)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ operators: data });
}

async function handlePOST(req: NextRequest) {
  let payload: SignupPayload;
  let certificate: File | null = null;
  try {
    const form = await req.formData();
    payload = JSON.parse(String(form.get("data") ?? "{}"));
    const file = form.get("certificate");
    if (file && typeof file !== "string" && file.size > 0) certificate = file;
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  // ---- validation (keep it simple) ----
  if (!payload.company_name?.trim()) return NextResponse.json({ error: "Company name is required" }, { status: 400 });
  const email = payload.email?.trim().toLowerCase() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
  if ((payload.password ?? "").length < 6)
    return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
  if (!["bucketlistt", "okghumo"].includes(payload.brand))
    return NextResponse.json({ error: "Brand must be BucketListt or OkGhumo" }, { status: 400 });
  if (!Array.isArray(payload.activities) || payload.activities.length === 0)
    return NextResponse.json({ error: "Add at least one activity" }, { status: 400 });
  for (const a of payload.activities) {
    if (!a.name?.trim()) return NextResponse.json({ error: "Every activity needs a name" }, { status: 400 });
    if (!a.slots_per_day?.length)
      return NextResponse.json({ error: `"${a.name}" needs at least one time slot` }, { status: 400 });
  }
  if (certificate && certificate.size > 10 * 1024 * 1024)
    return NextResponse.json({ error: "Certificate must be under 10 MB" }, { status: 400 });

  const db = supabase();

  const { data: taken, error: takenErr } = await db.from("operators").select("id").ilike("email", email).maybeSingle();
  if (takenErr) throw takenErr;
  if (taken) return NextResponse.json({ error: "An account with this email already exists. Log in instead." }, { status: 409 });

  // ---- 1. upload certificate ----
  let certificate_url: string | null = null;
  if (certificate) {
    const safeName = certificate.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `${crypto.randomUUID()}/${safeName}`;
    const { error: upErr } = await db.storage
      .from(CERT_BUCKET)
      .upload(objectPath, certificate, { contentType: certificate.type || "application/octet-stream" });
    if (upErr) return NextResponse.json({ error: `Certificate upload failed: ${upErr.message}` }, { status: 500 });
    certificate_url = db.storage.from(CERT_BUCKET).getPublicUrl(objectPath).data.publicUrl;
  }

  // ---- 2. operator ----
  const { data: operator, error: opErr } = await db
    .from("operators")
    .insert({
      company_name: payload.company_name.trim(),
      brand: payload.brand,
      description: payload.description?.trim() || null,
      phone: payload.phone?.replace(/[^\d]/g, "") || null,
      email,
      password_hash: hashPassword(payload.password!),
      city: payload.city?.trim() || null,
      address: payload.address?.trim() || null,
      guidelines_text: payload.guidelines_text?.trim() || null,
      certificate_url,
      status: "pending",
    })
    .select("id, status")
    .single();
  if (opErr || !operator) return NextResponse.json({ error: opErr?.message ?? "Could not create operator" }, { status: 500 });

  // ---- 3. activities + rules ----
  const { data: acts, error: actErr } = await db
    .from("activities")
    .insert(
      payload.activities.map((a) => ({
        operator_id: operator.id,
        name: a.name.trim(),
        type: ACTIVITY_TYPES.includes(a.type as never) ? a.type : "other",
        location_name: a.location_name || null,
        lat: num(a.lat),
        lng: num(a.lng),
        price_per_person: num(a.price_per_person) ?? 0,
        duration_mins: num(a.duration_mins) ?? 60,
        slots_per_day: a.slots_per_day,
        capacity_per_slot: num(a.capacity_per_slot) ?? 10,
      })),
    )
    .select("id");

  if (actErr || !acts) {
    await db.from("operators").delete().eq("id", operator.id); // roll back
    return NextResponse.json({ error: actErr?.message ?? "Could not save activities" }, { status: 500 });
  }

  const { error: rulesErr } = await db.from("activity_rules").insert(
    acts.map((row, i) => {
      const r = payload.activities[i].rules ?? {};
      return {
        activity_id: row.id,
        min_age: num(r.min_age),
        max_age: num(r.max_age),
        max_weight_kg: num(r.max_weight_kg),
        min_group: num(r.min_group) ?? 1,
        max_group: num(r.max_group),
        cancel_free_hours: num(r.cancel_free_hours) ?? 24,
        reschedule_free_hours: num(r.reschedule_free_hours) ?? 24,
        reschedule_fee: num(r.reschedule_fee) ?? 0,
        refund_percent_after_window: num(r.refund_percent_after_window) ?? 0,
        max_wind_kmh: num(r.max_wind_kmh),
        max_rain_mm: num(r.max_rain_mm),
        extra_notes: r.extra_notes?.trim() || null,
      };
    }),
  );
  if (rulesErr) {
    await db.from("operators").delete().eq("id", operator.id);
    return NextResponse.json({ error: rulesErr.message }, { status: 500 });
  }

  await startSession(operator.id); // signed in straight away; dashboard shows "under review" until approved
  return NextResponse.json({ id: operator.id, status: operator.status });
}

export const GET = withErrors(handleGET);
export const POST = withErrors(handlePOST);
