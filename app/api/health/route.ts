// app/api/health/route.ts
// GET /api/health -> { ok, brain, problems[] }. Open it in the browser to see what's misconfigured.
// GET /api/health?test=1 also sends Gemini a tiny test message and reports the result.
import { NextRequest, NextResponse } from "next/server";
import { checkSetup } from "@/lib/setupCheck";
import { brainName } from "@/lib/llm";
import { geminiStatus, geminiText } from "@/lib/gemini";
import { hasV6Columns } from "@/lib/dbUpgrade";

export async function GET(req: NextRequest) {
  const problems = await checkSetup();
  const brain = brainName();
  let ai: string | undefined;
  if (brain === "gemini" && req.nextUrl.searchParams.get("test")) {
    try {
      const out = await geminiText("Reply with exactly: OK", "ping");
      ai = out ? `Gemini connected (${geminiStatus.model})` : "Gemini replied with nothing";
    } catch (e) {
      ai = e instanceof Error ? e.message : String(e);
    }
  }
  return NextResponse.json({
    ok: problems.length === 0,
    brain,
    ai,
    gemini_last_error: geminiStatus.lastError,
    mood_memory: problems.length ? undefined : (await hasV6Columns()) ? "on" : "off (run supabase/upgrade-v6.sql)",
    problems,
  });
}
