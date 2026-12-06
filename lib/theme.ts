// lib/theme.ts
// Per-operator look: accent colour, sidebar colour, display name and a small logo.
// Shared by the server (layout, API) and the Settings page (client), so no server-only imports here.

export type Theme = {
  accent: string; // buttons, highlights (default Bookie orange)
  sidebar: string; // sidebar + dark cards (default navy)
  name?: string; // shown instead of the company name
  logo?: string; // small data: URL (resized in the browser)
};

export const DEFAULT_THEME: Theme = { accent: "#f97316", sidebar: "#18264f" };

export const ACCENTS = ["#f97316", "#ef4444", "#ec4899", "#8b5cf6", "#3b82f6", "#0ea5e9", "#14b8a6", "#22c55e", "#eab308"];
export const SIDEBARS = ["#18264f", "#1c1917", "#0f3d3e", "#14532d", "#3b0764", "#7c2d12", "#1e3a8a", "#334155"];

const HEX = /^#[0-9a-f]{6}$/i;

/** Clean up anything that came from a cookie, the database or a form. */
export function cleanTheme(raw: unknown): Theme {
  const t = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const accent = typeof t.accent === "string" && HEX.test(t.accent) ? t.accent.toLowerCase() : DEFAULT_THEME.accent;
  const sidebar = typeof t.sidebar === "string" && HEX.test(t.sidebar) ? t.sidebar.toLowerCase() : DEFAULT_THEME.sidebar;
  const name = typeof t.name === "string" ? t.name.trim().slice(0, 40) : "";
  const logo = typeof t.logo === "string" && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(t.logo) && t.logo.length < 60_000 ? t.logo : "";
  return { accent, sidebar, ...(name ? { name } : {}), ...(logo ? { logo } : {}) };
}

function mix(hex: string, other: string, amount: number) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const ch = (n: number, s: number) => (n >> s) & 255;
  const m = (s: number) => Math.round(ch(a, s) * (1 - amount) + ch(b, s) * amount);
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, "0")}`;
}

/** CSS variables that recolour the whole dashboard (Tailwind colours read these). */
export function themeVars(t: Theme): Record<string, string> {
  return {
    "--color-brand": t.accent,
    "--color-brand-dark": mix(t.accent, "#000000", 0.22),
    "--color-brand-light": mix(t.accent, "#ffffff", 0.9),
    "--color-navy": t.sidebar,
    "--color-navy-2": mix(t.sidebar, "#ffffff", 0.12),
    "--color-navy-deep": mix(t.sidebar, "#000000", 0.3),
  };
}
