// lib/readJson.ts
// Safe replacement for `await res.json()` in the browser. If the server sent an empty
// or non-JSON body, you get { error: "..." } instead of "Unexpected end of JSON input".
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson<T = any>(res: Response): Promise<T & { error?: string }> {
  const text = await res.text();
  if (!text) {
    return {
      error: res.ok ? undefined : `Server error ${res.status}. Look at the terminal running npm run dev for details.`,
    } as T & { error?: string };
  }
  try {
    return JSON.parse(text);
  } catch {
    return {
      error: `Server error ${res.status}: ${text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200)}`,
    } as T & { error?: string };
  }
}
