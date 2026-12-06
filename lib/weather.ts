// lib/weather.ts
// Open-Meteo forecast (free, no API key). Returns hourly wind (km/h) and rain (mm) in India time.

export type HourlyForecast = { time: string[]; wind: number[]; rain: number[] };

const cache = new Map<string, { at: number; data: HourlyForecast }>();

export async function getForecast(lat: number, lng: number): Promise<HourlyForecast> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.data;

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&hourly=wind_speed_10m,precipitation&wind_speed_unit=kmh&timezone=Asia%2FKolkata&forecast_days=4`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Open-Meteo error ${res.status}`);
  const json = await res.json();
  const data: HourlyForecast = {
    time: json.hourly?.time ?? [],
    wind: json.hourly?.wind_speed_10m ?? [],
    rain: json.hourly?.precipitation ?? [],
  };
  cache.set(key, { at: Date.now(), data });
  return data;
}

/** Worst wind + rain during an activity window (slot start, for up to `hours` hours). */
export function worstDuring(f: HourlyForecast, date: string, slot: string, hours: number) {
  const startHour = Number(slot.slice(0, 2));
  let wind = 0;
  let rain = 0;
  let found = false;
  for (let h = startHour; h < startHour + Math.max(1, hours); h++) {
    const stamp = `${date}T${String(h).padStart(2, "0")}:00`;
    const i = f.time.indexOf(stamp);
    if (i === -1) continue;
    found = true;
    wind = Math.max(wind, f.wind[i] ?? 0);
    rain = Math.max(rain, f.rain[i] ?? 0);
  }
  return { found, wind, rain };
}
