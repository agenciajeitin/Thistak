"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type {
  AppContextMenuRequest,
  OnlinePeerSummary,
  ThemeMode,
  UserProfile,
  WindowBounds,
  WorkspaceAppDefinition
} from "@/lib/types";

type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

interface FloatingAppWindowProps {
  app: WorkspaceAppDefinition;
  isOpen: boolean;
  isFocused: boolean;
  isMaximized: boolean;
  zIndex: number;
  cascadeIndex: number;
  windowBounds: WindowBounds | null;
  theme: ThemeMode;
  userProfile?: UserProfile;
  appState: Record<string, unknown>;
  onChangeAppState: (partial: Record<string, unknown>) => void;
  onChangeWindowBounds: (bounds: WindowBounds, forceUnmaximize?: boolean) => void;
  onFocus: () => void;
  onToggleMaximize: () => void;
  onMinimize: () => void;
  onOpenContextMenu?: (request: AppContextMenuRequest) => void;
  onlinePeers?: OnlinePeerSummary[];
  remoteCursors?: Array<{
    clientId: string;
    name: string;
    color: string;
    avatarDataUrl?: string;
    x: number;
    y: number;
  }>;
  onInvitePeerToApp?: (opts: {
    targetClientId?: string;
    appId: string;
    boardId?: string | null;
    boardName?: string;
  }) => void;
}

const MIN_W = 340;
const MIN_H = 220;

