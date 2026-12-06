// app/not-found.tsx
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-24">
      <div className="eyebrow">404</div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page doesn&apos;t exist.</h1>
      <p className="mt-2 text-stone-600">If you followed a booking link, it may have been mistyped.</p>
      <Link href="/" className="mt-6 text-sm underline decoration-brand decoration-2 underline-offset-4">
        Go to Bookie
      </Link>
    </main>
  );
}
