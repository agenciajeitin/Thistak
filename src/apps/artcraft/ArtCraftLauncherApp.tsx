"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileUp,
  Loader2,
  MonitorPlay,
  MousePointerClick,
  Play,
  RefreshCw,
  Terminal,
  Zap
} from "lucide-react";
import type { AppRuntimeContext } from "@/lib/types";

export interface ArtCraftAppSpec {
  slug: "photocraft" | "effectcraft" | "vectorcraft" | "pdfcraft" | "figcraft";
  name: string;
  tagline: string;
  icon: string;
  protocol: string;
  cliBinary: string;
  acceptFiles: string;
  allowMultipleFiles?: boolean;
}

export const ARTCRAFT_SPECS: Record<ArtCraftAppSpec["slug"], ArtCraftAppSpec> = {
  photocraft: {
    slug: "photocraft",
    name: "PhotoCraft",
    tagline: "Motor nativo Rust para converter e inspecionar PSD, PCRAFT, PNG, JPG, WebP, TIFF e EXR.",
    icon: "/icons/photocraft.png",
    protocol: "photocraft://open",
    cliBinary: "photocraft-cli",
    acceptFiles: "image/*,.psd,.pcraft,.exr,.tif,.tiff"
  },
  effectcraft: {
    slug: "effectcraft",
    name: "EffectCraft",
    tagline: "Motor nativo Rust de motion graphics, composição GPU/CPU, templates e automação MCP.",
    icon: "/icons/effectcraft.png",
    protocol: "effectcraft://open",
    cliBinary: "effectcraft-cli",
    acceptFiles: ".ectemplate,.json"
  },
  vectorcraft: {
    slug: "vectorcraft",
    name: "VectorCraft",
    tagline: "Motor nativo Rust de ilustração vetorial, SVG, exportação multi-escala e automação MCP.",
    icon: "/icons/vectorcraft.png",
    protocol: "vectorcraft://open",
    cliBinary: "vectorcraft-cli",
    acceptFiles: ".svg,.vcraft"
  },
  pdfcraft: {
    slug: "pdfcraft",
    name: "PdfCraft",
    tagline: "Motor nativo Rust para inspecionar, extrair texto, renderizar páginas e juntar PDFs.",
    icon: "/icons/pdfcraft.png",
    protocol: "pdfcraft://open",
    cliBinary: "pdfcraft-cli",
    acceptFiles: ".pdf,application/pdf",
    allowMultipleFiles: true
  },
  figcraft: {
    slug: "figcraft",
    name: "FigCraft",
    tagline: "Motor nativo Rust para abrir e renderizar .fig, .figcraft, .sketch, .penpot e .svg.",
    icon: "/icons/figcraft.png",
    protocol: "figcraft://open",
    cliBinary: "figcraft-cli",
    acceptFiles: ".fig,.figcraft,.sketch,.penpot,.svg"
  }
};

type ClientOs = "mac" | "windows";

interface BridgeHealth {
  ok: boolean;
  os: string;
  hostname?: string;
  cpus?: number;
  memoryGb?: number;
  installed?: Record<string, { gui: boolean; cli: boolean }>;
}

interface EngineResult {
  ok: boolean;
  durationMs?: number;
  text?: string;
  outputName?: string;
  outputMime?: string;
  outputBase64?: string;
  error?: string;
}

const BRIDGE_URL = "http://127.0.0.1:4789";

function detectClientOs(): ClientOs {
  if (typeof navigator === "undefined") return "windows";
  const ua = `${navigator.platform || ""} ${navigator.userAgent || ""}`.toLowerCase();
  return ua.includes("mac") ? "mac" : "windows";
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      const comma = res.indexOf(",");
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error("Erro ao ler arquivo"));
    reader.readAsDataURL(file);
  });
}

