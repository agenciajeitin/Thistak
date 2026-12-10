"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { ThemeMode } from "@/lib/types";
import {
  findClockFontOption,
  findWallpaperPreset,
  type WallpaperPrefs
} from "@/lib/wallpapers";
import { loadGoogleFont } from "@/lib/google-fonts";
import type { StoredCustomWallpaper } from "@/lib/wallpaper-db";
import { analyzeImageDepth } from "@/lib/depth-engine/client";
import { useClockPlacement } from "@/lib/depth-engine/use-clock-placement";

interface WallpaperBackgroundProps {
  theme: ThemeMode;
  prefs: WallpaperPrefs;
  customWallpaper: StoredCustomWallpaper | null;
  timezone: string | null;
  blurred?: boolean;
  pageActive: boolean;
  onReady?: () => void;
}

export function formatClockParts(
  date: Date,
  timeZone: string | null
): { hours: string; minutes: string; dateLabel: string } {
  const opts = timeZone ? { timeZone } : {};
  try {
    const parts = new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      minute: "2-digit",
      hour12: false,
      ...opts
    }).formatToParts(date);
    const h = parts.find((p) => p.type === "hour")?.value ?? "00";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    const rawDate = new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      ...opts
    }).format(date);
    const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
    return {
      hours: String(Number(h) % 24),
      minutes: m.padStart(2, "0"),
      dateLabel
    };
  } catch {
    return {
      hours: String(date.getHours()),
      minutes: String(date.getMinutes()).padStart(2, "0"),
      dateLabel: ""
    };
  }
}

export function getClockTypographyStyle(
  prefs: Pick<WallpaperPrefs, "clockStyle" | "clockCustomFont" | "clockWeight" | "clockSize">,
  viewportWidth?: number
): React.CSSProperties {
  const opt = findClockFontOption(prefs.clockStyle, prefs.clockCustomFont);
  const weight = Math.max(opt.minWeight, Math.min(opt.maxWeight, prefs.clockWeight || opt.defaultWeight));
  const scale = opt.baseScale * ((prefs.clockSize || 100) / 100);
  const basePx =
    typeof viewportWidth === "number" && viewportWidth > 0
      ? Math.max(132, Math.min(310, viewportWidth * 0.24)) * scale
      : null;
  return {
    fontFamily: opt.fontFamily,
    fontWeight: weight,
    letterSpacing: opt.letterSpacing,
    fontSize: basePx !== null ? `${basePx.toFixed(1)}px` : `calc(clamp(132px, 24vw, 310px) * ${scale.toFixed(3)})`,
    transform: `scaleY(${opt.scaleY})`,
    transformOrigin: "center top"
  };
}

export function resolveClockVisualStyle(
  prefs: Pick<WallpaperPrefs, "clockOpacity">,
  autoColors: { gradient: string; solid: string; shadow: string }
): { textStyle: React.CSSProperties; dateColor: string; dateShadow: string } {
  const opacity = Math.max(0.35, Math.min(1, (prefs.clockOpacity ?? 100) / 100));
  const isLightShadow = autoColors.shadow.includes("255,255,255");
  return {
    textStyle: {
      backgroundImage: autoColors.gradient,
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      color: "transparent",
      opacity,
      filter: isLightShadow
        ? `drop-shadow(${autoColors.shadow})`
        : `drop-shadow(0 2px 10px rgba(15,23,42,0.22)) drop-shadow(${autoColors.shadow})`
    },
    dateColor: autoColors.solid,
    dateShadow: isLightShadow ? "0 1px 10px rgba(255,255,255,0.35)" : "0 2px 14px rgba(15,23,42,0.34)"
  };
}

export function buildForegroundMaskStyle(maskSrc: string): React.CSSProperties {
  const url = `url("${maskSrc}")`;
  return {
    WebkitMaskImage: url,
    maskImage: url,
    WebkitMaskSize: "cover",
    maskSize: "cover",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat"
  };
}

