"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  ImagePlus,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Type,
  X
} from "lucide-react";
import type { ThemeMode } from "@/lib/types";
import {
  CLOCK_FONT_OPTIONS,
  WALLPAPER_PRESETS,
  findClockFontOption,
  findWallpaperPreset,
  type WallpaperPrefs
} from "@/lib/wallpapers";
import {
  SYSTEM_FONT_OPTIONS,
  applySystemFont,
  loadGoogleFont,
  loadSavedSystemFont
} from "@/lib/google-fonts";
import {
  DEPTH_ENGINE_VERSION,
  saveCustomWallpaperToDb,
  type StoredCustomWallpaper
} from "@/lib/wallpaper-db";
import {
  DEPTH_STAGE_LABEL,
  analyzeImageDepth,
  type DepthProgress
} from "@/lib/depth-engine/client";
import { useClockPlacement } from "@/lib/depth-engine/use-clock-placement";
import {
  buildForegroundMaskStyle,
  formatClockParts,
  getClockTypographyStyle,
  resolveClockVisualStyle
} from "./WallpaperBackground";

interface WallpaperPickerModalProps {
  open: boolean;
  theme: ThemeMode;
  prefs: WallpaperPrefs;
  customWallpaper: StoredCustomWallpaper | null;
  onChangePrefs: (next: WallpaperPrefs) => void;
  onChangeCustomWallpaper: (next: StoredCustomWallpaper) => void;
  onClose: () => void;
}

const DEPTH_MODE_LABEL: Record<string, string> = {
  sky: "Céu e horizonte",
  subject: "Assunto em destaque",
  depth: "Camada de profundidade"
};

function formatProgress(p: DepthProgress): string {
  const base = DEPTH_STAGE_LABEL[p.stage];
  if (p.stage === "download" && typeof p.progress === "number" && p.progress > 0) {
    return `${base} (${Math.min(99, Math.round(p.progress * 100))}%)...`;
  }
  return `${base}...`;
}

