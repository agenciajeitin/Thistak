import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINHOST_PORT = 4791;
const WINHOST_BASE = `http://127.0.0.1:${WINHOST_PORT}`;

const ARTCRAFT_PROCS: Record<string, { proc: string; exe: string; name: string }> = {
  photocraft: {
    proc: "photocraft",
    exe: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft.exe",
    name: "PhotoCraft"
  },
  effectcraft: {
    proc: "effectcraft",
    exe: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft.exe",
    name: "EffectCraft"
  },
  vectorcraft: {
    proc: "vectorcraft",
    exe: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft.exe",
    name: "VectorCraft"
  },
  pdfcraft: {
    proc: "pdfcraft",
    exe: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft.exe",
    name: "PdfCraft"
  },
  figcraft: {
    proc: "figcraft",
    exe: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft.exe",
    name: "FigCraft"
  }
};

async function isWinHostAlive(): Promise<boolean> {
  try {
    const res = await fetch(`${WINHOST_BASE}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(700)
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureWinHostRunning(): Promise<boolean> {
  if (await isWinHostAlive()) return true;

  const exePath = path.join(process.cwd(), "scripts", "thistak-winhost.exe");
  if (!fs.existsSync(exePath)) return false;

  const child = spawn(exePath, [String(WINHOST_PORT)], {
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref();

  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 150));
    if (await isWinHostAlive()) return true;
  }
  return false;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const appSlug = (searchParams.get("app") || "").toLowerCase();
  const mode = searchParams.get("mode") || "status";
  const cfg = ARTCRAFT_PROCS[appSlug];

  if (!cfg) {
    return NextResponse.json({ ok: false, error: "App desconhecido" }, { status: 400 });
  }

  const hostOk = await ensureWinHostRunning();
  if (!hostOk) {
    return NextResponse.json(
      { ok: false, error: "thistak-winhost.exe não pôde ser iniciado." },
      { status: 503 }
    );
  }

  if (mode === "stream") {
    const fps = searchParams.get("fps") || "20";
    const q = searchParams.get("q") || "76";
    try {
      const upstream = await fetch(
        `${WINHOST_BASE}/stream?proc=${encodeURIComponent(cfg.proc)}&fps=${encodeURIComponent(
          fps
        )}&q=${encodeURIComponent(q)}`,
        { cache: "no-store", signal: req.signal }
      );
      if (!upstream.ok || !upstream.body) {
        return NextResponse.json({ ok: false, error: "Stream indisponível" }, { status: 502 });
      }
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": "multipart/x-mixed-replace; boundary=frame",
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Connection: "keep-alive"
        }
      });
    } catch {
      return new Response(null, { status: 204 });
    }
  }

  // mode === "status"
  try {
    const res = await fetch(`${WINHOST_BASE}/status?proc=${encodeURIComponent(cfg.proc)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500)
    });
    const data = await res.json();
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, running: false }, { headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "start" | "input";
      app?: string;
      event?: Record<string, unknown>;
    };
    const appSlug = String(body.app || "").toLowerCase();
    const cfg = ARTCRAFT_PROCS[appSlug];
    if (!cfg) {
      return NextResponse.json({ ok: false, error: "App desconhecido" }, { status: 400 });
    }

    const hostOk = await ensureWinHostRunning();
    if (!hostOk) {
      return NextResponse.json(
        { ok: false, error: "Serviço de captura thistak-winhost não está ativo." },
        { status: 503 }
      );
    }

    if (body.action === "start") {
      // Verifica se já está aberto; se não estiver, abre automaticamente o executável nativo
      const statusRes = await fetch(`${WINHOST_BASE}/status?proc=${encodeURIComponent(cfg.proc)}`, {
        cache: "no-store"
      });
      const statusData = (await statusRes.json()) as { running?: boolean };

      if (!statusData.running) {
        if (!fs.existsSync(cfg.exe)) {
          return NextResponse.json(
            { ok: false, error: `${cfg.name} não encontrado em ${cfg.exe}` },
            { status: 404 }
          );
        }
        const child = spawn(cfg.exe, [], {
          detached: true,
          stdio: "ignore",
          windowsHide: false
        });
        child.unref();
      }

      return NextResponse.json({ ok: true, starting: true });
    }

    if (body.action === "input" && body.event) {
      await fetch(`${WINHOST_BASE}/input?proc=${encodeURIComponent(cfg.proc)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body.event),
        signal: AbortSignal.timeout(1200)
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Ação inválida" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Erro na ponte ao vivo" },
      { status: 500 }
    );
  }
}
