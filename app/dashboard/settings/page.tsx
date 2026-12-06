// app/dashboard/settings/page.tsx
// Make the dashboard your own: colours, display name, logo, and notification preferences.
import { connection } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { getTheme } from "@/lib/themeStore";
import { SettingsForm } from "./SettingsForm";

export default async function SettingsPage() {
  await connection();
  const { current } = await getOperatorContext();
  if (!current) return null;
  const theme = await getTheme(current.id);
  return (
    <div className="fade-up">
      <h1 className="text-2xl font-semibold tracking-tight text-navy">Settings</h1>
      <p className="mt-1 text-sm text-stone-600">Make the dashboard look like your brand. Changes show up straight away.</p>
      <SettingsForm initial={theme} companyName={current.company_name} />
    </div>
  );
}
