import { NextRequest, NextResponse } from "next/server";
import { readAll, writeKey } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/store  → { data: { <key>: value, ... } } for all present keys.
export async function GET() {
  try {
    return NextResponse.json({ data: await readAll() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/store  body { key, value }  → writes (or clears if value is null).
export async function POST(req: NextRequest) {
  try {
    const { key, value } = (await req.json()) as { key: string; value: unknown };
    const ok = await writeKey(key, value);
    if (!ok) return NextResponse.json({ error: `Unknown key: ${key}` }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
