// components/Wordmark.tsx
import Link from "next/link";

export const TAGLINE = "Missed calls, answered on WhatsApp.";

export function Wordmark({ size = "md", href = "/", light }: { size?: "md" | "lg"; href?: string; light?: boolean }) {
  return (
    <Link href={href} className={`font-bold tracking-tight ${light ? "text-white" : "text-ink"} ${size === "lg" ? "text-3xl" : "text-lg"}`}>
      Bookie
      <span className="text-brand">.</span>
    </Link>
  );
}

/** Small header used on the signup and admin pages. */
export function SimpleHeader({ right }: { right?: React.ReactNode }) {
  return (
    <header className="bg-gradient-to-r from-navy to-navy-deep text-white">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
        <Wordmark light />
        <div className="flex items-center gap-1 text-sm">{right}</div>
      </div>
    </header>
  );
}
