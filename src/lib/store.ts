import { promises as fs } from "fs";
import path from "path";

// Server-side durable storage: one JSON file per key under ./data.
// The deterministic app state lives here so it survives browser clears and is
// shared across any browser hitting the same dev server.

const DATA_DIR = path.join(process.cwd(), "data");

// Allowlist of persisted keys — also prevents path traversal via the key name.
export const STORE_KEYS = [
  "cps-training-v1",
  "cps-reviews-v1",
  "cps-report-v1",
  "cps-cheatsheet-v1",
  "cps-game-v1",
] as const;

const ALLOWED = new Set<string>(STORE_KEYS);

function fileFor(key: string): string | null {
  if (!ALLOWED.has(key)) return null;
  return path.join(DATA_DIR, `${key}.json`);
}

export async function readAll(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  await fs.mkdir(DATA_DIR, { recursive: true });
  for (const key of STORE_KEYS) {
    try {
      const raw = await fs.readFile(path.join(DATA_DIR, `${key}.json`), "utf8");
      out[key] = JSON.parse(raw);
    } catch {
      /* missing key — skip */
    }
  }
  return out;
}

export async function writeKey(key: string, value: unknown): Promise<boolean> {
  const file = fileFor(key);
  if (!file) return false;
  await fs.mkdir(DATA_DIR, { recursive: true });
  if (value === null || value === undefined) {
    // Clearing a key (e.g. ending the in-progress game) removes its file.
    try {
      await fs.unlink(file);
    } catch {
      /* already absent */
    }
    return true;
  }
  await fs.writeFile(file, JSON.stringify(value, null, 2), "utf8");
  return true;
}
