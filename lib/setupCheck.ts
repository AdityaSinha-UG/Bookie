// lib/setupCheck.ts
// Checks .env.local and the Supabase tables. Shown on the login page and at GET /api/health,
// and printed in the terminal when `npm run dev` starts.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { explainError } from "./apiErrors";

export type SetupProblem = { what: string; fix: string };

function keyRole(key: string): string | null {
  if (key.startsWith("sb_secret_")) return "service_role";
  if (key.startsWith("sb_publishable_")) return "anon";
  const part = key.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")).role ?? null;
  } catch {
    return null;
  }
}

export async function checkSetup(): Promise<SetupProblem[]> {
  const problems: SetupProblem[] = [];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url) problems.push({ what: "NEXT_PUBLIC_SUPABASE_URL is empty", fix: "Supabase > Project Settings > API > Project URL, paste into .env.local" });
  else if (!/^https?:\/\/.+/.test(url)) problems.push({ what: "NEXT_PUBLIC_SUPABASE_URL is not a URL", fix: "It should look like https://xxxx.supabase.co" });
  if (!key) problems.push({ what: "SUPABASE_SERVICE_ROLE_KEY is empty", fix: "Supabase > Project Settings > API Keys > service_role / secret key" });
  else if (keyRole(key) === "anon")
    problems.push({
      what: "SUPABASE_SERVICE_ROLE_KEY is the anon / publishable key",
      fix: "Use the service_role key (legacy tab) or a secret key starting with sb_secret_. Not NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    });
  if (problems.length) return problems;

  try {
    const db = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await db.from("operators").select("id, password_hash").limit(1);
    if (error) {
      problems.push({ what: "Supabase database check failed", fix: explainError(error) });
    } else {
      const { count } = await db.from("operators").select("id", { count: "exact", head: true });
      if (!count) problems.push({ what: "No demo data yet", fix: "Run npm run reset, or paste supabase/seed.sql into the SQL Editor (you can still sign up without it)." });
    }
  } catch (e) {
    problems.push({ what: "Can't reach Supabase", fix: explainError(e) });
  }
  return problems;
}
