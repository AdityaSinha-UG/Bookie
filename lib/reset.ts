// lib/reset.ts
// Wipes the database and reloads supabase/schema.sql + seed.sql + demo-operators.sql.
// Uses a direct Postgres connection (SUPABASE_DB_URL) because the Supabase JS client can't run raw SQL.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

export async function resetDemoData() {
  const raw = process.env.SUPABASE_DB_URL;
  if (!raw) {
    throw new Error(
      "SUPABASE_DB_URL is not set. In Supabase: Connect -> Session pooler -> copy the URI into .env.local",
    );
  }

  const url = new URL(raw);
  const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
  url.searchParams.delete("sslmode"); // we set SSL below; Supabase's pooler cert isn't in Node's CA store

  const db = new Client({
    connectionString: url.toString(),
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  const dir = path.join(process.cwd(), "supabase");
  const schema = await readFile(path.join(dir, "schema.sql"), "utf8");
  const seed = await readFile(path.join(dir, "seed.sql"), "utf8");
  const more = await readFile(path.join(dir, "demo-operators.sql"), "utf8");

  await db.connect();
  try {
    await db.query("set client_min_messages to warning");
    await db.query(schema);
    await db.query(seed);
    await db.query(more);
    await db.query("notify pgrst, 'reload schema'");
  } finally {
    await db.end();
  }
}