export function createArtCraftAppComponent(slug: ArtCraftAppSpec["slug"]) {
  const spec = ARTCRAFT_SPECS[slug];

  return function ArtCraftStudioApp({ theme = "light" }: AppRuntimeContext) {
    const isDark = theme === "dark";
    const [clientOs, setClientOs] = useState<ClientOs>("windows");
    const [tab, setTab] = useState<"live" | "studio" | "agent">("live");
    const [bridge, setBridge] = useState<BridgeHealth | null>(null);
    const [checkingBridge, setCheckingBridge] = useState(false);
    const [launchedNative, setLaunchedNative] = useState(false);

    // Estado da Interface Nativa Ao Vivo (PrintWindow Stream + Input Remoto)
    const [liveRunning, setLiveRunning] = useState(false);
    const [liveStarting, setLiveStarting] = useState(false);
    const [liveTitle, setLiveTitle] = useState("");
    const [liveError, setLiveError] = useState<string | null>(null);
    const [interactiveControl, setInteractiveControl] = useState(true);
    const [streamNonce, setStreamNonce] = useState(1);
    const liveImgRef = useRef<HTMLImageElement | null>(null);
    const lastMoveSentRef = useRef(0);
    const pointerDownRef = useRef(false);

    // Estado do Estúdio Hardware Local
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [targetFormat, setTargetFormat] = useState("webp");
    const [pdfPage, setPdfPage] = useState(1);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<EngineResult | null>(null);
    const [copiedCmd, setCopiedCmd] = useState(false);

    const checkLiveStatus = useCallback(async () => {
      try {
        const res = await fetch(`/api/artcraft-live?app=${spec.slug}&mode=status`, {
          cache: "no-store"
        });
        if (!res.ok) return false;
        const data = (await res.json()) as { running?: boolean; title?: string };
        const running = Boolean(data.running);
        setLiveRunning(running);
        if (data.title) setLiveTitle(data.title);
        if (running) setLiveStarting(false);
        return running;
      } catch {
        return false;
      }
    }, []);

    useEffect(() => {
      if (tab !== "live") return;
      void checkLiveStatus();
      const id = window.setInterval(() => {
        void checkLiveStatus();
      }, 3000);
      return () => window.clearInterval(id);
    }, [tab, checkLiveStatus]);

    const handleStartLiveApp = async () => {
      setLiveStarting(true);
      setLiveError(null);
      try {
        const res = await fetch("/api/artcraft-live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "start", app: spec.slug })
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!data.ok) {
          setLiveError(data.error || "Não foi possível iniciar o aplicativo.");
          setLiveStarting(false);
          return;
        }
        // Aguarda a janela nativa abrir e conecta no stream
        for (let i = 0; i < 16; i++) {
          await new Promise((r) => setTimeout(r, 500));
          const up = await checkLiveStatus();
          if (up) {
            setStreamNonce((n) => n + 1);
            return;
          }
        }
        setLiveStarting(false);
      } catch {
        setLiveError("Falha ao comunicar com o servidor de captura ao vivo.");
        setLiveStarting(false);
      }
    };

    const sendLiveInput = useCallback((event: Record<string, unknown>) => {
      if (!interactiveControl) return;
      void fetch("/api/artcraft-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "input", app: spec.slug, event })
      }).catch(() => {});
    }, [interactiveControl]);

    const getNormalizedCoords = (e: React.PointerEvent | React.WheelEvent) => {
      const img = liveImgRef.current;
      if (!img) return null;
      const rect = img.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      return { nx, ny };
    };

    useEffect(() => {
      setClientOs(detectClientOs());
    }, []);

    const probeBridge = useCallback(async () => {
      setCheckingBridge(true);
      try {
        const res = await fetch(`${BRIDGE_URL}/health`, {
          cache: "no-store",
          signal: AbortSignal.timeout(1500)
        });
        if (res.ok) {
          const data = (await res.json()) as BridgeHealth;
          if (data.ok) {
            setBridge(data);
            setCheckingBridge(false);
            return;
          }
        }
      } catch {
        // Bridge local não está rodando neste PC/Mac
      }
      setBridge(null);
      setCheckingBridge(false);
    }, []);

    useEffect(() => {
      void probeBridge();
    }, [probeBridge]);

    const handleLaunchNativeGui = async () => {
      // 1. Se o Agente Local (Bridge) estiver rodando neste Mac/PC, abre SEM popup do navegador!
      if (bridge?.ok) {
        try {
          const res = await fetch(`${BRIDGE_URL}/launch`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ app: spec.slug })
          });
          const data = (await res.json()) as { ok?: boolean };
          if (data.ok) {
            setLaunchedNative(true);
            window.setTimeout(() => setLaunchedNative(false), 3200);
            return;
          }
        } catch {
          // fallback abaixo
        }
      }

      // 2. Host local Windows via Next API
      const isLocal =
        typeof window !== "undefined" &&
        (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
      if (isLocal && clientOs === "windows") {
        try {
          const res = await fetch("/api/artcraft-launch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ app: spec.slug })
          });
          const data = (await res.json()) as { ok?: boolean };
          if (data.ok) {
            setLaunchedNative(true);
            window.setTimeout(() => setLaunchedNative(false), 3200);
            return;
          }
        } catch {
          // fallback abaixo
        }
      }

      // 3. Fallback via protocolo do sistema
      window.location.assign(spec.protocol);
    };

    const runEngineAction = async (action: string) => {
      setBusy(true);
      setResult(null);
      try {
        const filesPayload = await Promise.all(
          selectedFiles.map(async (f) => ({
            name: f.name,
            base64: await fileToBase64(f)
          }))
        );

        const body = JSON.stringify({
          app: spec.slug,
          action,
          format: targetFormat,
          page: pdfPage,
          files: filesPayload
        });

        // Prioriza o hardware local via Agente Bridge (127.0.0.1:4789) se conectado; senão usa o motor Rust do host
        const useBridge = Boolean(bridge?.ok && bridge.installed?.[spec.slug]?.cli);
        const endpoint = useBridge ? `${BRIDGE_URL}/run` : "/api/artcraft-engine";

        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body
        });
        const data = (await res.json()) as EngineResult;
        setResult(data);
      } catch (err) {
        setResult({
          ok: false,
          error: err instanceof Error ? err.message : "Falha ao executar no motor nativo."
        });
      } finally {
        setBusy(false);
      }
    };

    const bridgeInstallCmd =
      typeof window !== "undefined"
        ? clientOs === "mac"
          ? `curl -fsSL "${window.location.origin}/api/artcraft-engine?download=bridge" -o ~/thistak-bridge.mjs && node ~/thistak-bridge.mjs`
          : `node scripts\\thistak-bridge.mjs`
        : "node scripts/thistak-bridge.mjs";

    const downloadOutput = () => {
      if (!result?.outputBase64 || !result.outputName) return;
      const a = document.createElement("a");
      a.href = `data:${result.outputMime || "application/octet-stream"};base64,${result.outputBase64}`;
      a.download = result.outputName;
      a.click();
    };

    const cardCls = `rounded-2xl border p-4 ${
      isDark ? "border-white/[0.08] bg-[#151821]" : "border-black/[0.08] bg-white"
    }`;

    return (
      <div
        className={`flex h-full w-full flex-col overflow-hidden select-none ${
          isDark ? "bg-[#0e1016] text-white" : "bg-[#f4f5f7] text-[#172b4d]"
        }`}
      >
        {/* Cabeçalho do Estúdio ArtCraft */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 ${
            isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.08] bg-white"
          }`}
        >
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={spec.icon}
              alt={spec.name}
              className="h-9 w-9 rounded-xl border border-black/10 object-cover shadow-sm"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] font-bold tracking-tight">{spec.name} Studio</h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    bridge?.ok
                      ? "bg-emerald-500/15 text-emerald-500"
                      : isDark
                        ? "bg-white/10 text-white/75"
                        : "bg-black/[0.06] text-[#172b4d]/75"
                  }`}
                >
                  <Cpu className="h-3 w-3" />
                  <span>
                    {bridge?.ok
                      ? `Hardware Local (${bridge.os === "mac" ? "Mac" : "PC"} · ${bridge.cpus} cores)`
                      : "Motor Rust Nativo"}
                  </span>
                </span>
              </div>
              <p className={`text-[11px] ${isDark ? "text-white/50" : "text-black/55"}`}>
                {spec.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`flex items-center rounded-xl p-0.5 ${
                isDark ? "bg-white/[0.06]" : "bg-[#ebecf0]"
              }`}
            >
              <button
                type="button"
                onClick={() => setTab("live")}
                className={`rounded-lg px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                  tab === "live"
                    ? "bg-[var(--user-accent,#0a84ff)] text-white"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Ao Vivo
              </button>
              <button
                type="button"
                onClick={() => setTab("studio")}
                className={`rounded-lg px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                  tab === "studio"
                    ? "bg-[var(--user-accent,#0a84ff)] text-white"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Motor Rust
              </button>
              <button
                type="button"
                onClick={() => setTab("agent")}
                className={`rounded-lg px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                  tab === "agent"
                    ? "bg-[var(--user-accent,#0a84ff)] text-white"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Agente Local
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleLaunchNativeGui()}
              style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              {launchedNative ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ExternalLink className="h-3.5 w-3.5" />
              )}
              <span>{launchedNative ? "Aberto!" : `Abrir ${spec.name}`}</span>
            </button>
          </div>
        </header>

        {/* Conteúdo */}
        {tab === "live" ? (
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0a0b0f]">
            {liveRunning ? (
              <>
                {/* Barra compacta de controle da sessão ao vivo */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#12141a] px-4 py-1.5 text-[11px] text-white/80">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    <span className="truncate font-semibold text-white">
                      {liveTitle || `${spec.name} · Interface Nativa Ao Vivo`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInteractiveControl((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                        interactiveControl
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-white/10 text-white/60"
                      }`}
                    >
                      <MousePointerClick className="h-3 w-3" />
                      <span>{interactiveControl ? "Controle Ativo" : "Somente Visualizar"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStreamNonce((n) => n + 1)}
                      title="Reconectar vídeo"
                      className="rounded-lg bg-white/10 p-1 text-white/75 hover:bg-white/20 hover:text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Canvas de vídeo ao vivo da janela nativa com envio de mouse e teclado */}
                <div
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (!interactiveControl) return;
                    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                      e.preventDefault();
                      sendLiveInput({ type: "text", text: e.key });
                    } else if (e.keyCode > 0 && e.keyCode < 256) {
                      e.preventDefault();
                      sendLiveInput({ type: "keydown", vk: e.keyCode });
                    }
                  }}
                  onKeyUp={(e) => {
                    if (!interactiveControl) return;
                    if (e.key.length !== 1 && e.keyCode > 0 && e.keyCode < 256) {
                      sendLiveInput({ type: "keyup", vk: e.keyCode });
                    }
                  }}
                  className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={liveImgRef}
                    key={`${spec.slug}-${streamNonce}`}
                    src={`/api/artcraft-live?app=${spec.slug}&mode=stream&fps=20&q=78&n=${streamNonce}`}
                    alt={`${spec.name} Ao Vivo`}
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      (e.currentTarget.parentElement as HTMLElement | null)?.focus();
                      const c = getNormalizedCoords(e);
                      if (!c) return;
                      pointerDownRef.current = true;
                      sendLiveInput({ type: "down", nx: c.nx, ny: c.ny, button: e.button });
                    }}
                    onPointerMove={(e) => {
                      if (!interactiveControl) return;
                      const now = performance.now();
                      const throttle = pointerDownRef.current ? 30 : 65;
                      if (now - lastMoveSentRef.current < throttle) return;
                      lastMoveSentRef.current = now;
                      const c = getNormalizedCoords(e);
                      if (!c) return;
                      sendLiveInput({ type: "move", nx: c.nx, ny: c.ny });
                    }}
                    onPointerUp={(e) => {
                      pointerDownRef.current = false;
                      const c = getNormalizedCoords(e);
                      if (!c) return;
                      sendLiveInput({ type: "up", nx: c.nx, ny: c.ny, button: e.button });
                    }}
                    onWheel={(e) => {
                      const c = getNormalizedCoords(e);
                      if (!c) return;
                      sendLiveInput({ type: "wheel", nx: c.nx, ny: c.ny, deltaY: e.deltaY });
                    }}
                    className="max-h-full max-w-full cursor-crosshair rounded-lg object-contain shadow-2xl"
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={spec.icon}
                  alt={spec.name}
                  className="mb-4 h-16 w-16 rounded-2xl border border-white/15 object-cover shadow-xl"
                />
                <h2 className="text-[18px] font-bold tracking-tight">
                  {spec.name} · Interface Nativa dentro do thistakOS®
                </h2>
                <p className="mt-1.5 max-w-[420px] text-[12px] text-white/60">
                  Roda o aplicativo original no hardware da máquina e exibe a interface completa ao vivo aqui dentro para vocês criarem juntos (funciona no Windows e no Mac dela).
                </p>

                <button
                  type="button"
                  disabled={liveStarting}
                  onClick={() => void handleStartLiveApp()}
                  style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {liveStarting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MonitorPlay className="h-4 w-4" />
                  )}
                  <span>
                    {liveStarting
                      ? `Iniciando ${spec.name} no hardware...`
                      : `Iniciar ${spec.name} Ao Vivo aqui dentro`}
                  </span>
                </button>

                {liveError && (
                  <p className="mt-3 max-w-md rounded-xl bg-rose-500/20 px-3.5 py-2 text-[11.5px] text-rose-300">
                    {liveError}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5">
            {tab === "studio" ? (
            <div className="mx-auto max-w-4xl space-y-4">
              {/* Área de upload / seleção de arquivo para PhotoCraft, PdfCraft, FigCraft */}
              {(spec.slug === "photocraft" ||
                spec.slug === "pdfcraft" ||
                spec.slug === "figcraft") && (
                <div className={cardCls}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={spec.acceptFiles}
                    multiple={Boolean(spec.allowMultipleFiles)}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setSelectedFiles(files);
                      setResult(null);
                    }}
                    className="hidden"
                  />
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const files = Array.from(e.dataTransfer.files || []);
                      if (files.length > 0) {
                        setSelectedFiles(spec.allowMultipleFiles ? files : [files[0]]);
                        setResult(null);
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                      isDark
                        ? "border-white/15 bg-white/[0.02] hover:border-[var(--user-accent,#0a84ff)] hover:bg-white/[0.04]"
                        : "border-black/15 bg-[#f4f5f7]/70 hover:border-[var(--user-accent,#0a84ff)] hover:bg-[#f4f5f7]"
                    }`}
                  >
                    <FileUp
                      className="h-7 w-7"
                      style={{ color: "var(--user-accent, #0a84ff)" }}
                    />
                    <div className="text-[13px] font-semibold">
                      {selectedFiles.length > 0
                        ? selectedFiles.map((f) => f.name).join(" · ")
                        : `Arraste ou clique para selecionar arquivo (${spec.acceptFiles})`}
                    </div>
                    <div className="text-[11px] opacity-55">
                      Processado em milissegundos usando o binário nativo Rust ({spec.cliBinary})
                    </div>
                  </div>

                  {/* Ações específicas de cada app */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {spec.slug === "photocraft" && (
                      <>
                        <select
                          value={targetFormat}
                          onChange={(e) => setTargetFormat(e.target.value)}
                          className={`rounded-xl border px-3 py-2 text-[12px] font-semibold outline-none ${
                            isDark
                              ? "border-white/15 bg-[#0e1016] text-white"
                              : "border-black/15 bg-[#f4f5f7] text-[#172b4d]"
                          }`}
                        >
                          <option value="webp">Converter para WebP</option>
                          <option value="png">Converter para PNG</option>
                          <option value="jpg">Converter para JPG</option>
                          <option value="tif">Converter para TIFF</option>
                          <option value="psd">Converter para PSD</option>
                        </select>
                        <button
                          type="button"
                          disabled={busy || selectedFiles.length === 0}
                          onClick={() => void runEngineAction("convert")}
                          style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                        >
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                          <span>Converter no Hardware</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || selectedFiles.length === 0}
                          onClick={() => void runEngineAction("info")}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12px] font-semibold disabled:opacity-40 ${
                            isDark ? "border-white/15 hover:bg-white/10" : "border-black/15 hover:bg-black/5"
                          }`}
                        >
                          <span>Inspecionar Camadas (JSON)</span>
                        </button>
                      </>
                    )}

                    {spec.slug === "pdfcraft" && (
                      <>
                        <button
                          type="button"
                          disabled={busy || selectedFiles.length === 0}
                          onClick={() => void runEngineAction("info")}
                          style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
                        >
                          <span>Inspecionar PDF</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || selectedFiles.length === 0}
                          onClick={() => void runEngineAction("text")}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12px] font-semibold disabled:opacity-40 ${
                            isDark ? "border-white/15 hover:bg-white/10" : "border-black/15 hover:bg-black/5"
                          }`}
                        >
                          <span>Extrair Texto</span>
                        </button>
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            value={pdfPage}
                            onChange={(e) => setPdfPage(Math.max(1, Number(e.target.value) || 1))}
                            className={`w-14 rounded-xl border px-2 py-1.5 text-center text-[12px] font-semibold outline-none ${
                              isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                            }`}
                            title="Número da página"
                          />
                          <button
                            type="button"
                            disabled={busy || selectedFiles.length === 0}
                            onClick={() => void runEngineAction("render")}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold disabled:opacity-40 ${
                              isDark ? "border-white/15 hover:bg-white/10" : "border-black/15 hover:bg-black/5"
                            }`}
                          >
                            <span>Renderizar Pág. PNG</span>
                          </button>
                        </div>
                        {selectedFiles.length >= 2 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void runEngineAction("combine")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                          >
                            <span>Juntar {selectedFiles.length} PDFs</span>
                          </button>
                        )}
                      </>
                    )}

                    {spec.slug === "figcraft" && (
                      <>
                        <button
                          type="button"
                          disabled={busy || selectedFiles.length === 0}
                          onClick={() => void runEngineAction("render")}
                          style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
                        >
                          <span>Renderizar Prévia PNG</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || selectedFiles.length === 0}
                          onClick={() => void runEngineAction("info")}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12px] font-semibold disabled:opacity-40 ${
                            isDark ? "border-white/15 hover:bg-white/10" : "border-black/15 hover:bg-black/5"
                          }`}
                        >
                          <span>Inspecionar Frames & Variáveis</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Ações de motor para EffectCraft / VectorCraft (e listagem de comandos) */}
              {(spec.slug === "effectcraft" || spec.slug === "vectorcraft") && (
                <div className={cardCls}>
                  <div className="mb-3 text-[13px] font-semibold">
                    Motor Nativo & Automação ({spec.cliBinary})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runEngineAction("commands")}
                      style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                      <span>Listar Comandos do Motor</span>
                    </button>
                    {spec.slug === "effectcraft" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runEngineAction("info")}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12px] font-semibold disabled:opacity-40 ${
                          isDark ? "border-white/15 hover:bg-white/10" : "border-black/15 hover:bg-black/5"
                        }`}
                      >
                        <span>Resumo da Engine / GPU</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Resultado em tempo real */}
              {result && (
                <div className={cardCls}>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span
                      className={`text-[12px] font-bold ${
                        result.ok ? "text-emerald-500" : "text-rose-500"
                      }`}
                    >
                      {result.ok
                        ? `Concluído em ${result.durationMs ?? 0} ms no motor Rust`
                        : "Erro na execução"}
                    </span>
                    {result.outputBase64 && (
                      <button
                        type="button"
                        onClick={downloadOutput}
                        style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11.5px] font-semibold text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Baixar {result.outputName}</span>
                      </button>
                    )}
                  </div>

                  {result.error && (
                    <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-[12px] text-rose-400">
                      {result.error}
                    </p>
                  )}

                  {result.outputBase64 && result.outputMime?.startsWith("image/") && (
                    <div className="mt-2 flex justify-center rounded-xl bg-black/20 p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`data:${result.outputMime};base64,${result.outputBase64}`}
                        alt={result.outputName || "Resultado"}
                        className="max-h-[340px] rounded-lg object-contain shadow-md"
                      />
                    </div>
                  )}

                  {result.text && (
                    <pre
                      className={`mt-2 max-h-[300px] overflow-auto rounded-xl p-3 font-mono text-[11.5px] leading-relaxed select-text ${
                        isDark ? "bg-[#0b0c0e] text-white/85" : "bg-[#f4f5f7] text-[#172b4d]"
                      }`}
                    >
                      {result.text}
                    </pre>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Aba Agente Local (Opção 3 — Bridge no Windows & Mac) */
            <div className="mx-auto max-w-3xl space-y-4">
              <div className={cardCls}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        bridge?.ok
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-amber-500/15 text-amber-500"
                      }`}
                    >
                      <Terminal className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-[14px] font-bold">
                        thistakOS Local Bridge (127.0.0.1:4789)
                      </div>
                      <div className="text-[11.5px] opacity-65">
                        {bridge?.ok
                          ? `Conectado ao seu ${bridge.os === "mac" ? "Mac" : "Windows"} (${bridge.hostname}) · ${bridge.cpus} cores · ${bridge.memoryGb}GB RAM`
                          : "Desconectado — inicie o agente no seu computador para usar seu próprio hardware e abrir apps sem popup."}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void probeBridge()}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold ${
                      isDark ? "border-white/15 hover:bg-white/10" : "border-black/15 hover:bg-black/5"
                    }`}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingBridge ? "animate-spin" : ""}`} />
                    <span>Verificar</span>
                  </button>
                </div>
              </div>

              <div className={cardCls}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12.5px] font-bold">
                    Iniciar Agente Local neste computador ({clientOs === "mac" ? "macOS" : "Windows"})
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setClientOs("mac")}
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                        clientOs === "mac" ? "bg-[var(--user-accent,#0a84ff)] text-white" : "opacity-60"
                      }`}
                    >
                      macOS
                    </button>
                    <button
                      type="button"
                      onClick={() => setClientOs("windows")}
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                        clientOs === "windows" ? "bg-[var(--user-accent,#0a84ff)] text-white" : "opacity-60"
                      }`}
                    >
                      Windows
                    </button>
                  </div>
                </div>

                <pre
                  className={`mb-3 overflow-x-auto rounded-xl p-3 font-mono text-[11px] select-text ${
                    isDark ? "bg-[#0b0c0e] text-emerald-300" : "bg-[#f4f5f7] text-[#172b4d]"
                  }`}
                >
                  {bridgeInstallCmd}
                </pre>

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(bridgeInstallCmd);
                    setCopiedCmd(true);
                    window.setTimeout(() => setCopiedCmd(false), 2400);
                  }}
                  style={{ backgroundColor: copiedCmd ? "#10b981" : "var(--user-accent, #0a84ff)" }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-semibold text-white"
                >
                  {copiedCmd ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCmd ? "Comando copiado!" : "Copiar comando"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    );
  };
}
