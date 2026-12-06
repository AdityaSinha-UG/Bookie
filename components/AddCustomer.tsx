// components/AddCustomer.tsx
// "+ Add customer" button and form. After saving it opens the chat with that customer.
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { readJson } from "@/lib/readJson";

export function AddCustomer({ className = "btn-primary" }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", language: "en", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't add the customer");
      setOpen(false);
      setForm({ name: "", phone: "", language: "en", notes: "" });
      router.push(`/dashboard/chats?c=${json.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add the customer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        + Add customer
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
          <form
            onSubmit={save}
            onClick={(e) => e.stopPropagation()}
            className="sheet-up pb-safe w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-xl"
            aria-label="Add customer"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold">Add a customer</h3>
                <p className="text-sm text-stone-500">A walk-in, a phone call, or you playing the customer in a demo. Their chat opens right away.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-sm text-stone-500 hover:text-ink">
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="ac-name">Name</label>
                <input id="ac-name" className="input" required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Neha Sharma" autoFocus />
              </div>
              <div>
                <label className="label" htmlFor="ac-phone">WhatsApp number <span className="font-normal text-stone-400">(optional)</span></label>
                <input id="ac-phone" className="input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="98765 43210, or leave blank / XXX for a demo" />
                <p className="mt-1 text-[11.5px] text-stone-500">Just testing? Type anything, even XXX. Bookie gives them a demo number.</p>
              </div>
              <div>
                <label className="label" htmlFor="ac-lang">Language</label>
                <select id="ac-lang" className="input" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                  <option value="en">English</option>
                  <option value="hinglish">Hinglish</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ac-notes">Notes for Bookie (optional)</label>
                <textarea id="ac-notes" className="input" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Called about rafting for 5 people next weekend" />
              </div>
            </div>
            {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary">
                {busy ? "Saving…" : "Save and open chat"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
