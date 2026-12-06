// lib/dbUpgrade.ts
// v6 added a few columns (mood memory, memes in chat). This checks for them and, if SUPABASE_DB_URL
// is set, adds them automatically (safe: "add column if not exists", nothing is deleted).
// Without SUPABASE_DB_URL the app still works; mood memory just stays off until you run upgrade-v6.sql.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { supabase } from "./supabase";

let state: "unknown" | "ok" | "missing" = "unknown";
let pending: Promise<boolean> | null = null;

async function columnsExist(): Promise<boolean> {
  const [a, b] = await Promise.all([
    supabase().from("customers").select("vibe, fun_mode").limit(1),
    supabase().from("conversations").select("media_url, media_type").limit(1),
  ]);
  return !a.error && !b.error;
}

async function runUpgrade(file = "upgrade-v6.sql"): Promise<void> {
  const raw = process.env.SUPABASE_DB_URL;
  if (!raw) throw new Error("SUPABASE_DB_URL not set");
  const url = new URL(raw);
  const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
  url.searchParams.delete("sslmode");
  const db = new Client({ connectionString: url.toString(), ssl: isLocal ? false : { rejectUnauthorized: false } });
  const sql = await readFile(path.join(process.cwd(), "supabase", file), "utf8");
  await db.connect();
  try {
    await db.query(sql);
  } finally {
    await db.end();
  }
  await new Promise((r) => setTimeout(r, 1500)); // let the Supabase API reload its schema
}

/** True when the v6 columns are there (upgrading automatically if possible). Never throws. */
export async function hasV6Columns(): Promise<boolean> {
  if (state === "ok") return true;
  if (pending) return pending;
  pending = (async () => {
    try {
      if (await columnsExist()) return ((state = "ok"), true);
      if (process.env.SUPABASE_DB_URL) {
        console.log("[bookie] Adding v6 columns (supabase/upgrade-v6.sql)...");
        await runUpgrade();
        if (await columnsExist()) {
          console.log("[bookie] v6 columns added.");
          return ((state = "ok"), true);
        }
      }
      state = "missing";
      return false;
    } catch (e) {
      console.error("[bookie] v6 upgrade check failed:", e instanceof Error ? e.message : e);
      state = "missing";
      return false;
    } finally {
      // Re-check missing state on the next call after 30s (e.g. user ran the SQL by hand).
      if (state === "missing") setTimeout(() => (state = "unknown"), 30_000);
      pending = null;
    }
  })();
  return pending;
}

// ---- v7: operators.theme (dashboard colours, name, logo) ----
let themeState: "unknown" | "ok" | "missing" = "unknown";
let themePending: Promise<boolean> | null = null;

/** True when operators.theme exists (adding it automatically if SUPABASE_DB_URL is set). Never throws. */
export async function hasThemeColumn(): Promise<boolean> {
  if (themeState === "ok") return true;
  if (themeState === "missing") return false;
  if (themePending) return themePending;
  const exists = async () => !(await supabase().from("operators").select("theme").limit(1)).error;
  themePending = (async () => {
    try {
      if (await exists()) return ((themeState = "ok"), true);
      if (process.env.SUPABASE_DB_URL) {
        console.log("[bookie] Adding operators.theme (supabase/upgrade-v7.sql)...");
        await runUpgrade("upgrade-v7.sql");
        if (await exists()) return ((themeState = "ok"), true);
      }
      themeState = "missing";
      return false;
    } catch (e) {
      console.error("[bookie] v7 upgrade check failed:", e instanceof Error ? e.message : e);
      themeState = "missing";
      return false;
    } finally {
      if (themeState === "missing") setTimeout(() => (themeState = "unknown"), 30_000);
      themePending = null;
    }
  })();
  return themePending;
}
