// lib/auth.ts
// Simple email + password auth for operators.
// Passwords: scrypt hash. Session: signed cookie holding the operator id (no extra tables, no extra services).
import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { supabase, type Operator } from "./supabase";

export const SESSION_COOKIE = "bookie_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// Columns safe to send around (never the password hash).
export const OPERATOR_COLUMNS =
  "id, company_name, brand, description, phone, email, city, address, certificate_url, status, guidelines_text, created_at";

export function hashPassword(password: string): string {
  const salt = randomBytes(8).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 32).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return timingSafeEqual(expected, actual);
}

function secret() {
  const s = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY (or SESSION_SECRET) in .env.local");
  return s;
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export async function startSession(operatorId: string) {
  (await cookies()).set(SESSION_COOKIE, `${operatorId}.${sign(operatorId)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  // Expire the cookie
  (await cookies()).set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
}

/** The logged-in operator (any status), or null. */
export async function getSessionOperator(): Promise<Operator | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot < 1) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const good = sign(id);
  if (sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  const { data } = await supabase().from("operators").select(OPERATOR_COLUMNS).eq("id", id).maybeSingle();
  return (data as Operator) ?? null;
}
