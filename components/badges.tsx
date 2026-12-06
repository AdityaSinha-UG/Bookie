// components/badges.tsx
import type { BookingStatus, PaymentStatus } from "@/lib/supabase";

export const PAYMENT_COLORS: Record<PaymentStatus, { text: string; dot: string; hex: string }> = {
  paid: { text: "text-emerald-800", dot: "bg-emerald-600", hex: "#059669" },
  partial: { text: "text-amber-800", dot: "bg-amber-500", hex: "#d97706" },
  pending: { text: "text-red-800", dot: "bg-red-600", hex: "#dc2626" },
  refunded: { text: "text-stone-500", dot: "bg-stone-400", hex: "#a8a29e" },
};

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const c = PAYMENT_COLORS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize ${c.text}`}>
      <span className={`h-2 w-2 rounded-[2px] ${c.dot}`} />
      {status}
    </span>
  );
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  const cls = status === "confirmed" ? "text-stone-700" : status === "rescheduled" ? "text-sky-800" : "text-stone-400 line-through";
  return <span className={`text-xs capitalize ${cls}`}>{status}</span>;
}

export const TYPE_LABEL: Record<string, string> = {
  skydiving: "Skydiving",
  rafting: "Rafting",
  paragliding: "Paragliding",
  trekking: "Trek",
  bungee: "Bungee",
  scuba: "Scuba",
  camping: "Camping",
  other: "Activity",
};
