// app/phone/page.tsx
// Demo phone: a messaging app in a phone frame, talking to the real Bookie.
// Put it next to the dashboard: approvals, polished operator messages, missed calls and
// weather alerts from the dashboard pop up here live.
import { connection } from "next/server";
import type { Metadata } from "next";
import { supabase } from "@/lib/supabase";
import { PhoneSim } from "./PhoneSim";

export const metadata: Metadata = { title: "Bookie · Phone demo" };

export default async function PhonePage() {
  await connection();
  const { data } = await supabase().from("customers").select("phone, name").order("created_at", { ascending: true }).limit(30);
  return <PhoneSim customers={data ?? []} />;
}