export function FloatingAppWindow({
  app,
  isOpen,
  isFocused,
  isMaximized,
  zIndex,
  cascadeIndex,
  windowBounds,
  theme,
  userProfile,
  appState,
  onChangeAppState,
  onChangeWindowBounds,
  onFocus,
  onToggleMaximize,
  onMinimize,
  onOpenContextMenu,
  onlinePeers,
  remoteCursors = [],
  onInvitePeerToApp
}: FloatingAppWindowProps) {
  const isDark = theme === "dark";
  const rawDocTitle = appState?.documentTitle;
  const documentTitle = typeof rawDocTitle === "string" ? rawDocTitle.trim() : "";
  const AppComponent = app.component;

  const sectionRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const zoomHideTimerRef = useRef<number | null>(null);
  const [liveBounds, setLiveBounds] = useState<WindowBounds | null>(windowBounds);
  const [isInteracting, setIsInteracting] = useState(false);
  const [appZoom, setAppZoom] = useState<number>(1);
  const [showZoomPill, setShowZoomPill] = useState(false);

  // Zoom por gesto de pinça no touchpad (Ctrl+wheel) dentro de qualquer app
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const target = e.target as HTMLElement | null;
      // O canvas infinito do Miro já possui seu próprio zoom nativo de câmera
      if (target?.closest("[data-board-canvas='true']")) return;
      e.preventDefault();
      e.stopPropagation();
      setAppZoom((prev) => {
        const factor = Math.exp(-e.deltaY * 0.0045);
        const next = Math.max(0.65, Math.min(1.6, Number((prev * factor).toFixed(3))));
        return Math.abs(next - 1) < 0.025 ? 1 : next;
      });
      setShowZoomPill(true);
      if (zoomHideTimerRef.current) window.clearTimeout(zoomHideTimerRef.current);
      zoomHideTimerRef.current = window.setTimeout(() => setShowZoomPill(false), 1800);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (zoomHideTimerRef.current) window.clearTimeout(zoomHideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isInteracting) {
      setLiveBounds(windowBounds);
    }
  }, [windowBounds, isInteracting]);

  // Define tamanho e posição inicial em cascata na primeira abertura se não houver bounds salvos
  useEffect(() => {
    if (!isOpen || liveBounds || isMaximized) return;
    const parent = sectionRef.current?.parentElement;
    if (!parent) return;

    const pRect = parent.getBoundingClientRect();
    const defaultW = Math.min(760, Math.max(MIN_W, Math.round(pRect.width * 0.62)));
    const defaultH = Math.min(540, Math.max(MIN_H, Math.round(pRect.height * 0.72)));
    const offset = (cascadeIndex % 6) * 28;
    const baseX = Math.max(16, Math.round((pRect.width - defaultW) / 2) - 40 + offset);
    const baseY = Math.max(16, Math.round((pRect.height - defaultH) / 2) - 32 + offset);

    const initial: WindowBounds = {
      x: Math.min(Math.max(12, baseX), Math.max(12, Math.round(pRect.width - defaultW - 12))),
      y: Math.min(Math.max(12, baseY), Math.max(12, Math.round(pRect.height - defaultH - 16))),
      width: defaultW,
      height: defaultH
    };

    setLiveBounds(initial);
    onChangeWindowBounds(initial);
  }, [isOpen, liveBounds, isMaximized, cascadeIndex, onChangeWindowBounds]);

  const getCurrentBoundsInParent = useCallback((): {
    bounds: WindowBounds;
    parentW: number;
    parentH: number;
  } | null => {
    const el = sectionRef.current;
    const parent = el?.parentElement;
    if (!el || !parent) return null;

    const pRect = parent.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    return {
      bounds: {
        x: Math.round(rect.left - pRect.left),
        y: Math.round(rect.top - pRect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      },
      parentW: pRect.width,
      parentH: pRect.height
    };
  }, []);

  const startResize = useCallback(
    (dir: ResizeDir) => (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      onFocus();

      const info = getCurrentBoundsInParent();
      if (!info) return;

      const { bounds: start, parentW, parentH } = info;
      const startX = e.clientX;
      const startY = e.clientY;
      let latest: WindowBounds = { ...start };

      // Se estava em tela toda, sai do modo maximizado mantendo exatamente o tamanho atual para redimensionar dali
      if (isMaximized) {
        onChangeWindowBounds(start, true);
      }

      setIsInteracting(true);
      setLiveBounds(start);

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        let nextX = start.x;
        let nextY = start.y;
        let nextW = start.width;
        let nextH = start.height;

        if (dir.includes("e")) {
          nextW = Math.max(MIN_W, Math.min(parentW * 1.4, start.width + dx));
        }
        if (dir.includes("s")) {
          nextH = Math.max(MIN_H, Math.min(parentH * 1.4, start.height + dy));
        }
        if (dir.includes("w")) {
          const maxLeftDelta = start.width - MIN_W;
          const clampedDx = Math.min(maxLeftDelta, dx);
          nextX = start.x + clampedDx;
          nextW = start.width - clampedDx;
        }
        if (dir.includes("n")) {
          const maxTopDelta = start.height - MIN_H;
          const minTopDelta = -start.y;
          const clampedDy = Math.max(minTopDelta, Math.min(maxTopDelta, dy));
          nextY = start.y + clampedDy;
          nextH = start.height - clampedDy;
        }

        latest = {
          x: Math.round(nextX),
          y: Math.round(nextY),
          width: Math.round(nextW),
          height: Math.round(nextH)
        };
        setLiveBounds(latest);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        setIsInteracting(false);
        onChangeWindowBounds(latest, true);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [getCurrentBoundsInParent, isMaximized, onChangeWindowBounds, onFocus]
  );

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      onFocus();
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      e.preventDefault();
      const info = getCurrentBoundsInParent();
      if (!info) return;

      const { bounds: start, parentW, parentH } = info;
      const startX = e.clientX;
      const startY = e.clientY;
      let latest: WindowBounds = { ...start };
      let moved = false;

      setIsInteracting(true);
      setLiveBounds(start);

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (!moved && Math.hypot(dx, dy) < 3) return;
        if (!moved) {
          moved = true;
          if (isMaximized) {
            onChangeWindowBounds(start, true);
          }
        }

        // Permite arrastar parcialmente para fora nas laterais (mantendo 80px alcançáveis)
        // e para baixo até sobrar uma ponta de 44px da janela visível para cima (nunca se perde!)
        const minX = -start.width + 80;
        const maxX = parentW - 80;
        const minY = 0;
        const maxY = parentH - 44;

        const nextX = Math.max(minX, Math.min(maxX, start.x + dx));
        const nextY = Math.max(minY, Math.min(maxY, start.y + dy));

        latest = {
          ...start,
          x: Math.round(nextX),
          y: Math.round(nextY)
        };
        setLiveBounds(latest);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        setIsInteracting(false);
        if (moved) {
          onChangeWindowBounds(latest, true);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [getCurrentBoundsInParent, isMaximized, onChangeWindowBounds, onFocus]
  );

  const customStyle: React.CSSProperties = {
    zIndex,
    ...(!isMaximized && liveBounds
      ? {
          left: `${liveBounds.x}px`,
          top: `${liveBounds.y}px`,
          width: `${liveBounds.width}px`,
          height: `${liveBounds.height}px`,
          transform: isOpen ? "none" : "translateY(10px) scale(0.97)"
        }
      : {})
  };

  const isSolidSurface = app.id === "app-1" || app.id === "app-2";

  return (
    <section
      ref={sectionRef}
      data-app-window-id={app.id}
      style={customStyle}
      onPointerDown={onFocus}
      aria-hidden={!isOpen}
      aria-label={`Janela ${app.name}`}
      className={`floating-window ${isOpen ? "is-open" : ""} ${isMaximized ? "is-maximized" : ""} ${
        isDark ? "is-dark" : ""
      } ${isSolidSurface ? "is-solid-surface" : ""} ${isFocused ? "is-focused" : "is-unfocused"} ${
        isInteracting ? "is-interacting" : ""
      }`}
    >
      {/* 8 alças invisíveis de redimensionamento — ativas inclusive em tela toda */}
      <div className="resize-handle resize-handle--n" onPointerDown={startResize("n")} />
      <div className="resize-handle resize-handle--s" onPointerDown={startResize("s")} />
      <div className="resize-handle resize-handle--e" onPointerDown={startResize("e")} />
      <div className="resize-handle resize-handle--w" onPointerDown={startResize("w")} />
      <div className="resize-handle resize-handle--nw" onPointerDown={startResize("nw")} />
      <div className="resize-handle resize-handle--ne" onPointerDown={startResize("ne")} />
      <div className="resize-handle resize-handle--sw" onPointerDown={startResize("sw")} />
      <div className="resize-handle resize-handle--se" onPointerDown={startResize("se")} />

      <header
        onPointerDown={startDrag}
        onDoubleClick={onToggleMaximize}
        className={`grid h-10 shrink-0 select-none grid-cols-3 items-center border-b px-4 ${
          isDark
            ? "border-white/[0.08] bg-[#16181f]"
            : "border-black/[0.08] bg-[#f5f6f8]"
        }`}
      >
        {/* Esquerda: Nome do App */}
        <div className="flex min-w-0 items-center">
          <span
            className={`truncate text-[13px] font-semibold tracking-tight ${
              isDark ? "text-white/90" : "text-neutral-950"
            }`}
          >
            {app.name}
          </span>
        </div>

        {/* Centro: Nome do documento (só aparece se houver documento) */}
        <div className="flex min-w-0 items-center justify-center">
          {documentTitle ? (
            <span
              className={`truncate text-[12px] font-medium ${
                isDark ? "text-white/60" : "text-neutral-500"
              }`}
            >
              {documentTitle}
            </span>
          ) : null}
        </div>

        {/* Direita: Bolinha amarela (minimizar) e verde (expandir) */}
        <div className="flex items-center justify-end">
          <div className="traffic-lights" role="group" aria-label="Controles da janela">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMinimize();
              }}
              aria-label="Minimizar janela"
              title="Minimizar"
              className="traffic-dot traffic-dot--minimize"
            >
              <svg viewBox="0 0 10 10" className="traffic-glyph" aria-hidden="true">
                <path d="M2.2 5 H7.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMaximize();
              }}
              aria-label={isMaximized ? "Restaurar tamanho" : "Expandir janela"}
              title={isMaximized ? "Restaurar" : "Expandir"}
              className="traffic-dot traffic-dot--maximize"
            >
              <svg viewBox="0 0 10 10" className="traffic-glyph" aria-hidden="true">
                <path
                  d="M2.6 5.8 V2.6 H5.8 M7.4 4.2 V7.4 H4.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <div
        ref={contentRef}
        className={`app-content-area relative flex-1 ${
          app.fullBleed ? "overflow-hidden p-0" : "overflow-y-auto overflow-x-hidden p-6"
        }`}
      >
        <div
          className="h-full w-full"
          style={appZoom !== 1 ? ({ zoom: appZoom } as React.CSSProperties) : undefined}
        >
          <AppComponent
            appId={app.id}
            appName={app.name}
            theme={theme}
            userProfile={userProfile}
            state={appState}
            setState={onChangeAppState}
            openContextMenu={onOpenContextMenu}
            onlinePeers={onlinePeers}
            onInvitePeerToApp={onInvitePeerToApp}
          />
        </div>

        {/* Cursores em tempo real de quem está no mesmo app (Miro usa o próprio; Meet não exibe) */}
        {app.id !== "app-1" &&
          app.id !== "app-3" &&
          remoteCursors.map((rc) => (
            <div
              key={`app-cursor-${rc.clientId}`}
              aria-hidden="true"
              style={{
                left: `${rc.x * 100}%`,
                top: `${rc.y * 100}%`
              }}
              className="pointer-events-none absolute z-[80] -translate-x-[2px] -translate-y-[2px] transition-[left,top] duration-75 ease-out"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" className="drop-shadow-md">
                <path
                  d="M2.2 2.2 L15.4 7.4 L9.5 9.5 L7.4 15.4 Z"
                  fill={rc.color}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <div
                style={{ backgroundColor: rc.color }}
                className="ml-3 -mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-md"
              >
                {rc.avatarDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={rc.avatarDataUrl}
                    alt=""
                    className="h-3.5 w-3.5 rounded-full object-cover"
                  />
                )}
                <span>{rc.name}</span>
              </div>
            </div>
          ))}

        {(showZoomPill || appZoom !== 1) && (
          <div
            className={`pointer-events-auto absolute bottom-3 right-3 z-40 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums shadow-lg backdrop-blur-md transition-opacity duration-200 ${
              showZoomPill ? "opacity-100" : "opacity-65 hover:opacity-100"
            } ${
              isDark
                ? "border-white/15 bg-[#0b0c0e]/85 text-white"
                : "border-black/10 bg-white/90 text-[#0f1115]"
            }`}
          >
            <span>{Math.round(appZoom * 100)}%</span>
            {appZoom !== 1 && (
              <button
                type="button"
                onClick={() => {
                  setAppZoom(1);
                  setShowZoomPill(false);
                }}
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  isDark ? "bg-white/15 hover:bg-white/25" : "bg-black/10 hover:bg-black/15"
                }`}
              >
                Reset
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
