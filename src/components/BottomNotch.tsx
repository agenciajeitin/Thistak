"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import type { DockEntry, WorkspaceAppDefinition } from "@/lib/types";

interface BottomNotchProps {
  items: DockEntry[];
  appsById: Map<string, WorkspaceAppDefinition>;
  openAppIds: string[];
  focusedAppId: string | null;
  launcherOpen: boolean;
  onSelectApp: (appId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onToggleLauncher: () => void;
  onReorder: (fromId: string, toId: string) => void;
  onMergeIntoFolder: (draggedAppId: string, targetId: string) => void;
}

const HOLD_TO_FOLDER_MS = 450;

export function BottomNotch({
  items,
  appsById,
  openAppIds,
  focusedAppId,
  launcherOpen,
  onSelectApp,
  onOpenFolder,
  onToggleLauncher,
  onReorder,
  onMergeIntoFolder
}: BottomNotchProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const notchRef = useRef<HTMLElement | null>(null);
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const draggingRef = useRef<string | null>(null);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverTargetId, setHoverTargetId] = useState<string | null>(null);
  const [mergeArmedId, setMergeArmedId] = useState<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const lastReorderAtRef = useRef<number>(0);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    draggingRef.current = draggingId;
  }, [draggingId]);

  useEffect(() => {
    return () => clearHoldTimer();
  }, []);

  // Total de ícones com física de hover: items + 1 botão "Todos os Apps"
  const totalTiles = items.length + 1;

  useEffect(() => {
    const anchor = anchorRef.current;
    const notch = notchRef.current;
    if (!anchor || !notch) return;

    const getBaseSize = () => (window.innerWidth <= 720 ? 21 : 24);
    const MAX_EXTRA = 9;
    const INFLUENCE_RADIUS = 72;
    const SMOOTHING = 0.24;

    let pointerX: number | null = null;
    let isOpen = false;
    let closeTimer: number | null = null;
    let rafId: number | null = null;

    const state = Array.from({ length: totalTiles }, () => ({
      current: getBaseSize(),
      target: getBaseSize()
    }));

    const updateGlow = (clientX: number) => {
      const rect = notch.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      notch.style.setProperty("--glow-x", `${relX.toFixed(1)}px`);
    };

    const updateTargets = () => {
      const base = getBaseSize();
      if (!isOpen || pointerX === null || draggingRef.current) {
        for (let i = 0; i < state.length; i++) state[i].target = base;
        return;
      }

      for (let i = 0; i < totalTiles; i++) {
        const el = tileRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const distance = Math.abs(pointerX - centerX);

        if (distance < INFLUENCE_RADIUS) {
          const ratio = Math.cos((distance / INFLUENCE_RADIUS) * (Math.PI / 2));
          state[i].target = base + MAX_EXTRA * (ratio * ratio);
        } else {
          state[i].target = base;
        }
      }
    };

    const tick = () => {
      updateTargets();
      let needsNext = isOpen && pointerX !== null && !draggingRef.current;

      for (let i = 0; i < totalTiles; i++) {
        const el = tileRefs.current[i];
        const item = state[i];
        if (!el || !item) continue;

        const diff = item.target - item.current;
        if (Math.abs(diff) > 0.1) {
          item.current += diff * SMOOTHING;
          needsNext = true;
        } else {
          item.current = item.target;
        }

        const size = item.current;
        const radius = Math.round(size * 0.27 * 10) / 10;
        el.style.width = `${size.toFixed(2)}px`;
        el.style.height = `${size.toFixed(2)}px`;
        el.style.borderRadius = `${radius}px`;
      }

      rafId = needsNext ? requestAnimationFrame(tick) : null;
    };

    const ensureLoop = () => {
      if (rafId === null) rafId = requestAnimationFrame(tick);
    };

    const openNotch = (clientX: number) => {
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      isOpen = true;
      pointerX = clientX;
      notch.classList.add("is-open");
      updateGlow(clientX);
      ensureLoop();
    };

    const scheduleClose = () => {
      if (draggingRef.current) return;
      pointerX = null;
      ensureLoop();
      if (closeTimer) window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(() => {
        if (draggingRef.current) return;
        isOpen = false;
        notch.classList.remove("is-open");
        ensureLoop();
      }, 180);
    };

    const onEnter = (e: PointerEvent) => openNotch(e.clientX);
    const onMove = (e: PointerEvent) => {
      if (!isOpen) openNotch(e.clientX);
      else {
        pointerX = e.clientX;
        updateGlow(e.clientX);
        ensureLoop();
      }
    };
    const onLeave = () => scheduleClose();
    const onResize = () => ensureLoop();

    anchor.addEventListener("pointerenter", onEnter);
    anchor.addEventListener("pointermove", onMove);
    anchor.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);

    return () => {
      anchor.removeEventListener("pointerenter", onEnter);
      anchor.removeEventListener("pointermove", onMove);
      anchor.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      if (closeTimer) window.clearTimeout(closeTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [totalTiles]);

  const draggingEntry = draggingId ? items.find((i) => i.id === draggingId) : null;

  const handleDragStart = (entry: DockEntry) => (e: React.DragEvent) => {
    setDraggingId(entry.id);
    setHoverTargetId(null);
    setMergeArmedId(null);
    clearHoldTimer();
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", entry.id);
  };

  const handleDragOver = (target: DockEntry) => (e: React.DragEvent) => {
    e.preventDefault();
    if (!draggingId || draggingId === target.id) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const inCenterZone = draggingEntry?.type === "app" && relX >= 0.28 && relX <= 0.72;

    if (inCenterZone) {
      // Zona central: segura 450ms para criar/entrar em pasta sem empurrar o alvo
      if (hoverTargetId !== target.id) {
        setHoverTargetId(target.id);
        setMergeArmedId(null);
        clearHoldTimer();
        holdTimerRef.current = window.setTimeout(() => {
          setMergeArmedId(target.id);
        }, HOLD_TO_FOLDER_MS);
      }
      return;
    }

    // Fora do centro (bordas laterais ou arrastando pasta): auto-ajusta a posição em tempo real!
    clearHoldTimer();
    if (mergeArmedId) setMergeArmedId(null);
    if (hoverTargetId !== target.id) setHoverTargetId(target.id);

    const now = performance.now();
    if (now - lastReorderAtRef.current < 130) return;

    const fromIdx = items.findIndex((i) => i.id === draggingId);
    const toIdx = items.findIndex((i) => i.id === target.id);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    // Só troca na direção natural do arrasto para evitar vai-e-vem
    if ((fromIdx < toIdx && relX > 0.72) || (fromIdx > toIdx && relX < 0.28) || draggingEntry?.type === "folder") {
      lastReorderAtRef.current = now;
      onReorder(draggingId, target.id);
    }
  };

  const handleDrop = (target: DockEntry) => (e: React.DragEvent) => {
    e.preventDefault();
    clearHoldTimer();
    if (!draggingId || draggingId === target.id) {
      setDraggingId(null);
      setHoverTargetId(null);
      setMergeArmedId(null);
      return;
    }

    if (mergeArmedId === target.id && draggingEntry?.type === "app") {
      onMergeIntoFolder(draggingId, target.id);
    } else {
      onReorder(draggingId, target.id);
    }

    setDraggingId(null);
    setHoverTargetId(null);
    setMergeArmedId(null);
  };

  const handleDragEnd = () => {
    clearHoldTimer();
    setDraggingId(null);
    setHoverTargetId(null);
    setMergeArmedId(null);
  };

  return (
    <div className="notch-anchor" ref={anchorRef}>
      <nav
        className={`bottom-notch ${draggingId ? "is-open" : ""}`}
        ref={notchRef}
        aria-label="Apps"
      >
        {/* Cantos côncavos que fundem o notch aberto diretamente à borda inferior (uma peça só) */}
        <svg
          className="notch-fillet notch-fillet--left"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="M16 0 V16 H0 A16 16 0 0 0 16 0 Z" fill="var(--bezel-bg)" />
        </svg>
        <svg
          className="notch-fillet notch-fillet--right"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="M0 0 V16 H16 A16 16 0 0 1 0 0 Z" fill="var(--bezel-bg)" />
        </svg>

        {/* Notch recolhido: menor, mais arredondado e fundido sem quebra na borda inferior */}
        <span className="notch-chevron" aria-hidden="true">
          <svg
            className="notch-wave-bg"
            width="66"
            height="15"
            viewBox="0 0 66 15"
            fill="none"
          >
            <path
              d="M 0 15 L 0 13 C 11 13, 15 1.5, 27 1.5 L 39 1.5 C 51 1.5, 55 13, 66 13 L 66 15 Z"
              fill="var(--bezel-bg)"
            />
          </svg>
          <ChevronUp className="relative z-10 mt-[1px] h-[10px] w-[10px]" strokeWidth={2.5} />
        </span>

        {/* Apps, pastas e botão Todos os Apps */}
        <div className="dock-shell">
          <ul className="dock-list">
            {items.map((entry, idx) => {
              const isMergeArmed = mergeArmedId === entry.id;
              const isDragging = draggingId === entry.id;

              if (entry.type === "folder") {
                const anyOpen = entry.appIds.some((id) => openAppIds.includes(id));
                const anyFocused = entry.appIds.some((id) => focusedAppId === id);
                const miniApps = entry.appIds.slice(0, 4);

                return (
                  <li
                    key={entry.id}
                    draggable
                    onDragStart={handleDragStart(entry)}
                    onDragOver={handleDragOver(entry)}
                    onDrop={handleDrop(entry)}
                    onDragEnd={handleDragEnd}
                    className={`dock-item ${anyOpen ? "is-active" : ""} ${
                      anyFocused ? "is-focused" : ""
                    } ${isDragging ? "opacity-40" : ""}`}
                  >
                    <span className="dock-tooltip">
                      {isMergeArmed ? "Adicionar à pasta" : entry.name}
                    </span>
                    <button
                      ref={(el) => {
                        tileRefs.current[idx] = el;
                      }}
                      type="button"
                      className={`app-tile app-tile--folder ${
                        isMergeArmed ? "is-merge-armed" : ""
                      }`}
                      aria-label={`Pasta ${entry.name}`}
                      onClick={() => onOpenFolder(entry.id)}
                    >
                      <span className="folder-mini-grid" aria-hidden="true">
                        {miniApps.map((subId) => {
                          const subApp = appsById.get(subId);
                          return subApp?.icon ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={subId}
                              src={subApp.icon}
                              alt=""
                              draggable={false}
                              className="h-full w-full rounded-[2px] object-cover"
                            />
                          ) : (
                            <span key={subId} className="folder-mini-dot" />
                          );
                        })}
                      </span>
                    </button>
                  </li>
                );
              }

              const app = appsById.get(entry.id);
              if (!app) return null;
              const isOpen = openAppIds.includes(app.id);
              const isFocused = focusedAppId === app.id;

              return (
                <li
                  key={app.id}
                  data-dock-app-id={app.id}
                  draggable
                  onDragStart={handleDragStart(entry)}
                  onDragOver={handleDragOver(entry)}
                  onDrop={handleDrop(entry)}
                  onDragEnd={handleDragEnd}
                  className={`dock-item ${isOpen ? "is-active" : ""} ${
                    isFocused ? "is-focused" : ""
                  } ${isDragging ? "opacity-40" : ""}`}
                >
                  <span className="dock-tooltip">
                    {isMergeArmed ? "Criar pasta" : app.name}
                  </span>
                  <button
                    ref={(el) => {
                      tileRefs.current[idx] = el;
                    }}
                    type="button"
                    className={`app-tile ${app.icon ? "app-tile--icon" : ""} ${
                      isMergeArmed ? "is-merge-armed" : ""
                    }`}
                    aria-label={app.name}
                    onClick={() => onSelectApp(app.id)}
                  >
                    {app.icon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={app.icon}
                        alt=""
                        draggable={false}
                        className="pointer-events-none h-full w-full object-cover"
                      />
                    )}
                  </button>
                </li>
              );
            })}

            {/* Separador sutil (apenas quando houver apps) + Botão "Todos os Apps" */}
            {items.length > 0 && <li className="dock-separator" aria-hidden="true" />}
            <li className={`dock-item ${launcherOpen ? "is-active" : ""}`}>
              <span className="dock-tooltip">Todos os Apps</span>
              <button
                ref={(el) => {
                  tileRefs.current[items.length] = el;
                }}
                type="button"
                className="app-tile app-tile--launcher"
                aria-label="Todos os Apps"
                onClick={onToggleLauncher}
              >
                <ChevronUp
                  className="h-[58%] w-[58%] text-white/85"
                  strokeWidth={3.1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </button>
            </li>
          </ul>
        </div>
      </nav>
    </div>
  );
}
