// app/dashboard/settings/SettingsForm.tsx
"use client";

import { useRouter } from "next/navigation";
import { startTransition, useRef, useState } from "react";
import { useLive } from "@/components/Live";
import { AiStatus } from "./AiStatus";
import { readJson } from "@/lib/readJson";
import { ACCENTS, DEFAULT_THEME, SIDEBARS, themeVars, type Theme } from "@/lib/theme";

/** Shrinks an uploaded image to a small square so it can be stored with the settings. */
function resizeLogo(file: File, size = 72): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => reject(new Error("That file isn't an image we can read"));
    img.src = url;
  });
}

function Swatches({ colors, value, onPick, label }: { colors: string[]; value: string; onPick: (c: string) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`${label} ${c}`}
          onClick={() => onPick(c)}
          className={`h-9 w-9 rounded-full transition hover:scale-110 ${value === c ? "ring-2 ring-offset-2 ring-stone-900" : "ring-1 ring-black/10"}`}
          style={{ background: c }}
        />
      ))}
      <label className="relative flex h-9 cursor-pointer items-center gap-2 rounded-full border border-dashed border-stone-300 px-3 text-xs text-stone-600 hover:bg-stone-50">
        <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: value }} />
        Custom
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Custom ${label}`} />
      </label>
    </div>
  );
}

export function SettingsForm({ initial, companyName }: { initial: Theme; companyName: string }) {
  const router = useRouter();
  const live = useLive();
  const [theme, setTheme] = useState<Theme>(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = theme.name || companyName;
  const initials = shown.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const norm = (t: Theme) => JSON.stringify([t.accent, t.sidebar, t.name?.trim() || "", t.logo || ""]);
  const dirty = norm(theme) !== norm(initial);

  async function save(next: Theme) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/settings/theme", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Couldn't save");
      setTheme(json.theme);
      const lostLogo = next.logo && !json.theme.logo;
      setNote(
        json.savedTo === "account"
          ? { kind: "ok", text: "Saved to your account. It follows you to any device." }
          : {
              kind: "warn",
              text:
                "Saved on this browser. To keep it on every device, run supabase/upgrade-v7.sql once in Supabase (or set SUPABASE_DB_URL)." +
                (lostLogo ? " The logo needs that upgrade to be saved." : ""),
            },
      );
      startTransition(() => router.refresh());
    } catch (e) {
      setNote({ kind: "error", text: e instanceof Error ? e.message : "Couldn't save" });
    } finally {
      setBusy(false);
    }
  }

  async function onLogo(file: File | undefined) {
    if (!file) return;
    try {
      setTheme({ ...theme, logo: await resizeLogo(file) });
    } catch (e) {
      setNote({ kind: "error", text: e instanceof Error ? e.message : "Couldn't read that image" });
    }
  }

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <section className="panel p-5">
          <h2 className="text-sm font-semibold">Brand</h2>
          <div className="mt-4 flex items-center gap-4">
            {theme.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={theme.logo} alt="Your logo" className="h-16 w-16 rounded-full object-cover ring-1 ring-black/10" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-stone-100 text-lg font-bold text-stone-500">{initials}</span>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-outline" onClick={() => fileRef.current?.click()}>
                {theme.logo ? "Change logo" : "Upload logo"}
              </button>
              {theme.logo && (
                <button type="button" className="btn-ghost" onClick={() => setTheme({ ...theme, logo: undefined })}>
                  Remove
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onLogo(e.target.files?.[0])} />
            </div>
          </div>
          <div className="mt-5">
            <label className="label" htmlFor="display-name">Name shown on the dashboard</label>
            <input
              id="display-name"
              className="input max-w-sm"
              placeholder={companyName}
              maxLength={40}
              value={theme.name ?? ""}
              onChange={(e) => setTheme({ ...theme, name: e.target.value })}
            />
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="text-sm font-semibold">Accent colour</h2>
          <p className="mt-0.5 text-xs text-stone-500">Buttons, badges and highlights.</p>
          <div className="mt-3">
            <Swatches label="Accent" colors={ACCENTS} value={theme.accent} onPick={(accent) => setTheme({ ...theme, accent })} />
          </div>
          <h2 className="mt-6 text-sm font-semibold">Sidebar colour</h2>
          <p className="mt-0.5 text-xs text-stone-500">The side menu, top bar and dark cards.</p>
          <div className="mt-3">
            <Swatches label="Sidebar" colors={SIDEBARS} value={theme.sidebar} onPick={(sidebar) => setTheme({ ...theme, sidebar })} />
          </div>
        </section>

        <AiStatus />

        <section className="panel p-5">
          <h2 className="text-sm font-semibold">Live notifications</h2>
          <p className="mt-0.5 text-xs text-stone-500">Saved on this device.</p>
          <div className="mt-3 space-y-3">
            {(
              [
                ["toasts", "Pop-up when a customer messages, books or needs you"],
                ["sound", "Play a soft sound"],
              ] as const
            ).map(([key, text]) => {
              const on = live?.prefs[key] ?? true;
              return (
                <label key={key} className="flex cursor-pointer items-center justify-between gap-4 text-sm">
                  {text}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={text}
                    onClick={() => live?.setPrefs({ ...live.prefs, [key]: !on })}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-stone-300"}`}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
                  </button>
                </label>
              );
            })}
            <button
              type="button"
              className="btn-outline"
              onClick={() => live?.ping({ kind: "message", title: "Test notification", text: "This is how new customer messages will pop up.", href: "/dashboard" })}
            >
              Send a test notification
            </button>
          </div>
        </section>
      </div>

      {/* Preview + save */}
      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <section className="panel overflow-hidden" style={themeVars(theme) as React.CSSProperties}>
          <div className="bg-gradient-to-b from-navy to-navy-deep p-5 text-center text-white">
            {theme.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={theme.logo} alt="" className="mx-auto h-14 w-14 rounded-full bg-white object-cover" />
            ) : (
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white font-bold text-navy">{initials}</div>
            )}
            <div className="mt-2 text-sm font-semibold uppercase tracking-wide">{shown}</div>
            <div className="mx-auto mt-3 flex w-40 items-center gap-2 rounded-lg bg-white/12 px-3 py-2 text-left text-xs">
              <span className="h-2 w-2 rounded-full bg-brand" /> Inbox
              <span className="ml-auto rounded-full bg-brand px-1.5 text-[10px] font-semibold">3</span>
            </div>
          </div>
          <div className="flex items-center gap-2 p-4">
            <span className="btn-primary pointer-events-none">Approve</span>
            <span className="btn-dark pointer-events-none">Reply</span>
            <span className="ml-auto rounded-full bg-brand-light px-2 py-0.5 text-xs font-medium text-brand-dark">Preview</span>
          </div>
        </section>
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={busy || !dirty} onClick={() => save(theme)}>
            {busy ? "Saving…" : dirty ? "Save changes" : "Saved"}
          </button>
          <button className="btn-outline" disabled={busy} onClick={() => save({ ...DEFAULT_THEME })}>
            Reset
          </button>
        </div>
        {note && (
          <p
            className={`fade-up rounded-lg px-3 py-2 text-[13px] ${note.kind === "ok" ? "bg-green-50 text-green-800" : note.kind === "warn" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}
          >
            {note.text}
          </p>
        )}
      </div>
    </div>
  );
}
