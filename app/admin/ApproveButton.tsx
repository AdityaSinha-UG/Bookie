// app/admin/ApproveButton.tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, startTransition } from "react";
import { readJson } from "@/lib/readJson";

export function ApproveButton({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  async function approve() {
    setState("loading");
    const res = await fetch(`/api/operators/${id}/approve`, { method: "POST" });
    if (!res.ok) {
      const json = await readJson(res);
      alert(json.error ?? "Approve failed");
      return setState("error");
    }
    startTransition(() => router.refresh());
  }

  return (
    <button onClick={approve} disabled={state === "loading"} className="btn-dark">
      {state === "loading" ? "Approving…" : state === "error" ? "Failed, retry" : "Approve"}
    </button>
  );
}
