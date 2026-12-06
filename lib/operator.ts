// lib/operator.ts
// The operator using the dashboard = the logged-in operator (only once approved).
import "server-only";
import { getSessionOperator } from "./auth";
import type { Operator } from "./supabase";

export async function getOperatorContext(): Promise<{ current: Operator | null }> {
  const op = await getSessionOperator();
  return { current: op && op.status === "approved" ? op : null };
}
