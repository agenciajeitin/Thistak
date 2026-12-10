"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { APPS_REGISTRY } from "@/apps/registry";
import { useWorkspaceStore } from "@/lib/workspace-store";
import {
  mergeAppIntoTarget,
  reconcileDockItems,
  removeAppFromFolderEntry,
  renameFolderEntry,
  reorderDockItems
} from "@/lib/dock-helpers";
import { DEFAULT_USER_PROFILE } from "@/lib/types";
import { usePageActive } from "@/lib/use-page-active";
import { TopBar } from "./TopBar";
import { DesktopClock } from "./DesktopClock";
import { BottomNotch } from "./BottomNotch";
import { FloatingAppWindow } from "./FloatingAppWindow";
import { AppLauncherOverlay } from "./AppLauncherOverlay";
import { FolderModal } from "./FolderModal";

interface WorkspaceShellProps {
  initialRouteAppId?: string | null;
}

const VALID_IDS = new Set(APPS_REGISTRY.map((a) => a.id));

function parseAppIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/app\/([^/]+)\/?$/);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  return VALID_IDS.has(id) ? id : null;
}

function syncUrl(focusedId: string | null, replace = false) {
  if (typeof window === "undefined") return;
  const nextPath =
    focusedId && VALID_IDS.has(focusedId) ? `/app/${encodeURIComponent(focusedId)}` : "/";
  if (window.location.pathname !== nextPath) {
    if (replace) {
      window.history.replaceState({ appId: focusedId }, "", nextPath);
    } else {
      window.history.pushState({ appId: focusedId }, "", nextPath);
    }
  }
}

