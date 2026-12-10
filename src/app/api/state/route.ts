import { NextResponse } from "next/server";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";

function resolveStateFile(): string {
  const custom = process.env.THISTAK_STATE_FILE?.trim();
  if (custom) {
    return isAbsolute(custom) ? custom : join(process.cwd(), custom);
  }
  const dataRoot = process.env.THISTAK_DATA_ROOT?.trim() || process.cwd();
  return join(dataRoot, "data", "workspace-state.json");
}

const STATE_FILE = resolveStateFile();

const DEFAULT_STATE = {
  openAppIds: [],
  focusedAppId: null,
  theme: "light",
  dockItems: [],
  windows: {},
  apps: {}
};

export async function GET() {
  try {
    const raw = await readFile(STATE_FILE, "utf-8");
    return NextResponse.json(JSON.parse(raw), {
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json(DEFAULT_STATE, {
      headers: { "Cache-Control": "no-store" }
    });
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    await mkdir(dirname(STATE_FILE), { recursive: true });
    await writeFile(STATE_FILE, JSON.stringify(payload, null, 2), "utf-8");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid payload" }, { status: 400 });
  }
}
