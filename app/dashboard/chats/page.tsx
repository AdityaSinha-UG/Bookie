// app/dashboard/chats/page.tsx
// Every customer's chat with Bookie. Read it, write in yourself, or pause Bookie.
import { Suspense } from "react";
import { connection } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { AddCustomer } from "@/components/AddCustomer";
import { ResetChats } from "@/components/ResetChats";
import { ChatsClient } from "./ChatsClient";

export default async function ChatsPage() {
  await connection();
  const { current } = await getOperatorContext();
  if (!current) return null;
  return (
    <div className="fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-navy">Chats</h1>
        <div className="flex items-center gap-2">
          <ResetChats className="btn-ghost text-sm" />
          <AddCustomer />
        </div>
      </div>
      <p className="mt-1 hidden text-sm text-stone-600 sm:block">
        Read any customer&apos;s chat with Bookie and write to them yourself. Your message reaches them marked as from {current.company_name}.
      </p>
      <Suspense fallback={<div className="panel mt-5 h-[480px]" />}>
        <ChatsClient companyName={current.company_name} />
      </Suspense>
    </div>
  );
}