export function WorkspaceShell({ initialRouteAppId = null }: WorkspaceShellProps) {
  const {
    state,
    hydrated,
    setOpenAndFocused,
    setDockItems,
    setTheme,
    setWindowBounds,
    toggleWindowMaximized,
    setAppState
  } = useWorkspaceStore();

  const appsById = useMemo(
    () => new Map(APPS_REGISTRY.map((app) => [app.id, app])),
    []
  );

  const dockItems = useMemo(
    () => reconcileDockItems(state.dockItems, APPS_REGISTRY),
    [state.dockItems]
  );

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [autoFocusFolderRename, setAutoFocusFolderRename] = useState(false);
  const [pinnedDockIds, setPinnedDockIds] = useState<string[]>([]);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const pageActive = usePageActive();

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
    };
  }, [contextMenu]);

  const handleContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
    const menuWidth = 200;
    const menuHeight = 140;
    const pad = 12;
    const maxX = Math.max(pad, window.innerWidth - menuWidth - pad);
    const maxY = Math.max(pad, window.innerHeight - menuHeight - pad);
    setContextMenu({
      x: Math.min(Math.max(pad, e.clientX), maxX),
      y: Math.min(Math.max(pad, e.clientY), maxY)
    });
  }, []);

  const userProfile = state.profile || DEFAULT_USER_PROFILE;

  const visibleDockItems = useMemo(() => {
    if (pinnedDockIds.length === 0) return dockItems;
    const pinnedSet = new Set(pinnedDockIds);
    const openSet = new Set(state.openAppIds);
    return dockItems.filter((entry) => {
      if (entry.type === "folder") return true;
      return pinnedSet.has(entry.id) || openSet.has(entry.id);
    });
  }, [dockItems, pinnedDockIds, state.openAppIds]);

  const activeFolder = useMemo(() => {
    if (!openFolderId) return null;
    const found = dockItems.find(
      (entry) => entry.type === "folder" && entry.id === openFolderId
    );
    return found && found.type === "folder" ? found : null;
  }, [dockItems, openFolderId]);

  useEffect(() => {
    if (!hydrated) return;
    const fromUrl = parseAppIdFromPath(window.location.pathname) || initialRouteAppId;

    if (fromUrl && VALID_IDS.has(fromUrl)) {
      setOpenAndFocused((prev) => {
        const filtered = prev.openAppIds.filter((id) => VALID_IDS.has(id) && id !== fromUrl);
        return {
          openAppIds: [...filtered, fromUrl],
          focusedAppId: fromUrl
        };
      });
      syncUrl(fromUrl, true);
    } else {
      setOpenAndFocused((prev) => {
        const cleaned = prev.openAppIds.filter((id) => VALID_IDS.has(id));
        const nextFocused =
          prev.focusedAppId && cleaned.includes(prev.focusedAppId)
            ? prev.focusedAppId
            : cleaned[cleaned.length - 1] || null;
        return { openAppIds: cleaned, focusedAppId: nextFocused };
      });
      syncUrl(null, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const focusApp = useCallback(
    (appId: string) => {
      if (!VALID_IDS.has(appId)) return;
      setOpenAndFocused((prev) => {
        const others = prev.openAppIds.filter((id) => id !== appId);
        return {
          openAppIds: [...others, appId],
          focusedAppId: appId
        };
      });
      syncUrl(appId);
    },
    [setOpenAndFocused]
  );

  const minimizeApp = useCallback(
    (appId: string) => {
      let nextFocused: string | null = null;
      setOpenAndFocused((prev) => {
        const remaining = prev.openAppIds.filter((id) => id !== appId);
        nextFocused =
          prev.focusedAppId === appId
            ? remaining[remaining.length - 1] || null
            : prev.focusedAppId;
        return {
          openAppIds: remaining,
          focusedAppId: nextFocused
        };
      });
      syncUrl(nextFocused);
    },
    [setOpenAndFocused]
  );

  const handleSelectAppFromDock = useCallback(
    (appId: string) => {
      if (!VALID_IDS.has(appId)) return;
      setLauncherOpen(false);
      setOpenFolderId(null);

      const isOpen = state.openAppIds.includes(appId);
      const isFocused = state.focusedAppId === appId;

      if (isOpen && isFocused) {
        minimizeApp(appId);
      } else {
        focusApp(appId);
      }
    },
    [state.openAppIds, state.focusedAppId, focusApp, minimizeApp]
  );

  const handleTogglePinApp = useCallback((appId: string) => {
    setPinnedDockIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  }, []);

  const handleReorderDock = useCallback(
    (fromId: string, toId: string) => {
      setDockItems((prev) => {
        const current = reconcileDockItems(prev, APPS_REGISTRY);
        return reorderDockItems(current, fromId, toId);
      });
    },
    [setDockItems]
  );

  const handleMergeIntoFolder = useCallback(
    (draggedAppId: string, targetId: string) => {
      const { nextItems, folderId, createdNew } = mergeAppIntoTarget(
        dockItems,
        draggedAppId,
        targetId
      );
      setDockItems(nextItems);
      if (folderId) {
        setOpenFolderId(folderId);
        setAutoFocusFolderRename(createdNew);
      }
    },
    [dockItems, setDockItems]
  );

  const handleRenameFolder = useCallback(
    (folderId: string, nextName: string) => {
      setDockItems((prev) => {
        const current = reconcileDockItems(prev, APPS_REGISTRY);
        return renameFolderEntry(current, folderId, nextName);
      });
    },
    [setDockItems]
  );

  const handleRemoveAppFromFolder = useCallback(
    (folderId: string, appId: string) => {
      setDockItems((prev) => {
        const current = reconcileDockItems(prev, APPS_REGISTRY);
        return removeAppFromFolderEntry(current, folderId, appId);
      });
    },
    [setDockItems]
  );

  useEffect(() => {
    const onPopState = () => {
      const fromUrl = parseAppIdFromPath(window.location.pathname);
      if (fromUrl) {
        focusApp(fromUrl);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [focusApp]);

  const handleToggleTheme = useCallback(() => {
    setTheme(state.theme === "dark" ? "light" : "dark");
  }, [state.theme, setTheme]);

  const handleDesktopPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      if (state.focusedAppId) {
        minimizeApp(state.focusedAppId);
      }
    },
    [state.focusedAppId, minimizeApp]
  );

  const isBgBlurred =
    state.openAppIds.length > 0 || launcherOpen || Boolean(activeFolder);

  return (
    <div
      onContextMenu={handleContextMenu}
      className={`viewport-frame ${state.theme === "dark" ? "theme-dark" : ""}`}
    >
      <TopBar
        theme={state.theme}
        pageActive={pageActive}
        onToggleTheme={handleToggleTheme}
        onShowDesktop={() => {
          setLauncherOpen(false);
          setOpenFolderId(null);
          setContextMenu(null);
          setOpenAndFocused(() => ({ openAppIds: [], focusedAppId: null }));
          syncUrl(null);
        }}
      />

      <main
        className="stage-screen"
        aria-label="Área principal"
        onPointerDown={handleDesktopPointerDown}
      >
        {/* Relógio e data limpos na tela principal */}
        <DesktopClock theme={state.theme} blurred={isBgBlurred} pageActive={pageActive} />

        {/* Janelas dos apps que forem criados passo a passo */}
        {state.openAppIds.map((appId, stackIndex) => {
          const app = appsById.get(appId);
          if (!app) return null;
          const isFocused = state.focusedAppId === app.id;
          const layout = state.windows[app.id] || { bounds: null, isMaximized: false };

          return (
            <FloatingAppWindow
              key={app.id}
              app={app}
              isOpen={true}
              isFocused={isFocused}
              isMaximized={layout.isMaximized}
              zIndex={10 + stackIndex}
              cascadeIndex={stackIndex}
              windowBounds={layout.bounds}
              theme={state.theme}
              userProfile={userProfile}
              appState={state.apps[app.id] || {}}
              onChangeAppState={(partial) => setAppState(app.id, partial)}
              onChangeWindowBounds={(bounds, forceUnmaximize) =>
                setWindowBounds(app.id, bounds, forceUnmaximize)
              }
              onFocus={() => focusApp(app.id)}
              onToggleMaximize={() => toggleWindowMaximized(app.id)}
              onMinimize={() => minimizeApp(app.id)}
            />
          );
        })}

        {/* Tela de Apps (vazia por enquanto, pronta para receber os novos apps) */}
        <AppLauncherOverlay
          open={launcherOpen}
          items={dockItems}
          appsById={appsById}
          openAppIds={state.openAppIds}
          pinnedDockIds={pinnedDockIds}
          desktopShortcutIds={[]}
          theme={state.theme}
          onSelectApp={handleSelectAppFromDock}
          onTogglePinApp={handleTogglePinApp}
          onToggleDesktopShortcut={() => {}}
          onOpenFolder={(folderId) => {
            setAutoFocusFolderRename(false);
            setOpenFolderId(folderId);
          }}
          onReorder={handleReorderDock}
          onMergeIntoFolder={handleMergeIntoFolder}
          onClose={() => setLauncherOpen(false)}
        />

        {/* Modal de pastas (pronto para quando houver apps) */}
        <FolderModal
          folder={activeFolder}
          autoFocusRename={autoFocusFolderRename}
          appsById={appsById}
          openAppIds={state.openAppIds}
          theme={state.theme}
          onRename={handleRenameFolder}
          onSelectApp={(appId) => {
            setLauncherOpen(false);
            focusApp(appId);
          }}
          onRemoveApp={handleRemoveAppFromFolder}
          onClose={() => {
            setOpenFolderId(null);
            setAutoFocusFolderRename(false);
          }}
        />

        {/* Parte de apps (Notch inferior + barra de tarefas flutuante) */}
        <BottomNotch
          items={visibleDockItems}
          appsById={appsById}
          openAppIds={state.openAppIds}
          focusedAppId={state.focusedAppId}
          launcherOpen={launcherOpen}
          onSelectApp={handleSelectAppFromDock}
          onOpenFolder={(folderId) => {
            setAutoFocusFolderRename(false);
            setOpenFolderId(folderId);
          }}
          onToggleLauncher={() => setLauncherOpen((v) => !v)}
          onReorder={handleReorderDock}
          onMergeIntoFolder={handleMergeIntoFolder}
        />
      </main>

      {/* Menu de botão direito do sistema (box limpo na cor do sistema, vazio por enquanto) */}
      {contextMenu && (
        <div
          role="menu"
          aria-label="Menu do sistema"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className={`fixed z-[150] min-h-[120px] w-[200px] rounded-2xl border p-2 shadow-2xl transition-colors ${
            state.theme === "dark"
              ? "border-white/12 bg-[#12141a] text-white"
              : "border-black/10 bg-[#f4f4f1] text-[#111318]"
          }`}
        />
      )}
    </div>
  );
}
