// lib/themeStore.ts
// Loads/saves an operator's dashboard look. Saved to operators.theme when that column exists,
// and always to cookies too, so it still works before upgrade-v7.sql has been run.
import "server-only";
import { cookies } from "next/headers";
import { hasThemeColumn } from "./dbUpgrade";
import { supabase } from "./supabase";
import { cleanTheme, DEFAULT_THEME, type Theme } from "./theme";

const THEME_COOKIE = "bookie_theme";
const LOGO_COOKIE = "bookie_logo";
const YEAR = 60 * 60 * 24 * 365;

export async function getTheme(operatorId: string): Promise<Theme> {
  if (await hasThemeColumn()) {
    const { data } = await supabase().from("operators").select("theme").eq("id", operatorId).maybeSingle();
    if (data?.theme) return cleanTheme(data.theme);
  }
  const jar = await cookies();
  try {
    const raw = JSON.parse(jar.get(THEME_COOKIE)?.value ?? "null");
    if (raw?.op !== operatorId) return DEFAULT_THEME;
    const logoRaw = jar.get(LOGO_COOKIE)?.value ?? "";
    const logo = logoRaw.startsWith(operatorId + "|") ? logoRaw.slice(operatorId.length + 1) : undefined;
    return cleanTheme({ ...raw, logo });
  } catch {
    return DEFAULT_THEME;
  }
}

/** Saves and returns where it went: "account" (database) or "browser" (cookies only). */
export async function saveTheme(operatorId: string, input: unknown): Promise<{ theme: Theme; savedTo: "account" | "browser" }> {
  const theme = cleanTheme(input);
  let savedTo: "account" | "browser" = "browser";
  if (await hasThemeColumn()) {
    const { error } = await supabase().from("operators").update({ theme }).eq("id", operatorId);
    if (!error) savedTo = "account";
  }
  const jar = await cookies();
  const opts = { path: "/", maxAge: YEAR, sameSite: "lax" as const };
  jar.set(THEME_COOKIE, JSON.stringify({ op: operatorId, accent: theme.accent, sidebar: theme.sidebar, name: theme.name ?? "" }), opts);
  const logoValue = theme.logo ? `${operatorId}|${theme.logo}` : "";
  if (logoValue && logoValue.length < 3800) jar.set(LOGO_COOKIE, logoValue, opts);
  else jar.set(LOGO_COOKIE, "", { path: "/", maxAge: 0 });
  return { theme, savedTo };
}
