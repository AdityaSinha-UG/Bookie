// app/dashboard/customers/page.tsx
// Customers + Bookie's mood memory: how each one behaves, what fun level they get, perks earned.
import Link from "next/link";
import { connection } from "next/server";
import { supabase } from "@/lib/supabase";
import { AddCustomer } from "@/components/AddCustomer";
import { FunToggle } from "./FunToggle";
import { hasV6Columns } from "@/lib/dbUpgrade";
import { getOperatorContext } from "@/lib/operator";
import { customerScope } from "@/lib/scope";

const VIBE: Record<string, { label: string; cls: string; note: string }> = {
  chill: { label: "Chill", cls: "bg-green-50 text-green-800", note: "Respectful, gets good-vibes perks" },
  curious: { label: "Curious", cls: "bg-sky-50 text-sky-800", note: "Asking questions" },
  haggler: { label: "Haggler", cls: "bg-amber-50 text-amber-800", note: "Keeps asking for discounts" },
  timepass: { label: "Timepass", cls: "bg-violet-50 text-violet-800", note: "Chats for fun, no booking" },
  rude: { label: "Rude", cls: "bg-red-50 text-red-800", note: "Rude words" },
  confused: { label: "Confused", cls: "bg-stone-100 text-stone-700", note: "Needs simple help" },
  new: { label: "New", cls: "bg-stone-100 text-stone-600", note: "No messages yet" },
};

export default async function CustomersPage() {
  await connection();
  const { current } = await getOperatorContext();
  if (!current) return null;
  const upgraded = await hasV6Columns();
  const scope = await customerScope(current.id);
  const visible = [...scope.mine, ...scope.leads];
  type Row = {
    id: string;
    name: string | null;
    phone: string;
    vibe?: string;
    vibe_score?: number;
    fun_mode?: boolean;
    msg_count?: number;
    haggle_count?: number;
    perk_percent?: number;
    perk_note?: string | null;
  };
  const { data: rows } = upgraded
    ? await supabase()
        .from("customers")
        .select("id, name, phone, vibe, vibe_score, fun_mode, msg_count, haggle_count, timepass_count, perk_percent, perk_note")
        .in("id", visible.length ? visible : ["00000000-0000-0000-0000-000000000000"])
        .order("msg_count", { ascending: false })
        .limit(100)
    : await supabase()
        .from("customers")
        .select("id, name, phone")
        .in("id", visible.length ? visible : ["00000000-0000-0000-0000-000000000000"])
        .order("created_at")
        .limit(100);
  const data = (rows ?? []) as Row[];

  return (
    <div>
      <div className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-navy">Customers</h1>
          <AddCustomer />
        </div>
        <p className="mt-1 text-sm text-stone-600">
          Bookie remembers how each customer talks. Roasting only happens when someone is clearly playing along, never with respectful,
          confused or older customers. Turn fun off for anyone with the switch.
        </p>
      </div>
      {!upgraded && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Bookie is chatting fine, but mood memory isn&apos;t being saved yet. To turn it on, paste <code>supabase/upgrade-v6.sql</code> into
          Supabase &gt; SQL Editor and click Run (or add <code>SUPABASE_DB_URL</code> to .env.local and it happens automatically).
        </div>
      )}
      {/* Phones: one card per customer */}
      <ul className="stagger space-y-3 md:hidden">
        {data.map((c) => {
          const v = VIBE[c.vibe ?? "new"] ?? VIBE.new;
          const score = c.vibe_score ?? 0;
          return (
            <li key={c.id} className="panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/dashboard/chats?c=${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.name ?? "Unknown"} 💬</Link>
                  {scope.leads.has(c.id) && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">NEW LEAD</span>}
                  <div className="font-mono text-xs text-stone-500">+{c.phone}</div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${v.cls}`}>{v.label}</span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                  <div className={`h-full ${score >= 0 ? "bg-green-500" : "bg-red-500"}`} style={{ width: `${Math.min(100, Math.abs(score) * 10)}%` }} />
                </div>
                <span className="font-mono text-xs text-stone-600">{score > 0 ? `+${score}` : score}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
                <span>{c.msg_count ?? 0} messages</span>
                <span>{c.haggle_count ?? 0} discount asks</span>
                {(c.perk_percent ?? 0) > 0 && <span className="font-medium text-green-700">{c.perk_note}</span>}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3 text-sm">
                <span className="text-stone-600">Fun mode</span>
                {upgraded ? <FunToggle id={c.id} on={c.fun_mode !== false} /> : <span className="text-xs text-stone-400">after upgrade</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {(
        <div className="panel hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-stone-200 text-[13px] text-stone-500">
              <tr>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Mood</th>
                <th className="px-4 py-3 font-medium">Goodwill</th>
                <th className="px-4 py-3 font-medium">Messages</th>
                <th className="px-4 py-3 font-medium">Discount asks</th>
                <th className="px-4 py-3 font-medium">Perk</th>
                <th className="px-4 py-3 font-medium">Fun mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.map((c) => {
                const v = VIBE[c.vibe ?? "new"] ?? VIBE.new;
                const score = c.vibe_score ?? 0;
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/chats?c=${c.id}`} className="font-medium underline-offset-4 hover:text-brand-dark hover:underline" title="Open chat">
                        {c.name ?? "Unknown"} 💬
                      </Link>
                      {scope.leads.has(c.id) && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">NEW LEAD</span>}
                      <div className="font-mono text-xs text-stone-500">+{c.phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${v.cls}`}>{v.label}</span>
                      <div className="mt-1 text-xs text-stone-400">{v.note}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-stone-100">
                          <div className={`h-full ${score >= 0 ? "bg-green-500" : "bg-red-500"}`} style={{ width: `${Math.min(100, Math.abs(score) * 10)}%` }} />
                        </div>
                        <span className="font-mono text-xs text-stone-600">{score > 0 ? `+${score}` : score}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">{c.msg_count ?? 0}</td>
                    <td className="px-4 py-3">{c.haggle_count ?? 0}</td>
                    <td className="px-4 py-3 text-xs">
                      {(c.perk_percent ?? 0) > 0 ? <span className="font-medium text-green-700">{c.perk_note}</span> : <span className="text-stone-400">{c.perk_note ?? "—"}</span>}
                    </td>
                    <td className="px-4 py-3">
                      {upgraded ? <FunToggle id={c.id} on={c.fun_mode !== false} /> : <span className="text-xs text-stone-400">after upgrade</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
