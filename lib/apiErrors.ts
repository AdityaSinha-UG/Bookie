// lib/apiErrors.ts
// Turns raw Supabase / Postgres / network errors into a sentence that says what to fix,
// and wraps API route handlers so they ALWAYS answer with JSON ({ error }) instead of an empty 500.
import "server-only";
import { NextResponse } from "next/server";

export function explainError(raw: unknown): string {
  const msg =
    raw instanceof Error
      ? raw.message + (raw.cause instanceof Error ? ` (${raw.cause.message})` : "")
      : typeof raw === "object" && raw && "message" in raw
        ? String((raw as { message: unknown }).message)
        : String(raw);
  const m = msg.toLowerCase();

  if (m.includes("must be set in .env.local")) return msg;
  if (m.includes("invalid api key") || m.includes("jwt") || m.includes("no api key"))
    return "Supabase rejected the key. Put the service_role / secret key (not the anon or publishable key) in SUPABASE_SERVICE_ROLE_KEY, then restart npm run dev.";
  if (m.includes("row-level security"))
    return "Supabase blocked the write. SUPABASE_SERVICE_ROLE_KEY looks like the anon/publishable key. Use the service_role / secret key (Project Settings > API Keys), then restart npm run dev.";
  if (m.includes("permission denied"))
    return "Supabase said permission denied. Check SUPABASE_SERVICE_ROLE_KEY is the service_role / secret key, then run npm run reset (or re-run supabase/schema.sql) so the tables get the right grants.";
  if (m.includes("could not find the table") || m.includes("does not exist") && m.includes("relation"))
    return "The Bookie tables are missing in Supabase. Run npm run reset, or paste supabase/schema.sql then supabase/seed.sql into Supabase > SQL Editor and click Run.";
  if (m.includes("could not find the") && m.includes("column") || m.includes("column") && m.includes("does not exist"))
    return "Your Supabase tables are from an older version of Bookie. Run npm run reset (or re-run supabase/schema.sql then supabase/seed.sql in the SQL Editor).";
  if (m.includes("bucket not found"))
    return "The 'certificates' storage bucket is missing. Run npm run reset, or re-run supabase/schema.sql in the SQL Editor.";
  if (m.includes("fetch failed") || m.includes("enotfound") || m.includes("econnrefused") || m.includes("invalid url"))
    return "Can't reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL in .env.local (it looks like https://xxxx.supabase.co), then restart npm run dev.";
  return msg || "Unknown server error";
}

/** Throw this from a route when a Supabase call returns { error }. */
export function check<T extends { error: unknown }>(res: T): T {
  if (res.error) throw res.error instanceof Error ? res.error : new Error(explainError(res.error));
  return res;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withErrors<A extends any[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      const res = await handler(...args);
      // Make 5xx JSON errors readable too.
      if (res.status >= 500 && res.headers.get("content-type")?.includes("application/json")) {
        const body = await res.clone().json().catch(() => null);
        if (body && typeof body.error === "string") {
          return NextResponse.json({ ...body, error: explainError(body.error) }, { status: res.status });
        }
      }
      return res;
    } catch (e) {
      console.error("[bookie api]", e);
      return NextResponse.json({ error: explainError(e) }, { status: 500 });
    }
  };
}
