// scripts/reset-demo.ts
// Wipe + reseed the database for a clean demo run.
// Usage: npm run reset   (reads .env.local)
import { resetDemoData } from "../lib/reset";

async function main() {
  const started = Date.now();
  console.log("Resetting Bookie demo data...");
  await resetDemoData();
  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s. Schema + seed loaded.`);
}

main().catch((err) => {
  console.error("Reset failed:", err.message ?? err);
  process.exit(1);
});