export function WallpaperBackground({
  theme,
  prefs,
  customWallpaper,
  timezone,
  blurred = false,
  pageActive,
  onReady
}: WallpaperBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef<HTMLDivElement | null>(null);
  const [clock, setClock] = useState(() => formatClockParts(new Date(), timezone));
  const [autoMask, setAutoMask] = useState<{ src: string; mask: string | null } | null>(null);

  const preset = useMemo(() => findWallpaperPreset(prefs.wallpaperId), [prefs.wallpaperId]);

  const isCustom = prefs.wallpaperId === "custom" && Boolean(customWallpaper?.imageDataUrl);
  const bgSrc = isCustom ? (customWallpaper!.imageDataUrl as string) : preset.src;
  const maskSrc = isCustom
    ? customWallpaper!.foregroundDataUrl
    : preset.maskSrc ?? (autoMask?.src === bgSrc ? autoMask.mask : null);

  // Fallback automático apenas se um preset não tiver máscara pré-gerada no manifesto
  useEffect(() => {
    if (isCustom || preset.maskSrc || autoMask?.src === bgSrc) return;
    let cancelled = false;
    void analyzeImageDepth(bgSrc)
      .then((result) => {
        if (!cancelled) setAutoMask({ src: bgSrc, mask: result.maskDataUrl });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [autoMask?.src, bgSrc, isCustom, preset.maskSrc]);

  const fontOption = useMemo(
    () => findClockFontOption(prefs.clockStyle, prefs.clockCustomFont),
    [prefs.clockStyle, prefs.clockCustomFont]
  );

  useEffect(() => {
    if (fontOption.googleFamily) loadGoogleFont(fontOption.googleFamily);
  }, [fontOption.googleFamily]);

  const minTopPct = prefs.showClockDate ? 7.5 : 4.5;
  const placement = useClockPlacement(
    prefs.showDepthClock && prefs.depthEffect ? maskSrc : null,
    containerRef,
    clockRef,
    `${prefs.clockStyle}:${prefs.clockCustomFont || ""}:${prefs.clockWeight}:${prefs.clockSize}:${prefs.showClockDate}:${clock.hours.length}:${bgSrc}`,
    isCustom ? customWallpaper?.clockTopPct ?? 12 : 12,
    minTopPct
  );

  const finalClockTop = Math.max(2, Math.min(54, placement.topPct + (prefs.clockOffsetY || 0)));

  const visual = useMemo(
    () =>
      resolveClockVisualStyle(prefs, {
        gradient: isCustom ? customWallpaper!.autoClockGradient : preset.clockGradient,
        solid: isCustom ? customWallpaper!.autoClockSolid : preset.clockSolid,
        shadow: isCustom ? customWallpaper!.autoClockShadow : preset.clockShadow
      }),
    [prefs.clockOpacity, isCustom, customWallpaper, preset]
  );

  // Atualiza o relógio apenas enquanto a tela está ativa; pausa 100% ao sair da aba
  useEffect(() => {
    if (!pageActive) return;
    const sync = () => setClock(formatClockParts(new Date(), timezone));
    sync();
    const timer = window.setInterval(sync, 5000);
    return () => window.clearInterval(timer);
  }, [pageActive, timezone]);

  // Avisa imediatamente o preloader quando a imagem principal carregar
  useEffect(() => {
    const img = new Image();
    img.src = bgSrc;
    if (img.complete) {
      onReady?.();
      return;
    }
    const done = () => onReady?.();
    img.addEventListener("load", done);
    img.addEventListener("error", done);
    return () => {
      img.removeEventListener("load", done);
      img.removeEventListener("error", done);
    };
  }, [bgSrc, onReady]);

  const typographyStyle = useMemo(
    () => getClockTypographyStyle(prefs),
    [prefs.clockStyle, prefs.clockCustomFont, prefs.clockWeight, prefs.clockSize]
  );

  const maskStyle = useMemo(
    () => (maskSrc ? buildForegroundMaskStyle(maskSrc) : undefined),
    [maskSrc]
  );

  const darkToneClass = theme === "dark" ? "brightness-[0.88]" : "brightness-100";

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[1px] z-0 overflow-hidden bg-[#0b0c0e] select-none"
    >
      <div
        className={`relative h-full w-full transition-[filter,transform] duration-500 ease-out ${
          blurred
            ? theme === "dark"
              ? "scale-[1.035] blur-[14px] brightness-[0.72]"
              : "scale-[1.035] blur-[14px] brightness-[0.94]"
            : "scale-100 blur-0 brightness-100"
        }`}
      >
        {/* Camada 1: Imagem de fundo principal */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={bgSrc}
          alt=""
          draggable={false}
          className={`absolute inset-0 h-full w-full object-cover object-center transition-[opacity,filter] duration-500 ${darkToneClass}`}
        />

        {/* Camada 2: Relógio estilo macOS / iPadOS atrás da silhueta detectada */}
        {prefs.showDepthClock && (
          <div
            style={{ top: `${finalClockTop}%` }}
            className={`absolute inset-x-0 flex justify-center transition-opacity duration-300 ${
              placement.ready ? "opacity-100" : "opacity-0"
            }`}
          >
            <div className="relative flex flex-col items-center">
              {prefs.showClockDate && clock.dateLabel && (
                <div
                  style={{
                    color: visual.dateColor,
                    opacity: Math.max(0.45, Math.min(0.92, (prefs.clockOpacity ?? 100) / 100)),
                    textShadow: visual.dateShadow
                  }}
                  className="pointer-events-none absolute bottom-[88%] whitespace-nowrap text-[clamp(14px,1.5vw,22px)] font-medium tracking-[-0.01em]"
                >
                  {clock.dateLabel}
                </div>
              )}
              <div
                ref={clockRef}
                className="flex items-baseline justify-center leading-none tabular-nums"
                style={typographyStyle}
              >
                <div
                  className="flex items-baseline justify-center leading-none tabular-nums"
                  style={{
                    ...visual.textStyle,
                    padding: "0.14em 0.18em",
                    margin: "-0.14em -0.18em",
                    transform: placement.scaleFactor !== 1 ? `scale(${placement.scaleFactor})` : undefined,
                    transformOrigin: "center top"
                  }}
                >
                  <span>{clock.hours}</span>
                  <span className="mx-[0.02em] -translate-y-[0.07em] opacity-90">:</span>
                  <span>{clock.minutes}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Camada 3: Primeiro plano mascarado pixel-a-pixel com a própria foto */}
        {prefs.showDepthClock && prefs.depthEffect && maskSrc && maskStyle && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={bgSrc}
            alt=""
            draggable={false}
            style={maskStyle}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-[filter] duration-500 ${darkToneClass}`}
          />
        )}
      </div>
    </div>
  );
}
