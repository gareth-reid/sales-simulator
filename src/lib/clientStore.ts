// Client-side helpers for the server-backed durable store (/api/store).

export async function loadStore(): Promise<Record<string, unknown>> {
  try {
    const res = await fetch("/api/store");
    if (!res.ok) return {};
    const data = (await res.json()).data;
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// Fire-and-forget write (pass null/undefined to clear a key).
export function saveKey(key: string, value: unknown): void {
  fetch("/api/store", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, value }),
  }).catch(() => {
    /* best-effort; state stays in memory regardless */
  });
}