export function WallpaperPickerModal({
  open,
  theme,
  prefs,
  customWallpaper,
  onChangePrefs,
  onChangeCustomWallpaper,
  onClose
}: WallpaperPickerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const previewClockRef = useRef<HTMLDivElement | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisNote, setAnalysisNote] = useState<string | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1440, h: 900 });
  const [previewWidth, setPreviewWidth] = useState<number>(680);
  const [customClockFontInput, setCustomClockFontInput] = useState<string>(prefs.clockCustomFont || "");
  const [showCustomClockInput, setShowCustomClockInput] = useState<boolean>(false);
  const [systemFont, setSystemFont] = useState<string>(() => loadSavedSystemFont());
  const [customSystemFontInput, setCustomSystemFontInput] = useState<string>("");
  const [showCustomSystemInput, setShowCustomSystemInput] = useState<boolean>(false);

  // Carrega as Google Fonts do catálogo quando o modal abre para exibir o preview real em cada card
  useEffect(() => {
    if (!open) return;
    setSystemFont(loadSavedSystemFont());
    for (const f of CLOCK_FONT_OPTIONS) {
      if (f.googleFamily) loadGoogleFont(f.googleFamily);
    }
    if (prefs.clockCustomFont) loadGoogleFont(prefs.clockCustomFont);
    for (const sf of SYSTEM_FONT_OPTIONS) {
      if (!sf.builtin) loadGoogleFont(sf.family);
    }
  }, [open, prefs.clockCustomFont]);

  // Mede as dimensões reais da tela (.stage-screen) e do container de preview para
  // garantir que a pré-visualização seja 100% idêntica ao resultado final
  useEffect(() => {
    if (!open) return;
    const syncSizes = () => {
      const stage = document.querySelector(".stage-screen");
      if (stage) {
        const rect = stage.getBoundingClientRect();
        if (rect.width > 100 && rect.height > 100) {
          setStageSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
        }
      } else if (typeof window !== "undefined") {
        setStageSize({ w: window.innerWidth, h: window.innerHeight });
      }
      if (previewFrameRef.current) {
        const w = previewFrameRef.current.clientWidth;
        if (w > 100) setPreviewWidth(w);
      }
    };
    syncSizes();
    const ro = new ResizeObserver(syncSizes);
    if (previewFrameRef.current) ro.observe(previewFrameRef.current);
    window.addEventListener("resize", syncSizes);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncSizes);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const preset = useMemo(() => findWallpaperPreset(prefs.wallpaperId), [prefs.wallpaperId]);
  const fontOption = useMemo(
    () => findClockFontOption(prefs.clockStyle, prefs.clockCustomFont),
    [prefs.clockStyle, prefs.clockCustomFont]
  );
  const liveClock = useMemo(() => formatClockParts(new Date(), null), [open]);

  const isCustom = prefs.wallpaperId === "custom" && Boolean(customWallpaper?.imageDataUrl);
  const previewBg = isCustom ? customWallpaper!.imageDataUrl : preset.src;
  const previewMask = isCustom ? customWallpaper!.foregroundDataUrl : preset.maskSrc;

  const previewScale = Math.min(
    previewWidth / Math.max(1, stageSize.w),
    360 / Math.max(1, stageSize.h)
  );
  const previewBoxW = Math.round(stageSize.w * previewScale);
  const previewBoxH = Math.round(stageSize.h * previewScale);

  const minTopPct = prefs.showClockDate ? 7.5 : 4.5;
  const placement = useClockPlacement(
    open && prefs.showDepthClock && prefs.depthEffect ? previewMask : null,
    previewStageRef,
    previewClockRef,
    `${open}:${stageSize.w}x${stageSize.h}:${previewWidth}:${prefs.clockStyle}:${prefs.clockCustomFont || ""}:${prefs.clockWeight}:${prefs.clockSize}:${prefs.showClockDate}:${previewBg}`,
    isCustom ? customWallpaper?.clockTopPct ?? 12 : 12,
    minTopPct
  );
  const previewClockTop = Math.max(2, Math.min(54, placement.topPct + (prefs.clockOffsetY || 0)));

  const previewVisual = useMemo(
    () =>
      resolveClockVisualStyle(prefs, {
        gradient: isCustom ? customWallpaper!.autoClockGradient : preset.clockGradient,
        solid: isCustom ? customWallpaper!.autoClockSolid : preset.clockSolid,
        shadow: isCustom ? customWallpaper!.autoClockShadow : preset.clockShadow
      }),
    [prefs.clockOpacity, isCustom, customWallpaper, preset]
  );

  const previewClockTypo = useMemo(
    () => getClockTypographyStyle(prefs, stageSize.w),
    [prefs.clockStyle, prefs.clockCustomFont, prefs.clockWeight, prefs.clockSize, stageSize.w]
  );

  const previewMaskStyle = useMemo(
    () => (previewMask ? buildForegroundMaskStyle(previewMask) : undefined),
    [previewMask]
  );

  if (!open) return null;

  const isDark = theme === "dark";
  const darkToneClass = isDark ? "brightness-[0.88]" : "brightness-100";
  const customNeedsUpgrade =
    isCustom && (customWallpaper?.engineVersion ?? 0) < DEPTH_ENGINE_VERSION;

  const runCustomAnalysis = async (source: Blob | string, encodeImage: boolean) => {
    setAnalyzing(true);
    setAnalysisNote("Iniciando engine de profundidade...");
    try {
      const result = await analyzeImageDepth(source, {
        encodeImage,
        onProgress: (p) => setAnalysisNote(formatProgress(p))
      });
      const imageDataUrl = result.imageDataUrl ?? (typeof source === "string" ? source : "");
      const hasSubject = Boolean(result.maskDataUrl && result.mode !== "none");
      const stored: StoredCustomWallpaper = {
        id: "custom-main",
        imageDataUrl,
        foregroundDataUrl: result.maskDataUrl,
        autoClockGradient: result.colors.gradient,
        autoClockSolid: result.colors.solid,
        autoClockShadow: result.colors.shadow,
        hasDepthSubject: hasSubject,
        depthMode: result.mode,
        engine: result.engine,
        engineVersion: DEPTH_ENGINE_VERSION
      };
      await saveCustomWallpaperToDb(stored);
      onChangeCustomWallpaper(stored);
      onChangePrefs({
        ...prefs,
        wallpaperId: "custom",
        showDepthClock: true,
        depthEffect: hasSubject,
        clockColor: "auto",
        clockOffsetY: 0
      });
      const modeText = DEPTH_MODE_LABEL[result.mode] || "Profundidade";
      setAnalysisNote(
        hasSubject
          ? `${modeText} (${Math.round(result.coverage * 100)}% primeiro plano)`
          : "Imagem aplicada — cena plana sem camada frontal"
      );
    } catch {
      setAnalysisNote("Não foi possível analisar esta imagem.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    void runCustomAnalysis(file, true);
  };

  const handleReanalyzeCustom = () => {
    if (!customWallpaper?.imageDataUrl || analyzing) return;
    void runCustomAnalysis(customWallpaper.imageDataUrl, false);
  };

  const currentWeight = Math.max(
    fontOption.minWeight,
    Math.min(fontOption.maxWeight, prefs.clockWeight || fontOption.defaultWeight)
  );

  return (
    <div
      className="app-content-area fixed inset-0 z-[95] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Definir Plano de Fundo"
        className={`flex max-h-[calc(100vh-44px)] w-full max-w-[760px] flex-col overflow-hidden rounded-3xl border shadow-2xl ${
          isDark
            ? "border-white/[0.1] bg-[#0b0c0e] text-white"
            : "border-black/[0.08] bg-white text-[#0f1115]"
        }`}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight">
              Plano de Fundo &amp; Relógio com Profundidade
            </h2>
            <p className={`text-[11px] ${isDark ? "text-white/50" : "text-black/50"}`}>
              Escolha a fonte, espessura e opacidade — a engine adapta posição e máscara automaticamente
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              isDark
                ? "bg-white/[0.08] text-white/75 hover:bg-white/[0.14] hover:text-white"
                : "bg-[#f4f4f1] text-black/60 hover:bg-black/10 hover:text-black"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          {/* Preview 1:1 escalado da viewport real (.stage-screen) */}
          <div ref={previewFrameRef} className="mb-4 flex w-full justify-center">
            <div
              style={{ width: `${previewBoxW}px`, height: `${previewBoxH}px` }}
              className="relative overflow-hidden rounded-2xl border border-black/10 bg-black/20 shadow-inner"
            >
            <div
              ref={previewStageRef}
              style={{
                width: `${stageSize.w}px`,
                height: `${stageSize.h}px`,
                transform: `scale(${previewScale})`,
                transformOrigin: "top left"
              }}
              className="pointer-events-none relative overflow-hidden select-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewBg}
                alt="Preview"
                draggable={false}
                className={`absolute inset-0 h-full w-full object-cover object-center ${darkToneClass}`}
              />
              {prefs.showDepthClock && (
                <div
                  style={{ top: `${previewClockTop}%` }}
                  className={`absolute inset-x-0 flex justify-center transition-opacity duration-200 ${
                    placement.ready ? "opacity-100" : "opacity-0"
                  }`}
                >
                  <div className="relative flex flex-col items-center">
                    {prefs.showClockDate && liveClock.dateLabel && (
                      <div
                        style={{
                          color: previewVisual.dateColor,
                          opacity: Math.max(0.45, Math.min(0.92, (prefs.clockOpacity ?? 100) / 100)),
                          textShadow: previewVisual.dateShadow,
                          fontSize: `${Math.max(14, Math.min(22, stageSize.w * 0.015))}px`
                        }}
                        className="pointer-events-none absolute bottom-[88%] whitespace-nowrap font-medium tracking-[-0.01em]"
                      >
                        {liveClock.dateLabel}
                      </div>
                    )}
                    <div
                      ref={previewClockRef}
                      className="flex items-baseline justify-center leading-none tabular-nums"
                      style={previewClockTypo}
                    >
                      <div
                        className="flex items-baseline justify-center leading-none tabular-nums"
                        style={{
                          ...previewVisual.textStyle,
                          padding: "0.14em 0.18em",
                          margin: "-0.14em -0.18em",
                          transform: placement.scaleFactor !== 1 ? `scale(${placement.scaleFactor})` : undefined,
                          transformOrigin: "center top"
                        }}
                      >
                        <span>{liveClock.hours}</span>
                        <span className="mx-[0.02em] -translate-y-[0.07em] opacity-90">:</span>
                        <span>{liveClock.minutes}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {prefs.showDepthClock && prefs.depthEffect && previewMask && previewMaskStyle && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewBg}
                  alt=""
                  draggable={false}
                  style={previewMaskStyle}
                  className={`absolute inset-0 h-full w-full object-cover object-center ${darkToneClass}`}
                />
              )}
            </div>

            {/* Status da análise automática */}
            <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10.5px] font-medium text-white backdrop-blur-md">
              {analyzing ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{analysisNote || "Analisando profundidade..."}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3 text-sky-300" />
                  <span>
                    {analysisNote ||
                      (previewMask && prefs.depthEffect
                        ? isCustom && customWallpaper?.depthMode
                          ? `${DEPTH_MODE_LABEL[customWallpaper.depthMode] || "Profundidade"} ativa`
                          : "Camada de profundidade ativa"
                        : "Camada simples")}
                  </span>
                </>
              )}
            </div>

            {customNeedsUpgrade && !analyzing && (
              <button
                type="button"
                onClick={handleReanalyzeCustom}
                className="absolute right-2.5 bottom-2.5 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10.5px] font-semibold text-[#0b0c0e] shadow backdrop-blur-md transition-transform hover:scale-[1.02]"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refinar com IA</span>
              </button>
            )}
            </div>
          </div>

          {/* Blocos estilo Centro de Controle do macOS */}
          <div className="mb-4 space-y-2.5">
            {/* Linha 1: 3 blocos-pílula de toggle (Relógio, Data, Profundidade) */}
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  id: "clock",
                  label: "Relógio",
                  sub: prefs.showDepthClock ? "Ativo" : "Oculto",
                  active: prefs.showDepthClock,
                  disabled: false,
                  icon: <Clock className="h-4 w-4" />,
                  onClick: () => onChangePrefs({ ...prefs, showDepthClock: !prefs.showDepthClock })
                },
                {
                  id: "date",
                  label: "Data",
                  sub: prefs.showClockDate && prefs.showDepthClock ? "Acima da hora" : "Oculta",
                  active: prefs.showClockDate && prefs.showDepthClock,
                  disabled: !prefs.showDepthClock,
                  icon: <Calendar className="h-4 w-4" />,
                  onClick: () => onChangePrefs({ ...prefs, showClockDate: !prefs.showClockDate })
                },
                {
                  id: "depth",
                  label: "Profundidade",
                  sub: prefs.depthEffect && previewMask && prefs.showDepthClock ? "Camada ativa" : "Desligado",
                  active: Boolean(prefs.depthEffect && previewMask && prefs.showDepthClock),
                  disabled: !previewMask || !prefs.showDepthClock,
                  icon: <Layers className="h-4 w-4" />,
                  onClick: () => onChangePrefs({ ...prefs, depthEffect: !prefs.depthEffect })
                }
              ].map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  disabled={tile.disabled}
                  onClick={tile.onClick}
                  className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all disabled:opacity-40 ${
                    isDark
                      ? "border-white/[0.08] bg-[#14171e] hover:bg-[#191d26]"
                      : "border-black/[0.06] bg-[#f4f4f1] hover:bg-[#ecece7]"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                      tile.active
                        ? "bg-sky-500 text-white shadow-sm shadow-sky-500/30"
                        : isDark
                          ? "bg-white/10 text-white/60"
                          : "bg-black/[0.08] text-black/55"
                    }`}
                  >
                    {tile.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-semibold leading-tight">{tile.label}</div>
                    <div className="truncate text-[10px] opacity-55">{tile.sub}</div>
                  </div>
                </button>
              ))}
            </div>

            {/* Linha 2: Bloco de Fontes Variáveis do Relógio + Bloco de Ajustes (Sliders estilo macOS) */}
            <div className="grid gap-2.5 md:grid-cols-[1.25fr_1fr]">
              {/* Bloco: Fontes variáveis do relógio */}
              <div
                className={`rounded-2xl border p-3 ${
                  isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.06] bg-[#f4f4f1]"
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold opacity-75">
                    Fonte do relógio · Variáveis
                  </span>
                  <button
                    type="button"
                    disabled={!prefs.showDepthClock}
                    onClick={() => setShowCustomClockInput((v) => !v)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors disabled:opacity-40 ${
                      isDark
                        ? "bg-white/10 text-white/80 hover:bg-white/18"
                        : "bg-white text-black/70 shadow-xs hover:bg-black/5"
                    }`}
                  >
                    {showCustomClockInput ? "Fechar" : "+ Google Font"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {CLOCK_FONT_OPTIONS.map((font) => {
                    const active = prefs.clockStyle === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        disabled={!prefs.showDepthClock}
                        onClick={() => {
                          if (font.googleFamily) loadGoogleFont(font.googleFamily);
                          onChangePrefs({
                            ...prefs,
                            clockStyle: font.id,
                            clockWeight: font.defaultWeight
                          });
                        }}
                        className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 transition-all disabled:opacity-40 ${
                          active
                            ? "border-sky-500 bg-sky-500 text-white shadow-sm shadow-sky-500/25"
                            : isDark
                              ? "border-white/[0.07] bg-white/[0.04] text-white/90 hover:bg-white/[0.1]"
                              : "border-black/[0.06] bg-white text-[#0f1115] hover:bg-black/[0.04]"
                        }`}
                      >
                        <span
                          style={{
                            fontFamily: font.fontFamily,
                            fontWeight: font.defaultWeight,
                            letterSpacing: font.letterSpacing
                          }}
                          className="text-[17px] leading-none tabular-nums"
                        >
                          {font.sample}
                        </span>
                        <span className="mt-1 truncate text-[9.5px] font-medium opacity-80">
                          {font.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {showCustomClockInput && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = customClockFontInput.trim();
                      if (!clean) return;
                      loadGoogleFont(clean);
                      onChangePrefs({
                        ...prefs,
                        clockStyle: "custom-google",
                        clockCustomFont: clean,
                        clockWeight: 700
                      });
                      setShowCustomClockInput(false);
                    }}
                    className="mt-2 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={customClockFontInput}
                      onChange={(e) => setCustomClockFontInput(e.target.value)}
                      placeholder="Ex: Raleway, Rubik, Inter..."
                      className={`flex-1 rounded-xl border px-2.5 py-1 text-[11px] focus:outline-none ${
                        isDark
                          ? "border-white/15 bg-[#0b0c0e] text-white placeholder:text-white/35 focus:border-sky-400"
                          : "border-black/10 bg-white text-[#0f1115] placeholder:text-black/35 focus:border-sky-500"
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={!customClockFontInput.trim()}
                      className="rounded-xl bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                    >
                      Aplicar
                    </button>
                  </form>
                )}
              </div>

              {/* Bloco: Sliders táteis estilo Centro de Controle do macOS */}
              <div
                className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3 ${
                  isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.06] bg-[#f4f4f1]"
                }`}
              >
                <span className="text-[11px] font-semibold opacity-75">Ajustes do relógio</span>

                {[
                  {
                    label: "Espessura",
                    valueText: `${currentWeight}`,
                    min: fontOption.minWeight,
                    max: fontOption.maxWeight,
                    step: 100,
                    value: currentWeight,
                    onChange: (v: number) => onChangePrefs({ ...prefs, clockWeight: v })
                  },
                  {
                    label: "Tamanho",
                    valueText: `${prefs.clockSize || 100}%`,
                    min: 75,
                    max: 135,
                    step: 1,
                    value: prefs.clockSize || 100,
                    onChange: (v: number) => onChangePrefs({ ...prefs, clockSize: v })
                  },
                  {
                    label: "Opacidade",
                    valueText: `${prefs.clockOpacity}%`,
                    min: 35,
                    max: 100,
                    step: 1,
                    value: prefs.clockOpacity,
                    onChange: (v: number) => onChangePrefs({ ...prefs, clockOpacity: v })
                  }
                ].map((sl) => {
                  const pct = Math.max(0, Math.min(100, ((sl.value - sl.min) / Math.max(1, sl.max - sl.min)) * 100));
                  return (
                    <div key={sl.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold opacity-75">{sl.label}</span>
                        <span className="tabular-nums opacity-60">{sl.valueText}</span>
                      </div>
                      <div
                        className={`relative h-5 w-full overflow-hidden rounded-full ${
                          isDark ? "bg-white/[0.08]" : "bg-black/[0.08]"
                        }`}
                      >
                        <div
                          style={{ width: `${pct}%` }}
                          className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-sky-500/85"
                        />
                        <input
                          type="range"
                          disabled={!prefs.showDepthClock}
                          min={sl.min}
                          max={sl.max}
                          step={sl.step}
                          value={sl.value}
                          onChange={(e) => sl.onChange(Number(e.target.value))}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>
                  );
                })}

                {/* Slider de Altura com botão Auto */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-semibold opacity-75">Altura</span>
                    {prefs.clockOffsetY ? (
                      <button
                        type="button"
                        onClick={() => onChangePrefs({ ...prefs, clockOffsetY: 0 })}
                        className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-500"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>Auto</span>
                      </button>
                    ) : (
                      <span className="tabular-nums opacity-60">Auto</span>
                    )}
                  </div>
                  <div
                    className={`relative h-5 w-full overflow-hidden rounded-full ${
                      isDark ? "bg-white/[0.08]" : "bg-black/[0.08]"
                    }`}
                  >
                    <div
                      style={{ width: `${(((prefs.clockOffsetY || 0) + 14) / 28) * 100}%` }}
                      className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-sky-500/85"
                    />
                    <input
                      type="range"
                      disabled={!prefs.showDepthClock}
                      min={-14}
                      max={14}
                      step={1}
                      value={prefs.clockOffsetY || 0}
                      onChange={(e) =>
                        onChangePrefs({ ...prefs, clockOffsetY: Number(e.target.value) })
                      }
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Linha 3: Bloco de Fonte do Sistema & Apps */}
            <div
              className={`rounded-2xl border p-3 ${
                isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.06] bg-[#f4f4f1]"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold opacity-75">
                  <Type className="h-3.5 w-3.5" />
                  <span>Fonte do sistema e dos apps</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-medium opacity-55">{systemFont}</span>
                  <button
                    type="button"
                    onClick={() => setShowCustomSystemInput((v) => !v)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      isDark
                        ? "bg-white/10 text-white/80 hover:bg-white/18"
                        : "bg-white text-black/70 shadow-xs hover:bg-black/5"
                    }`}
                  >
                    {showCustomSystemInput ? "Fechar" : "+ Google Font"}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {SYSTEM_FONT_OPTIONS.map((sf) => {
                  const active = systemFont.toLowerCase() === sf.family.toLowerCase();
                  return (
                    <button
                      key={sf.id}
                      type="button"
                      onClick={() => {
                        applySystemFont(sf.family);
                        setSystemFont(sf.family);
                      }}
                      style={{
                        fontFamily: sf.builtin && sf.cssVar ? sf.cssVar : `"${sf.family}", sans-serif`
                      }}
                      className={`truncate rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-all ${
                        active
                          ? "border-sky-500 bg-sky-500 text-white shadow-sm shadow-sky-500/25"
                          : isDark
                            ? "border-white/[0.07] bg-white/[0.04] text-white/85 hover:bg-white/[0.1]"
                            : "border-black/[0.06] bg-white text-[#0f1115] hover:bg-black/[0.04]"
                      }`}
                    >
                      {sf.label}
                    </button>
                  );
                })}
              </div>
              {showCustomSystemInput && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = customSystemFontInput.trim();
                    if (!clean) return;
                    applySystemFont(clean);
                    setSystemFont(clean);
                    setCustomSystemFontInput("");
                    setShowCustomSystemInput(false);
                  }}
                  className="mt-2 flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    autoFocus
                    value={customSystemFontInput}
                    onChange={(e) => setCustomSystemFontInput(e.target.value)}
                    placeholder="Qualquer Google Font para todo o sistema (ex: Figtree, Lato)..."
                    className={`flex-1 rounded-xl border px-2.5 py-1 text-[11px] focus:outline-none ${
                      isDark
                        ? "border-white/15 bg-[#0b0c0e] text-white placeholder:text-white/35 focus:border-sky-400"
                        : "border-black/10 bg-white text-[#0f1115] placeholder:text-black/35 focus:border-sky-500"
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={!customSystemFontInput.trim()}
                    className="rounded-xl bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                  >
                    Aplicar
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Grade de Wallpapers + Upload com análise automática */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {WALLPAPER_PRESETS.map((wp) => {
              const active = prefs.wallpaperId === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => {
                    setAnalysisNote(null);
                    onChangePrefs({
                      ...prefs,
                      wallpaperId: wp.id,
                      depthEffect: Boolean(wp.maskSrc),
                      clockOffsetY: 0
                    });
                  }}
                  className={`group relative overflow-hidden rounded-2xl border text-left transition-all ${
                    active
                      ? isDark
                        ? "border-white ring-2 ring-white/40"
                        : "border-[#0f1115] ring-2 ring-black/20"
                      : isDark
                      ? "border-white/[0.08] hover:border-white/25"
                      : "border-black/[0.08] hover:border-black/25"
                  }`}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={wp.thumbSrc}
                      alt={wp.name}
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0b0c0e] shadow">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div
                    className={`truncate px-2.5 py-1.5 text-[11px] font-medium ${
                      isDark ? "bg-[#14171e] text-white/85" : "bg-[#f4f4f1] text-[#0f1115]"
                    }`}
                  >
                    {wp.name}
                  </div>
                </button>
              );
            })}

            {/* Card de Upload Personalizado com Análise Automática por IA */}
            <button
              type="button"
              disabled={analyzing}
              onClick={() => fileInputRef.current?.click()}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border border-dashed text-left transition-colors ${
                prefs.wallpaperId === "custom" && customWallpaper?.imageDataUrl
                  ? isDark
                    ? "border-white ring-2 ring-white/40"
                    : "border-[#0f1115] ring-2 ring-black/20"
                  : isDark
                  ? "border-white/20 bg-white/[0.03] hover:border-white/40 hover:bg-white/[0.06]"
                  : "border-black/20 bg-[#f4f4f1]/60 hover:border-black/35 hover:bg-[#f4f4f1]"
              }`}
            >
              <div className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden">
                {customWallpaper?.imageDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={customWallpaper.imageDataUrl}
                    alt="Sua foto"
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 opacity-60">
                    <ImagePlus className="h-5 w-5 transition-transform group-hover:scale-110" />
                    <span className="text-[9.5px] font-medium">IA Depth</span>
                  </div>
                )}
                {prefs.wallpaperId === "custom" && customWallpaper?.imageDataUrl && (
                  <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0b0c0e] shadow">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
              </div>
              <div
                className={`px-2.5 py-1.5 text-[11px] font-medium ${
                  isDark ? "bg-[#14171e] text-white/80" : "bg-[#f4f4f1] text-[#0f1115]"
                }`}
              >
                {analyzing ? "Analisando..." : "Enviar foto"}
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
