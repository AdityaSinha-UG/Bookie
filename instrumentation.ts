// instrumentation.ts
// Runs once when the server starts and prints a setup report in the terminal.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkSetup } = await import("./lib/setupCheck");
  const problems = await checkSetup().catch((e) => [{ what: "Setup check crashed", fix: String(e) }]);
  if (!problems.length) {
    const { hasV6Columns } = await import("./lib/dbUpgrade");
    if (!(await hasV6Columns()))
      console.warn("[bookie] Mood memory is off until you run supabase/upgrade-v6.sql in the Supabase SQL Editor (chat still works).");
    const brain = process.env.GEMINI_API_KEY?.trim() ? "Gemini" : process.env.ANTHROPIC_API_KEY?.trim() ? "Claude" : "built-in rules (no AI key)";
    console.log(`\n[bookie] Setup OK: Supabase connected, tables found. Bookie replies with: ${brain}\n`);
    return;
  }
  console.warn("\n[bookie] Setup problems:");
  for (const p of problems) console.warn(`  - ${p.what}\n    Fix: ${p.fix}`);
  console.warn("  After fixing .env.local, stop and restart npm run dev.\n");
}
