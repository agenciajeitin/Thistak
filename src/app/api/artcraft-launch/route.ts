import { NextResponse } from "next/server";
import { spawn } from "child_process";
import fs from "fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ARTCRAFT_APPS: Record<
  string,
  { name: string; protocol: string; exePath: string; macAppName: string }
> = {
  photocraft: {
    name: "PhotoCraft",
    protocol: "photocraft",
    exePath: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft.exe",
    macAppName: "PhotoCraft.app"
  },
  effectcraft: {
    name: "EffectCraft",
    protocol: "effectcraft",
    exePath: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft.exe",
    macAppName: "EffectCraft.app"
  },
  vectorcraft: {
    name: "VectorCraft",
    protocol: "vectorcraft",
    exePath: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft.exe",
    macAppName: "VectorCraft.app"
  },
  pdfcraft: {
    name: "PdfCraft",
    protocol: "pdfcraft",
    exePath: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft.exe",
    macAppName: "PdfCraft.app"
  },
  figcraft: {
    name: "FigCraft",
    protocol: "figcraft",
    exePath: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft.exe",
    macAppName: "FigCraft.app"
  }
};

function buildProtocolsRegFile(): string {
  const lines: string[] = [
    "Windows Registry Editor Version 5.00",
    "",
    "; Registra protocolos URL (photocraft://, effectcraft://, vectorcraft://, pdfcraft://, figcraft://)",
    "; no usuario atual (HKCU) para abrir os apps ArtCraft direto pelo navegador no thistakOS.",
    ""
  ];

  for (const app of Object.values(ARTCRAFT_APPS)) {
    const escapedPath = app.exePath.replace(/\\/g, "\\\\");
    lines.push(`[HKEY_CURRENT_USER\\Software\\Classes\\${app.protocol}]`);
    lines.push(`@="URL:${app.name} Protocol"`);
    lines.push(`"URL Protocol"=""`);
    lines.push("");
    lines.push(`[HKEY_CURRENT_USER\\Software\\Classes\\${app.protocol}\\DefaultIcon]`);
    lines.push(`@="\\"${escapedPath}\\",0"`);
    lines.push("");
    lines.push(`[HKEY_CURRENT_USER\\Software\\Classes\\${app.protocol}\\shell]`);
    lines.push(`[HKEY_CURRENT_USER\\Software\\Classes\\${app.protocol}\\shell\\open]`);
    lines.push(`[HKEY_CURRENT_USER\\Software\\Classes\\${app.protocol}\\shell\\open\\command]`);
    lines.push(`@="\\"${escapedPath}\\""`);
    lines.push("");
  }

  return lines.join("\r\n");
}

function buildMacProtocolInstaller(): string {
  const entries = Object.values(ARTCRAFT_APPS)
    .map(
      (app) => `register_handler "${app.name}" "${app.protocol}" "${app.macAppName}"`
    )
    .join("\n");

  return `#!/bin/bash
set -e

echo "=================================================="
echo "  thistakOS x ArtCraft — Ativador para macOS"
echo "=================================================="
echo ""

HANDLER_DIR="$HOME/Applications/thistakOS ArtCraft Handlers"
mkdir -p "$HANDLER_DIR"

LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

register_handler() {
  local APP_TITLE="$1"
  local SCHEME="$2"
  local MAC_APP="$3"
  local BUNDLE="$HANDLER_DIR/Open\${APP_TITLE}.app"

  echo "-> Registrando protocolo \${SCHEME}:// para \${MAC_APP}..."
  rm -rf "$BUNDLE"

  osacompile -o "$BUNDLE" -e "on open location this_URL
  do shell script \\"open -a '\${APP_TITLE}' || open '/Applications/\${MAC_APP}' || open '/Applications/ArtCraft/\${MAC_APP}' || open '\$HOME/Applications/\${MAC_APP}'\\"
end open location
on run
  do shell script \\"open -a '\${APP_TITLE}' || open '/Applications/\${MAC_APP}' || open '/Applications/ArtCraft/\${MAC_APP}' || open '\$HOME/Applications/\${MAC_APP}'\\"
end run"

  /usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string ai.thistakos.handler.\${SCHEME}" "$BUNDLE/Contents/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier ai.thistakos.handler.\${SCHEME}" "$BUNDLE/Contents/Info.plist"
  /usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$BUNDLE/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" "$BUNDLE/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0 dict" "$BUNDLE/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLName string \${APP_TITLE} Protocol" "$BUNDLE/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$BUNDLE/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string \${SCHEME}" "$BUNDLE/Contents/Info.plist" 2>/dev/null || true

  # Assinatura ad-hoc necessaria no macOS Apple Silicon (M1/M2/M3/M4)
  codesign --force --deep --sign - "$BUNDLE" >/dev/null 2>&1 || true

  if [ -x "$LSREGISTER" ]; then
    "$LSREGISTER" -f "$BUNDLE" >/dev/null 2>&1 || true
  fi
}

${entries}

echo ""
echo "OK! Todos os 5 apps ArtCraft (PhotoCraft, EffectCraft, VectorCraft, PdfCraft e FigCraft)"
echo "foram registrados no seu Mac! Agora basta clicar no app dentro do thistakOS."
`;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const download = searchParams.get("download");

  if (download === "reg") {
    const content = buildProtocolsRegFile();
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="artcraft-protocols-windows.reg"',
        "Cache-Control": "no-store"
      }
    });
  }

  if (download === "mac") {
    const content = buildMacProtocolInstaller();
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="ativar-artcraft-mac.command"',
        "Cache-Control": "no-store"
      }
    });
  }

  const installed: Record<string, boolean> = {};
  for (const [key, cfg] of Object.entries(ARTCRAFT_APPS)) {
    installed[key] = fs.existsSync(cfg.exePath);
  }
  return NextResponse.json({ ok: true, installed }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  try {
    const host = (req.headers.get("host") || "").toLowerCase();
    const isLocalHost =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("[::1]");

    const body = (await req.json()) as { app?: string };
    const slug = String(body.app || "").toLowerCase();
    const cfg = ARTCRAFT_APPS[slug];

    if (!cfg) {
      return NextResponse.json({ ok: false, error: "App desconhecido" }, { status: 400 });
    }

    if (!isLocalHost) {
      return NextResponse.json(
        {
          ok: false,
          remoteClient: true,
          protocolUrl: `${cfg.protocol}://open`,
          error: "Abertura remota usa o protocolo local no computador do visitante."
        },
        { status: 200 }
      );
    }

    if (!fs.existsSync(cfg.exePath)) {
      return NextResponse.json(
        { ok: false, error: `${cfg.name} não encontrado em ${cfg.exePath}` },
        { status: 404 }
      );
    }

    const child = spawn(cfg.exePath, [], {
      detached: true,
      stdio: "ignore",
      windowsHide: false
    });
    child.unref();

    return NextResponse.json({ ok: true, launched: cfg.name });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Erro ao abrir app" },
      { status: 500 }
    );
  }
}
