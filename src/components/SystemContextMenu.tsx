"use client";

import React, { useEffect, useRef } from "react";
import {
  CloudSun,
  Image as ImageIcon,
  LayoutGrid,
  Minimize2,
  Moon,
  RefreshCw,
  StickyNote,
  Sun,
  Users
} from "lucide-react";
import type { AppContextMenuRequest, ThemeMode } from "@/lib/types";

interface SystemContextMenuProps {
  position: { x: number; y: number } | null;
  customMenu?: AppContextMenuRequest | null;
  theme: ThemeMode;
  hasOpenApps: boolean;
  onOpenLauncher: () => void;
  onCreateNote?: () => void;
  onOpenMiro: () => void;
  onOpenTrello: () => void;
  onOpenWallpaperPicker: () => void;
  onToggleTheme: () => void;
  onToggleWeather: () => void;
  onToggleProfile: () => void;
  onMinimizeAll: () => void;
  onRefreshWeather: () => void;
  onClose: () => void;
}

export function SystemContextMenu({
  position,
  customMenu,
  theme,
  hasOpenApps,
  onOpenLauncher,
  onCreateNote,
  onOpenMiro,
  onOpenTrello,
  onOpenWallpaperPicker,
  onToggleTheme,
  onToggleWeather,
  onToggleProfile,
  onMinimizeAll,
  onRefreshWeather,
  onClose
}: SystemContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const activePos = customMenu ? { x: customMenu.x, y: customMenu.y } : position;

  useEffect(() => {
    if (!activePos) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activePos, onClose]);

  if (!activePos) return null;

  const isDark = theme === "dark";
  const menuW = 240;
  const estItems = customMenu ? customMenu.items.length + (customMenu.title ? 1 : 0) : hasOpenApps ? 9 : 8;
  const menuH = Math.min(440, estItems * 36 + 24);
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;

  const left = Math.max(10, Math.min(activePos.x, vw - menuW - 10));
  const top = Math.max(44, Math.min(activePos.y, vh - menuH - 10));

  const itemCls = `flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors disabled:opacity-40 ${
    isDark
      ? "text-white/90 hover:bg-white/[0.1] hover:text-white"
      : "text-[#0f1115] hover:bg-[#f4f4f1]"
  }`;

  const dangerItemCls = `flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors disabled:opacity-40 ${
    isDark
      ? "text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
      : "text-rose-600 hover:bg-rose-50"
  }`;

  const sepCls = `my-1 h-px ${isDark ? "bg-white/[0.08]" : "bg-black/[0.07]"}`;

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={customMenu?.title || "Menu do sistema thistakOS"}
      style={{ left: `${left}px`, top: `${top}px`, width: `${menuW}px` }}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed z-[999] rounded-2xl border p-1.5 shadow-2xl ${
        isDark
          ? "border-white/[0.1] bg-[#0b0c0e] text-white"
          : "border-black/[0.08] bg-white text-[#0f1115]"
      }`}
    >
      {customMenu ? (
        <>
          {customMenu.title && (
            <>
              <div className="flex items-center gap-2 px-2.5 py-1.5">
                {customMenu.icon && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={customMenu.icon}
                    alt=""
                    className="h-3.5 w-3.5 rounded-[4px] object-cover"
                  />
                )}
                <span className="truncate text-[11px] font-semibold opacity-60">
                  {customMenu.title}
                </span>
              </div>
              <div className={sepCls} />
            </>
          )}
          {customMenu.items.map((item) => (
            <React.Fragment key={item.id}>
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={run(item.onClick)}
                className={item.danger ? dangerItemCls : itemCls}
              >
                {item.icon && <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center opacity-80">{item.icon}</span>}
                <span className="flex-1 truncate">{item.label}</span>
                {item.shortcut && (
                  <span className="text-[10px] font-normal opacity-45">{item.shortcut}</span>
                )}
              </button>
              {item.dividerAfter && <div className={sepCls} />}
            </React.Fragment>
          ))}
        </>
      ) : (
        <>
          {onCreateNote && (
            <button type="button" role="menuitem" onClick={run(onCreateNote)} className={itemCls}>
              <StickyNote className="h-3.5 w-3.5 text-amber-400" />
              <span>Nova nota (Post-it)</span>
            </button>
          )}

          <button type="button" role="menuitem" onClick={run(onOpenLauncher)} className={itemCls}>
            <LayoutGrid className="h-3.5 w-3.5 opacity-70" />
            <span>Todos os Apps</span>
          </button>

          <button type="button" role="menuitem" onClick={run(onOpenMiro)} className={itemCls}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/board-app.png" alt="" className="h-3.5 w-3.5 rounded-[3px]" />
            <span>Abrir Miro</span>
          </button>

          <button type="button" role="menuitem" onClick={run(onOpenTrello)} className={itemCls}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/trello-app.png" alt="" className="h-3.5 w-3.5 rounded-[3px]" />
            <span>Abrir Trello</span>
          </button>

          <div className={sepCls} />

          <button type="button" role="menuitem" onClick={run(onOpenWallpaperPicker)} className={itemCls}>
            <ImageIcon className="h-3.5 w-3.5 opacity-70" />
            <span>Alterar Plano de Fundo</span>
          </button>

          <button type="button" role="menuitem" onClick={run(onToggleTheme)} className={itemCls}>
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 opacity-70" />
            )}
            <span>{isDark ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"}</span>
          </button>

          <button type="button" role="menuitem" onClick={run(onToggleWeather)} className={itemCls}>
            <CloudSun className="h-3.5 w-3.5 opacity-70" />
            <span>Clima e Previsão</span>
          </button>

          <button type="button" role="menuitem" onClick={run(onToggleProfile)} className={itemCls}>
            <Users className="h-3.5 w-3.5 opacity-70" />
            <span>Perfil e Online</span>
          </button>

          <div className={sepCls} />

          {hasOpenApps && (
            <button type="button" role="menuitem" onClick={run(onMinimizeAll)} className={itemCls}>
              <Minimize2 className="h-3.5 w-3.5 opacity-70" />
              <span>Mostrar Área de Trabalho</span>
            </button>
          )}

          <button type="button" role="menuitem" onClick={run(onRefreshWeather)} className={itemCls}>
            <RefreshCw className="h-3.5 w-3.5 opacity-70" />
            <span>Atualizar Sistema</span>
          </button>
        </>
      )}
    </div>
  );
}
