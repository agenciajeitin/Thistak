"use client";

import React, { useEffect, useRef, useState } from "react";
import { Monitor, Pin, PinOff } from "lucide-react";
import type { DockEntry, ThemeMode, WorkspaceAppDefinition } from "@/lib/types";

interface AppLauncherOverlayProps {
  open: boolean;
  items: DockEntry[];
  appsById: Map<string, WorkspaceAppDefinition>;
  openAppIds: string[];
  pinnedDockIds: string[];
  desktopShortcutIds: string[];
  theme: ThemeMode;
  onSelectApp: (appId: string) => void;
  onTogglePinApp: (appId: string) => void;
  onToggleDesktopShortcut: (appId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onReorder: (fromId: string, toId: string) => void;
  onMergeIntoFolder: (draggedAppId: string, targetId: string) => void;
  onClose: () => void;
}

const HOLD_TO_FOLDER_MS = 450;

export function AppLauncherOverlay({
  open,
  items,
  appsById,
  openAppIds,
  pinnedDockIds,
  desktopShortcutIds,
  theme,
  onSelectApp,
  onTogglePinApp,
  onToggleDesktopShortcut,
  onOpenFolder,
  onReorder,
  onMergeIntoFolder,
  onClose
}: AppLauncherOverlayProps) {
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
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => clearHoldTimer();
  }, []);

  if (!open) return null;

  const isDark = theme === "dark";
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
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
    const inCenterZone =
      draggingEntry?.type === "app" &&
      relX >= 0.25 &&
      relX <= 0.75 &&
      relY >= 0.2 &&
      relY <= 0.8;

    if (inCenterZone) {
      // Zona central: segura 450ms para criar/entrar em pasta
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

    // Fora do centro: auto-ajusta os apps na grade em tempo real mostrando como vai ficar!
    clearHoldTimer();
    if (mergeArmedId) setMergeArmedId(null);
    if (hoverTargetId !== target.id) setHoverTargetId(target.id);

    const now = performance.now();
    if (now - lastReorderAtRef.current < 130) return;

    const fromIdx = items.findIndex((i) => i.id === draggingId);
    const toIdx = items.findIndex((i) => i.id === target.id);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    lastReorderAtRef.current = now;
    onReorder(draggingId, target.id);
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
    <div
      className="app-content-area absolute inset-0 z-[65] flex items-center justify-center p-4 sm:p-6"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex h-[calc(100%-36px)] w-[calc(100%-24px)] max-w-[1160px] flex-col rounded-3xl border p-6 shadow-2xl sm:p-8 ${
          isDark
            ? "border-white/12 bg-[#12141a] text-white"
            : "border-black/10 bg-white text-neutral-950"
        }`}
      >
        {/* Grade limpa com respiro superior (ou estado vazio quando ainda não há apps) */}
        {items.length === 0 ? (
          <div
            className="flex flex-1 flex-col items-center justify-center gap-2 text-center select-none"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <div
              className={`text-sm font-semibold tracking-tight ${
                isDark ? "text-white/80" : "text-neutral-800"
              }`}
            >
              Nenhum app instalado ainda
            </div>
            <div
              className={`text-xs ${
                isDark ? "text-white/45" : "text-neutral-500"
              }`}
            >
              Seus apps aparecerão aqui conforme forem criados
            </div>
          </div>
        ) : (
        <div
          className="grid flex-1 content-start grid-cols-3 gap-6 overflow-y-auto px-3 pt-4 pb-6 sm:grid-cols-4 md:grid-cols-6"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {items.map((entry) => {
            const isDragging = draggingId === entry.id;
            const isMergeArmed = mergeArmedId === entry.id;
            const isHoverReorder = hoverTargetId === entry.id && !isMergeArmed;

            if (entry.type === "folder") {
              const previewApps = entry.appIds.slice(0, 4);
              const anyOpen = entry.appIds.some((id) => openAppIds.includes(id));

              return (
                <div
                  key={entry.id}
                  draggable
                  onDragStart={handleDragStart(entry)}
                  onDragOver={handleDragOver(entry)}
                  onDrop={handleDrop(entry)}
                  onDragEnd={handleDragEnd}
                  className={`flex flex-col items-center gap-2 transition-all duration-150 ${
                    isDragging ? "scale-90 opacity-40" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenFolder(entry.id)}
                    className={`relative grid h-16 w-16 grid-cols-2 grid-rows-2 gap-1.5 rounded-2xl border p-2 transition-all duration-200 hover:scale-105 ${
                      isMergeArmed
                        ? "scale-115 border-sky-400 bg-sky-500/25 ring-4 ring-sky-400/35"
                        : isHoverReorder
                          ? "border-white/40 bg-white/15"
                          : isDark
                            ? "border-white/15 bg-white/[0.08]"
                            : "border-black/10 bg-black/[0.06]"
                    }`}
                  >
                    {previewApps.map((subId) => {
                      const subApp = appsById.get(subId);
                      return (
                        <span
                          key={subId}
                          className="flex items-center justify-center overflow-hidden rounded-[5px] border border-white/15 bg-gradient-to-b from-[#2b303d] to-[#171920]"
                        >
                          {subApp?.icon ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={subApp.icon}
                              alt=""
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-[2px] bg-white/25" />
                          )}
                        </span>
                      );
                    })}
                    {anyOpen && (
                      <span className="absolute -bottom-2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white shadow" />
                    )}
                  </button>

                  <span
                    className={`max-w-[92px] truncate text-xs font-medium ${
                      isMergeArmed
                        ? "text-sky-400"
                        : isDark
                          ? "text-white/85"
                          : "text-neutral-800"
                    }`}
                  >
                    {isMergeArmed ? "Adicionar à pasta" : entry.name}
                  </span>
                </div>
              );
            }

            const app = appsById.get(entry.id);
            if (!app) return null;
            const isOpen = openAppIds.includes(app.id);
            const isPinned = pinnedDockIds.includes(app.id);
            const isOnDesktop = desktopShortcutIds.includes(app.id);

            return (
              <div
                key={entry.id}
                draggable
                onDragStart={handleDragStart(entry)}
                onDragOver={handleDragOver(entry)}
                onDrop={handleDrop(entry)}
                onDragEnd={handleDragEnd}
                className={`group relative flex flex-col items-center gap-2 transition-all duration-150 ${
                  isDragging ? "scale-90 opacity-40" : ""
                }`}
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectApp(app.id);
                      onClose();
                    }}
                    className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl transition-all duration-200 hover:scale-105 ${
                      isMergeArmed
                        ? "scale-115 border border-sky-400 bg-sky-500/20 ring-4 ring-sky-400/35"
                        : app.icon
                          ? "border-0 bg-transparent shadow-lg"
                          : isHoverReorder
                            ? "border border-white/45 bg-[#2e3442]"
                            : "border border-white/15 bg-gradient-to-b from-[#292e3a] to-[#16181f] shadow-lg"
                    }`}
                  >
                    {app.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={app.icon}
                        alt={app.name}
                        draggable={false}
                        className="block h-full w-full scale-[1.03] object-cover"
                      />
                    ) : (
                      <span className="h-5 w-5 rounded-[6px] bg-gradient-to-b from-white/25 to-white/10" />
                    )}
                    {isOpen && (
                      <span className="absolute -bottom-2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white shadow" />
                    )}
                  </button>

                  {/* Botão Colocar / Remover da Área de Trabalho */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleDesktopShortcut(app.id);
                    }}
                    title={isOnDesktop ? "Remover da área de trabalho" : "Colocar na área de trabalho"}
                    className={`absolute -left-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border shadow-md transition-all ${
                      isOnDesktop
                        ? "border-white/30 bg-emerald-500 text-white opacity-100"
                        : isDark
                          ? "border-white/20 bg-[#161922] text-white/75 opacity-0 group-hover:opacity-100 hover:bg-white/20 hover:text-white"
                          : "border-black/15 bg-white text-neutral-700 opacity-0 group-hover:opacity-100 hover:bg-neutral-100"
                    }`}
                  >
                    <Monitor className="h-3 w-3" />
                  </button>

                  {/* Botão Fixar / Remover da barra de tarefas */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePinApp(app.id);
                    }}
                    title={isPinned ? "Remover da barra de tarefas" : "Fixar na barra de tarefas"}
                    className={`absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border shadow-md transition-all ${
                      isPinned
                        ? "border-white/30 bg-[var(--user-accent,#0a84ff)] text-white opacity-100"
                        : isDark
                          ? "border-white/20 bg-[#161922] text-white/75 opacity-0 group-hover:opacity-100 hover:bg-white/20 hover:text-white"
                          : "border-black/15 bg-white text-neutral-700 opacity-0 group-hover:opacity-100 hover:bg-neutral-100"
                    }`}
                  >
                    {isPinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                  </button>
                </div>

                <span
                  className={`max-w-[92px] truncate text-xs font-medium ${
                    isMergeArmed
                      ? "text-sky-400"
                      : isDark
                        ? "text-white/85"
                        : "text-neutral-800"
                  }`}
                >
                  {isMergeArmed ? "Criar pasta" : app.name}
                </span>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </div>
  );
}
