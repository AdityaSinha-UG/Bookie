// app/admin/page.tsx
// BucketListt / OkGhumo admin: review and approve operator signups. (Not linked from the operator app.)
import { connection } from "next/server";
import { SimpleHeader } from "@/components/Wordmark";
import { OPERATOR_COLUMNS } from "@/lib/auth";
import { timeAgo } from "@/lib/dates";
import { supabase, type Activity, type Operator } from "@/lib/supabase";
import { ApproveButton } from "./ApproveButton";

type OperatorRow = Operator & { activities: Pick<Activity, "id" | "name" | "type" | "price_per_person">[] };

const brandName = (b: string) => (b === "okghumo" ? "OkGhumo" : "BucketListt");

export default async function AdminPage() {
  await connection();

  const { data, error } = await supabase()
    .from("operators")
    .select(`${OPERATOR_COLUMNS}, activities(id, name, type, price_per_person)`)
    .order("created_at", { ascending: false });

  const operators = (data ?? []) as unknown as OperatorRow[];
  const pending = operators.filter((o) => o.status === "pending");
  const approved = operators.filter((o) => o.status === "approved");

  return (
    <>
      <SimpleHeader right={<span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">Admin</span>} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Operator approvals</h1>
        <p className="mt-1 text-stone-600">Bookie only answers for approved operators.</p>

        {error && <p className="mt-6 text-sm text-red-700">Database error: {error.message}</p>}

        <h2 className="mt-10 text-sm font-semibold">
          Waiting for review <span className="ml-1 font-normal text-stone-500">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="mt-3 border-t border-stone-200 pt-4 text-sm text-stone-500">Nothing to review.</p>
        ) : (
          <div className="mt-3 divide-y divide-stone-200 border-y border-stone-200">
            {pending.map((op) => (
              <article key={op.id} className="grid gap-4 py-5 md:grid-cols-[1fr_1fr_auto]">
                <div>
                  <div className="font-semibold">{op.company_name}</div>
                  <div className="text-sm text-stone-500">
                    {brandName(op.brand)} · {op.city ?? "No city"} · signed up {timeAgo(op.created_at)}
                  </div>
                  {op.description && <p className="mt-2 text-sm text-stone-700">{op.description}</p>}
                  <div className="mt-2 text-sm text-stone-600">
                    {op.email} · <span className="font-mono">+{op.phone}</span>
                  </div>
                  <div className="mt-1 text-sm">
                    {op.certificate_url ? (
                      <a href={op.certificate_url} target="_blank" rel="noreferrer" className="underline decoration-brand decoration-2 underline-offset-4">
                        View certificate
                      </a>
                    ) : (
                      <span className="text-red-700">No certificate uploaded</span>
                    )}
                  </div>
                </div>
                <ul className="text-sm">
                  {op.activities.map((a) => (
                    <li key={a.id} className="flex justify-between gap-3 border-b border-dashed border-stone-200 py-1 last:border-0">
                      <span>{a.name}</span>
                      <span className="whitespace-nowrap text-stone-500">₹{a.price_per_person.toLocaleString("en-IN")}</span>
                    </li>
                  ))}
                </ul>
                <div>
                  <ApproveButton id={op.id} />
                </div>
              </article>
            ))}
          </div>
        )}

        <h2 className="mt-12 text-sm font-semibold">
          Live <span className="ml-1 font-normal text-stone-500">{approved.length}</span>
        </h2>
        <table className="mt-3 w-full border-t border-stone-200 text-left text-sm">
          <thead className="text-stone-500">
            <tr className="border-b border-stone-200">
              <th className="py-2 pr-4 font-medium">Operator</th>
              <th className="py-2 pr-4 font-medium">Platform</th>
              <th className="py-2 pr-4 font-medium">City</th>
              <th className="py-2 pr-4 font-medium">Login email</th>
              <th className="py-2 font-medium">Activities</th>
            </tr>
          </thead>
          <tbody>
            {approved.map((op) => (
              <tr key={op.id} className="border-b border-stone-100">
                <td className="py-2.5 pr-4 font-medium">{op.company_name}</td>
                <td className="py-2.5 pr-4">{brandName(op.brand)}</td>
                <td className="py-2.5 pr-4 text-stone-600">{op.city ?? "—"}</td>
                <td className="py-2.5 pr-4 text-stone-600">{op.email}</td>
                <td className="py-2.5 text-stone-600">{[...new Set(op.activities.map((a) => a.type))].join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </main>
    </>
  );
}
