"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
  Home,
  Maximize2,
  Minimize2,
  Monitor,
  PanelLeft,
  Pin,
  PinOff,
  RotateCcw,
  Tag
} from "lucide-react";
import { APPS_REGISTRY } from "@/apps/registry";
import { useWorkspaceStore } from "@/lib/workspace-store";
import {
  mergeAppIntoTarget,
  reconcileDockItems,
  removeAppFromFolderEntry,
  renameFolderEntry,
  reorderDockItems
} from "@/lib/dock-helpers";
import {
  DEFAULT_USER_PROFILE,
  type AppContextMenuItem,
  type AppContextMenuRequest,
  type DirectMessage
} from "@/lib/types";
import {
  DEFAULT_WALLPAPER_PREFS,
  loadWallpaperPrefs,
  saveWallpaperPrefs,
  type WallpaperPrefs
} from "@/lib/wallpapers";
import {
  loadCustomWallpaperFromDb,
  type StoredCustomWallpaper
} from "@/lib/wallpaper-db";
import { usePageActive } from "@/lib/use-page-active";
import { applySystemFont, loadSavedSystemFont } from "@/lib/google-fonts";
import { TopBar } from "./TopBar";
import { WeatherNotch, type SavedWeatherLocation, type WeatherData } from "./WeatherNotch";
import { BottomNotch } from "./BottomNotch";
import { FloatingAppWindow } from "./FloatingAppWindow";
import { AppLauncherOverlay } from "./AppLauncherOverlay";
import { FolderModal } from "./FolderModal";
import { SystemPreloader } from "./SystemPreloader";
import { ProfilePresenceModal, type GlobalOnlinePeer } from "./ProfilePresenceModal";
import { SystemContextMenu } from "./SystemContextMenu";
import { WallpaperBackground } from "./WallpaperBackground";
import { WallpaperPickerModal } from "./WallpaperPickerModal";
import {
  DesktopCanvasLayer,
  type DesktopShortcutItem,
  type DesktopStickyNote
} from "./DesktopCanvasLayer";

interface WorkspaceShellProps {
  initialRouteAppId?: string | null;
}

const VALID_IDS = new Set(APPS_REGISTRY.map((a) => a.id));

const INITIAL_WEATHER: WeatherData = {
  temperature: null,
  feelsLike: null,
  humidity: null,
  windSpeed: null,
  tempMax: null,
  tempMin: null,
  rainChance: null,
  icon: "partly-cloudy",
  label: "Carregando clima...",
  isDay: true,
  city: "",
  timezone: null
};

function parseAppIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/app\/([^/]+)\/?$/);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  return VALID_IDS.has(id) ? id : null;
}

function syncUrl(focusedId: string | null, replace = false) {
  if (typeof window === "undefined") return;
  const nextPath = focusedId && VALID_IDS.has(focusedId) ? `/app/${encodeURIComponent(focusedId)}` : "/";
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
    setProfile,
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

  const [weather, setWeather] = useState<WeatherData>(INITIAL_WEATHER);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [savedWeatherLoc, setSavedWeatherLoc] = useState<SavedWeatherLocation | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pinnedDockIds, setPinnedDockIds] = useState<string[]>([
    "app-1",
    "app-2",
    "app-3"
  ]);
  const [desktopShortcuts, setDesktopShortcuts] = useState<DesktopShortcutItem[]>([]);
  const [desktopNotes, setDesktopNotes] = useState<DesktopStickyNote[]>([]);
  const [activeBoardByApp, setActiveBoardByApp] = useState<Record<string, string | null>>({});
  const [meetCallState, setMeetCallState] = useState<{
    inCall: boolean;
    roomId: string;
    peerCount: number;
  }>({ inCall: false, roomId: "", peerCount: 0 });

  useEffect(() => {
    const onActiveBoard = (e: Event) => {
      const detail = (e as CustomEvent<{ appId?: string; boardId?: string | null }>).detail;
      if (!detail?.appId) return;
      setActiveBoardByApp((prev) => ({ ...prev, [detail.appId!]: detail.boardId ?? null }));
    };
    const onMeetCall = (e: Event) => {
      const detail = (
        e as CustomEvent<{ inCall?: boolean; roomId?: string; peerCount?: number }>
      ).detail;
      if (!detail) return;
      setMeetCallState({
        inCall: Boolean(detail.inCall),
        roomId: detail.roomId || "",
        peerCount: detail.peerCount || 0
      });
    };
    window.addEventListener("thistak:active-board", onActiveBoard);
    window.addEventListener("thistak:meet-call-state", onMeetCall);
    return () => {
      window.removeEventListener("thistak:active-board", onActiveBoard);
      window.removeEventListener("thistak:meet-call-state", onMeetCall);
    };
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
  const [onlinePeers, setOnlinePeers] = useState<GlobalOnlinePeer[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<{
    fromName: string;
    fromColor: string;
    appId: string;
    boardId: string | null;
    boardName: string;
  } | null>(null);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [autoFocusFolderRename, setAutoFocusFolderRename] = useState(false);
  const [backgroundReady, setBackgroundReady] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [customContextMenu, setCustomContextMenu] = useState<AppContextMenuRequest | null>(null);
  const [wallpaperPickerOpen, setWallpaperPickerOpen] = useState(false);
  const [wallpaperPrefs, setWallpaperPrefs] = useState<WallpaperPrefs>(DEFAULT_WALLPAPER_PREFS);
  const [customWallpaper, setCustomWallpaper] = useState<StoredCustomWallpaper | null>(null);
  const [stageZoom, setStageZoom] = useState<number>(1);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [unreadDmCount, setUnreadDmCount] = useState<number>(0);
  const [myClientId, setMyClientId] = useState<string>("os-host");
  const [lastKnownCompanion, setLastKnownCompanion] = useState<{
    userId?: string;
    name: string;
    color: string;
    avatarDataUrl?: string;
    lastSeenAt?: number;
  } | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const lastCursorSentRef = useRef<number>(0);
  const pageActive = usePageActive();

  // Impede zoom quebrado do navegador em pinça no touchpad na área de trabalho e aplica zoom suave na tela
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const target = e.target as HTMLElement | null;
      // Janelas de apps e canvas do Miro tratam o próprio zoom
      if (target?.closest(".app-content-area") || target?.closest("[data-board-canvas='true']")) {
        return;
      }
      e.preventDefault();
      setStageZoom((prev) => {
        const next = Math.max(0.85, Math.min(1.35, Number((prev * Math.exp(-e.deltaY * 0.004)).toFixed(3))));
        return Math.abs(next - 1) < 0.025 ? 1 : next;
      });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "0") {
        setStageZoom(1);
      }
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    applySystemFont(loadSavedSystemFont());
    setWallpaperPrefs(loadWallpaperPrefs());
    void loadCustomWallpaperFromDb().then((stored) => {
      if (stored) setCustomWallpaper(stored);
    });
    try {
      const raw = window.localStorage.getItem("thistak_last_companion_v1");
      if (raw) setLastKnownCompanion(JSON.parse(raw));
    } catch {
      // ignora
    }
    try {
      const rawLoc = window.localStorage.getItem("thistak_weather_loc_v1");
      if (rawLoc) {
        const parsed = JSON.parse(rawLoc) as SavedWeatherLocation;
        if (typeof parsed.lat === "number" && typeof parsed.lon === "number") {
          setSavedWeatherLoc(parsed);
        }
      }
    } catch {
      // ignora
    }
    try {
      const rawPins = window.localStorage.getItem("thistak_pinned_dock_v1");
      if (rawPins) {
        const parsed = JSON.parse(rawPins);
        if (Array.isArray(parsed)) {
          setPinnedDockIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      }
    } catch {
      // ignora
    }
    try {
      const rawShortcuts = window.localStorage.getItem("thistak_desktop_shortcuts_v1");
      if (rawShortcuts) {
        const parsed = JSON.parse(rawShortcuts);
        if (Array.isArray(parsed)) setDesktopShortcuts(parsed);
      }
    } catch {
      // ignora
    }
    try {
      const rawNotes = window.localStorage.getItem("thistak_desktop_notes_v1");
      if (rawNotes) {
        const parsed = JSON.parse(rawNotes);
        if (Array.isArray(parsed)) setDesktopNotes(parsed);
      }
    } catch {
      // ignora
    }
  }, []);

  const handleChangeWallpaperPrefs = useCallback((next: WallpaperPrefs) => {
    setWallpaperPrefs(next);
    saveWallpaperPrefs(next);
  }, []);

  const userProfile = state.profile || DEFAULT_USER_PROFILE;

  // Aplica a cor de preferência individual do usuário em variáveis CSS globais (--user-accent)
  useEffect(() => {
    if (typeof document === "undefined") return;
    const hex = userProfile.color || "#0a84ff";
    document.documentElement.style.setProperty("--user-accent", hex);
    const clean = hex.replace("#", "");
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        document.documentElement.style.setProperty(
          "--user-accent-soft",
          `rgba(${r}, ${g}, ${b}, 0.18)`
        );
      }
    }
  }, [userProfile.color]);

  const handleTogglePinApp = useCallback((appId: string) => {
    setPinnedDockIds((prev) => {
      const exists = prev.includes(appId);
      const next = exists ? prev.filter((id) => id !== appId) : [...prev, appId];
      try {
        window.localStorage.setItem("thistak_pinned_dock_v1", JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  }, []);

  const persistShortcuts = (next: DesktopShortcutItem[]) => {
    try {
      window.localStorage.setItem("thistak_desktop_shortcuts_v1", JSON.stringify(next));
    } catch {
      // ignora
    }
  };

  const persistNotes = (next: DesktopStickyNote[]) => {
    try {
      window.localStorage.setItem("thistak_desktop_notes_v1", JSON.stringify(next));
    } catch {
      // ignora
    }
  };

  const handleToggleDesktopShortcut = useCallback((appId: string) => {
    setDesktopShortcuts((prev) => {
      const exists = prev.some((s) => s.appId === appId);
      const next = exists
        ? prev.filter((s) => s.appId !== appId)
        : [
            ...prev,
            {
              appId,
              x: 28 + Math.floor(prev.length / 5) * 98,
              y: 28 + (prev.length % 5) * 102
            }
          ];
      persistShortcuts(next);
      return next;
    });
  }, []);

  const handleMoveDesktopShortcut = useCallback((appId: string, x: number, y: number) => {
    setDesktopShortcuts((prev) => {
      const next = prev.map((s) => (s.appId === appId ? { ...s, x, y } : s));
      persistShortcuts(next);
      return next;
    });
  }, []);

  const handleCreateDesktopNote = useCallback((x?: number, y?: number) => {
    setDesktopNotes((prev) => {
      const palette = ["#fef08a", "#fbcfe8", "#bae6fd", "#bbf7d0", "#ddd6fe", "#fed7aa"];
      const color = palette[prev.length % palette.length];
      const nextNote: DesktopStickyNote = {
        id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: "Nota rápida",
        content: "",
        x: typeof x === "number" ? Math.max(20, x) : 140 + (prev.length % 4) * 36,
        y: typeof y === "number" ? Math.max(20, y) : 90 + (prev.length % 4) * 32,
        width: 248,
        height: 220,
        color,
        bgStyle: "solid",
        fontFamily: "Caveat",
        fontSize: "md"
      };
      const next = [...prev, nextNote];
      persistNotes(next);
      return next;
    });
  }, []);

  const handleUpdateDesktopNote = useCallback((id: string, patch: Partial<DesktopStickyNote>) => {
    setDesktopNotes((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, ...patch } : n));
      persistNotes(next);
      return next;
    });
  }, []);

  const handleDeleteDesktopNote = useCallback((id: string) => {
    setDesktopNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      persistNotes(next);
      return next;
    });
  }, []);

  // Itens exibidos na barra de tarefas (Dock): pastas + apps fixados + apps abertos no momento
  const visibleDockItems = useMemo(() => {
    const pinnedSet = new Set(pinnedDockIds);
    const openSet = new Set(state.openAppIds);
    return dockItems.filter((entry) => {
      if (entry.type === "folder") return true;
      return pinnedSet.has(entry.id) || openSet.has(entry.id);
    });
  }, [dockItems, pinnedDockIds, state.openAppIds]);

  // Presença global + DMs do thistakOS® (mantém conectado mesmo ao trocar de aba para nunca piscar Offline)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const clientId =
      window.sessionStorage.getItem("thistak_os_cid") ||
      `os-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    window.sessionStorage.setItem("thistak_os_cid", clientId);
    setMyClientId(clientId);

    const es = new EventSource(`/api/board-presence?clientId=${encodeURIComponent(clientId)}`);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          peers?: GlobalOnlinePeer[];
          peer?: GlobalOnlinePeer;
          messages?: DirectMessage[];
          message?: DirectMessage;
          clientId?: string;
          fromName?: string;
          fromColor?: string;
          appId?: string;
          boardId?: string | null;
          boardName?: string;
        };
        if (msg.type === "peers" && Array.isArray(msg.peers)) {
          setOnlinePeers(msg.peers.filter((p) => p.clientId !== clientId && !p.clientId.startsWith("u-")));
        } else if (msg.type === "dm_history" && Array.isArray(msg.messages)) {
          setDirectMessages(msg.messages);
        } else if (msg.type === "dm" && msg.message) {
          const dm = msg.message;
          setDirectMessages((prev) => (prev.some((x) => x.id === dm.id) ? prev : [...prev, dm]));
          setUnreadDmCount((c) => c + 1);
        } else if (msg.type === "cursor" && msg.peer && !msg.peer.clientId.startsWith("u-")) {
          const peer = msg.peer;
          setOnlinePeers((prev) => {
            const others = prev.filter((p) => p.clientId !== peer.clientId);
            return [...others, peer];
          });
        } else if (msg.type === "leave" && msg.clientId) {
          setOnlinePeers((prev) => prev.filter((p) => p.clientId !== msg.clientId));
        } else if (msg.type === "invite" && msg.fromName) {
          setIncomingInvite({
            fromName: msg.fromName,
            fromColor: msg.fromColor || "#38bdf8",
            appId: msg.appId || "app-1",
            boardId: msg.boardId || null,
            boardName: msg.boardName || "Quadro compartilhado"
          });
        }
      } catch {
        // ignora
      }
    };

    const activeBoardTitle =
      typeof state.apps["app-1"]?.documentTitle === "string"
        ? (state.apps["app-1"].documentTitle as string)
        : null;

    const announce = () => {
      void fetch("/api/board-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "cursor",
          clientId,
          userId: userProfile.userId || "",
          name: userProfile.name,
          role: userProfile.role,
          color: userProfile.color,
          status: userProfile.status,
          avatarDataUrl: userProfile.avatarDataUrl || "",
          statusEmoji: userProfile.statusEmoji || "",
          statusText: userProfile.statusText || "",
          activeApp: state.focusedAppId,
          activeBoardName: activeBoardTitle,
          visible: false
        })
      }).catch(() => {});
    };

    announce();
    const hb = window.setInterval(announce, 10_000);

    const leave = () => {
      navigator.sendBeacon?.(
        "/api/board-presence",
        new Blob([JSON.stringify({ type: "leave", clientId })], { type: "application/json" })
      );
    };
    window.addEventListener("beforeunload", leave);

    return () => {
      window.clearInterval(hb);
      window.removeEventListener("beforeunload", leave);
      es.close();
      leave();
    };
  }, [
    userProfile.name,
    userProfile.role,
    userProfile.color,
    userProfile.status,
    userProfile.avatarDataUrl,
    userProfile.statusEmoji,
    userProfile.statusText,
    state.focusedAppId,
    state.apps
  ]);

  // Modo duo: deduplica abas repetidas do próprio usuário e mostra apenas sua amiga online
  const companionPeers = useMemo(() => {
    const filtered = onlinePeers.filter(
      (p) =>
        !(
          p.name.trim().toLowerCase() === userProfile.name.trim().toLowerCase() &&
          p.color === userProfile.color &&
          (p.avatarDataUrl || "") === (userProfile.avatarDataUrl || "")
        )
    );
    return filtered.slice(0, 1);
  }, [onlinePeers, userProfile.avatarDataUrl, userProfile.color, userProfile.name]);

  // Guarda o último perfil visto da sua amiga para exibir claramente quando ela estiver Offline
  useEffect(() => {
    const comp = companionPeers[0];
    if (!comp) return;
    const snap = {
      userId: comp.userId,
      name: comp.name,
      color: comp.color,
      avatarDataUrl: comp.avatarDataUrl,
      lastSeenAt: Date.now()
    };
    setLastKnownCompanion(snap);
    try {
      window.localStorage.setItem("thistak_last_companion_v1", JSON.stringify(snap));
    } catch {
      // ignora
    }
  }, [companionPeers]);

  const activeFolder = useMemo(() => {
    if (!openFolderId) return null;
    const found = dockItems.find(
      (entry) => entry.type === "folder" && entry.id === openFolderId
    );
    return found && found.type === "folder" ? found : null;
  }, [dockItems, openFolderId]);

  const fetchWeather = useCallback(
    async (lat?: number, lon?: number, city?: string): Promise<WeatherData | null> => {
      try {
        const params = new URLSearchParams();
        if (typeof lat === "number" && typeof lon === "number") {
          params.set("lat", String(lat));
          params.set("lon", String(lon));
          if (city) params.set("city", city);
        }
        const qs = params.toString();
        const url = qs ? `/api/weather?${qs}` : "/api/weather";
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return null;
        const data = await res.json();
        const next: WeatherData = {
          temperature: typeof data.temperature === "number" ? data.temperature : null,
          feelsLike: typeof data.feelsLike === "number" ? data.feelsLike : null,
          humidity: typeof data.humidity === "number" ? data.humidity : null,
          windSpeed: typeof data.windSpeed === "number" ? data.windSpeed : null,
          tempMax: typeof data.tempMax === "number" ? data.tempMax : null,
          tempMin: typeof data.tempMin === "number" ? data.tempMin : null,
          rainChance: typeof data.rainChance === "number" ? data.rainChance : null,
          icon: data.icon || "partly-cloudy",
          label: data.label || "Tempo estável",
          isDay: data.isDay !== false,
          city: data.city || "",
          timezone: data.timezone || null
        };
        setWeather(next);
        return next;
      } catch {
        return null;
      }
    },
    []
  );

  const handleSelectWeatherLocation = useCallback(
    (loc: SavedWeatherLocation) => {
      setSavedWeatherLoc(loc);
      setGpsError(null);
      try {
        window.localStorage.setItem("thistak_weather_loc_v1", JSON.stringify(loc));
      } catch {
        // ignora
      }
      void fetchWeather(loc.lat, loc.lon, loc.city);
    },
    [fetchWeather]
  );

  const handleRequestGpsLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Geolocalização não disponível neste navegador. Busque sua cidade abaixo.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const res = await fetchWeather(lat, lon);
        const loc: SavedWeatherLocation = {
          mode: "gps",
          lat,
          lon,
          city: res?.city || "Sua localização"
        };
        setSavedWeatherLoc(loc);
        try {
          window.localStorage.setItem("thistak_weather_loc_v1", JSON.stringify(loc));
        } catch {
          // ignora
        }
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setGpsError("Permissão de localização negada. Digite sua cidade abaixo (ex: João Pessoa).");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }, [fetchWeather]);

  // Clima individual: usa localização salva no navegador ou solicita GPS automaticamente
  useEffect(() => {
    if (!pageActive) return;

    if (savedWeatherLoc) {
      void fetchWeather(savedWeatherLoc.lat, savedWeatherLoc.lon, savedWeatherLoc.city);
    } else {
      void fetchWeather();
      // Pede permissão de localização no navegador da pessoa (ex: João Pessoa mesmo via Tailscale)
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        const alreadyAsked = window.sessionStorage.getItem("thistak_geo_asked") === "1";
        if (!alreadyAsked) {
          window.sessionStorage.setItem("thistak_geo_asked", "1");
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const lat = pos.coords.latitude;
              const lon = pos.coords.longitude;
              const res = await fetchWeather(lat, lon);
              const loc: SavedWeatherLocation = {
                mode: "gps",
                lat,
                lon,
                city: res?.city || "Sua localização"
              };
              setSavedWeatherLoc(loc);
              try {
                window.localStorage.setItem("thistak_weather_loc_v1", JSON.stringify(loc));
              } catch {
                // ignora
              }
            },
            () => {
              // Se recusar, pode escolher manualmente clicando na cidade no WeatherNotch
            },
            { enableHighAccuracy: false, timeout: 8000 }
          );
        }
      }
    }

    const refreshId = window.setInterval(() => {
      if (savedWeatherLoc) {
        void fetchWeather(savedWeatherLoc.lat, savedWeatherLoc.lon, savedWeatherLoc.city);
      } else {
        void fetchWeather();
      }
    }, 10 * 60 * 1000);
    return () => window.clearInterval(refreshId);
  }, [fetchWeather, pageActive, savedWeatherLoc]);

  // Restaura automaticamente todas as janelas abertas e a rota após hidratar
  useEffect(() => {
    if (!hydrated) return;
    const fromUrl = parseAppIdFromPath(window.location.pathname) || initialRouteAppId;

    if (fromUrl && VALID_IDS.has(fromUrl) && !fromUrl.startsWith("artcraft-")) {
      setOpenAndFocused((prev) => {
        const filtered = prev.openAppIds.filter(
          (id) => VALID_IDS.has(id) && !id.startsWith("artcraft-") && id !== fromUrl
        );
        return {
          openAppIds: [...filtered, fromUrl],
          focusedAppId: fromUrl
        };
      });
      syncUrl(fromUrl, true);
    } else {
      setOpenAndFocused((prev) => {
        const cleaned = prev.openAppIds.filter(
          (id) => VALID_IDS.has(id) && !id.startsWith("artcraft-")
        );
        const nextFocused =
          prev.focusedAppId && cleaned.includes(prev.focusedAppId)
            ? prev.focusedAppId
            : cleaned[cleaned.length - 1] || null;
        return { openAppIds: cleaned, focusedAppId: nextFocused };
      });
      if (state.focusedAppId && VALID_IDS.has(state.focusedAppId) && !state.focusedAppId.startsWith("artcraft-")) {
        syncUrl(state.focusedAppId, true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const focusApp = useCallback(
    (appId: string) => {
      if (!VALID_IDS.has(appId)) return;

      // Apps ArtCraft: abre diretamente no computador da pessoa sem abrir janela dentro do thistakOS
      if (appId.startsWith("artcraft-")) {
        const slug = appId.slice("artcraft-".length);
        const isLocal =
          typeof window !== "undefined" &&
          (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
        const isMac =
          typeof navigator !== "undefined" &&
          `${navigator.platform || ""} ${navigator.userAgent || ""}`.toLowerCase().includes("mac");

        if (isLocal && !isMac) {
          void fetch("/api/artcraft-launch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ app: slug })
          }).catch(() => {});
        } else if (typeof window !== "undefined") {
          window.location.assign(`${slug}://open`);
        }
        return;
      }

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

  // Suporte a voltar/avançar do navegador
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

  // Transmite o cursor do mouse em tempo real APENAS quando o usuário está dentro de um quadro colaborativo (Trello)
  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const comp = companionPeers[0];
      if (!comp || state.focusedAppId !== "app-2") return;
      const myBoardId = activeBoardByApp["app-2"];
      if (!myBoardId) return;
      const target = e.target as HTMLElement | null;
      const appArea = target?.closest(`[data-app-window-id="${state.focusedAppId}"] .app-content-area`) as HTMLElement | null;
      if (!appArea) return;
      const now = performance.now();
      if (now - lastCursorSentRef.current < 42) return;
      lastCursorSentRef.current = now;

      const rect = appArea.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const clientId =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem("thistak_os_cid") || myClientId
          : myClientId;

      void fetch("/api/board-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "cursor",
          clientId,
          userId: userProfile.userId || "",
          name: userProfile.name,
          color: userProfile.color,
          avatarDataUrl: userProfile.avatarDataUrl || "",
          activeApp: state.focusedAppId,
          activeBoardId: myBoardId,
          x: nx,
          y: ny,
          visible: true
        })
      }).catch(() => {});
    },
    [activeBoardByApp, companionPeers, myClientId, state.focusedAppId, userProfile.avatarDataUrl, userProfile.color, userProfile.name, userProfile.userId]
  );

  const handleStagePointerLeave = useCallback(() => {
    if (companionPeers.length === 0) return;
    const clientId =
      typeof window !== "undefined"
        ? window.sessionStorage.getItem("thistak_os_cid") || myClientId
        : myClientId;
    void fetch("/api/board-presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "cursor",
        clientId,
        activeApp: state.focusedAppId,
        visible: false
      })
    }).catch(() => {});
  }, [companionPeers.length, myClientId, state.focusedAppId]);

  const isBgBlurred =
    state.openAppIds.length > 0 || launcherOpen || Boolean(activeFolder);

  const handleInvitePeerToApp = useCallback(
    (opts: {
      targetClientId?: string;
      appId: string;
      boardId?: string | null;
      boardName?: string;
    }) => {
      const clientId =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem("thistak_os_cid") || myClientId
          : myClientId;
      const appDef = appsById.get(opts.appId);
      let boardId = opts.boardId ?? null;
      let boardName = opts.boardName || appDef?.name || "App";

      if (opts.appId === "app-1" && !boardId) {
        const miroState = state.apps["app-1"] || {};
        if (typeof miroState.activeBoardId === "string") boardId = miroState.activeBoardId;
        if (typeof miroState.documentTitle === "string" && miroState.documentTitle) {
          boardName = miroState.documentTitle;
        }
      } else if (opts.appId === "app-3") {
        // Cria uma sala de Meet instantânea e já coloca quem chamou dentro dela
        if (!boardId) {
          const chars = "abcdefghijkmnpqrstuvwxyz23456789";
          const part = (len: number) =>
            Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
          boardId = `thk-${part(4)}-${part(3)}`;
          setAppState("app-3", { pendingRoomCode: boardId, lastRoomCode: boardId });
          focusApp("app-3");
        }
        boardName = `Chamada no Meet (${boardId})`;
      }

      void fetch("/api/board-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "invite",
          clientId,
          targetClientId: opts.targetClientId,
          name: userProfile.name,
          color: userProfile.color,
          appId: opts.appId,
          boardId,
          boardName
        })
      }).catch(() => {});
    },
    [appsById, focusApp, myClientId, setAppState, state.apps, userProfile.color, userProfile.name]
  );

  const handleSendDirectMessage = useCallback(
    (text: string) => {
      const clientId =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem("thistak_os_cid") || myClientId
          : myClientId;
      const optimistic: DirectMessage = {
        id: `dm-local-${Date.now().toString(36)}`,
        fromClientId: clientId,
        fromName: userProfile.name,
        fromColor: userProfile.color,
        fromAvatar: userProfile.avatarDataUrl,
        text,
        createdAt: Date.now()
      };
      setDirectMessages((prev) => [...prev, optimistic]);
      void fetch("/api/board-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "dm",
          clientId,
          name: userProfile.name,
          color: userProfile.color,
          avatarDataUrl: userProfile.avatarDataUrl || "",
          text
        })
      }).catch(() => {});
    },
    [myClientId, userProfile.avatarDataUrl, userProfile.color, userProfile.name]
  );

  const currentProjectName =
    typeof state.apps["app-1"]?.documentTitle === "string"
      ? (state.apps["app-1"].documentTitle as string)
      : state.focusedAppId
        ? appsById.get(state.focusedAppId)?.name || null
        : null;

  const openAppContextMenu = useCallback((req: AppContextMenuRequest) => {
    setContextMenu(null);
    setCustomContextMenu(req);
  }, []);

  const buildDefaultAppMenu = useCallback(
    (appId: string, x: number, y: number): AppContextMenuRequest | null => {
      const app = appsById.get(appId);
      if (!app) return null;
      const isOpen = state.openAppIds.includes(appId);
      const layout = state.windows[appId] || { bounds: null, isMaximized: false };
      const items: AppContextMenuItem[] = [];

      items.push({
        id: "open-focus",
        label: isOpen ? `Focar ${app.name}` : `Abrir ${app.name}`,
        icon: <ExternalLink className="h-3.5 w-3.5" />,
        dividerAfter: true,
        onClick: () => focusApp(appId)
      });

      // Ações específicas de cada app
      if (appId === "app-1") {
        items.push({
          id: "miro-home",
          label: "Ir para Home dos quadros",
          icon: <Home className="h-3.5 w-3.5" />,
          dividerAfter: true,
          onClick: () => {
            focusApp("app-1");
            setAppState("app-1", { activeBoardId: null, documentTitle: "" });
          }
        });
      } else if (appId === "app-2") {
        const trelloState = state.apps["app-2"] || {};
        const expandLabels = Boolean(trelloState.expandLabels);
        const sidebarOpen = typeof trelloState.sidebarOpen === "boolean" ? trelloState.sidebarOpen : true;
        items.push(
          {
            id: "trello-labels",
            label: expandLabels ? "Recolher etiquetas" : "Expandir etiquetas",
            icon: <Tag className="h-3.5 w-3.5" />,
            onClick: () => {
              focusApp("app-2");
              setAppState("app-2", { expandLabels: !expandLabels });
            }
          },
          {
            id: "trello-sidebar",
            label: sidebarOpen ? "Ocultar barra de quadros" : "Mostrar barra de quadros",
            icon: <PanelLeft className="h-3.5 w-3.5" />,
            dividerAfter: true,
            onClick: () => {
              focusApp("app-2");
              setAppState("app-2", { sidebarOpen: !sidebarOpen });
            }
          }
        );
      }

      const isPinned = pinnedDockIds.includes(appId);
      const isOnDesktop = desktopShortcuts.some((s) => s.appId === appId);
      items.push(
        {
          id: "toggle-pin-dock",
          label: isPinned ? "Remover da barra de tarefas" : "Fixar na barra de tarefas",
          icon: isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />,
          onClick: () => handleTogglePinApp(appId)
        },
        {
          id: "toggle-desktop-shortcut",
          label: isOnDesktop ? "Remover da área de trabalho" : "Colocar na área de trabalho",
          icon: <Monitor className="h-3.5 w-3.5" />,
          dividerAfter: isOpen || Boolean(layout.bounds),
          onClick: () => handleToggleDesktopShortcut(appId)
        }
      );

      if (isOpen) {
        items.push(
          {
            id: "toggle-maximize",
            label: layout.isMaximized ? "Restaurar janela" : "Expandir janela",
            icon: <Maximize2 className="h-3.5 w-3.5" />,
            onClick: () => toggleWindowMaximized(appId)
          },
          {
            id: "minimize",
            label: "Minimizar",
            icon: <Minimize2 className="h-3.5 w-3.5" />,
            onClick: () => minimizeApp(appId)
          }
        );
      } else if (layout.bounds) {
        items.push({
          id: "reset-bounds",
          label: "Centralizar janela ao abrir",
          icon: <RotateCcw className="h-3.5 w-3.5" />,
          onClick: () => {
            setWindowBounds(appId, { x: 96, y: 48, width: 960, height: 620 }, true);
            focusApp(appId);
          }
        });
      }

      return {
        x,
        y,
        title: app.name,
        icon: app.icon,
        items
      };
    },
    [appsById, desktopShortcuts, focusApp, handleToggleDesktopShortcut, handleTogglePinApp, minimizeApp, pinnedDockIds, setAppState, setWindowBounds, state.apps, state.openAppIds, state.windows, toggleWindowMaximized]
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      // Permite menu padrão apenas dentro de campos de texto editáveis
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      // No quadro infinito do Miro, botão direito arrasta a tela (não abre menu por cima)
      if (target?.closest("[data-board-canvas='true']")) {
        e.preventDefault();
        return;
      }
      e.preventDefault();

      // 1. Clique direito em um ícone do Dock -> menu próprio daquele app
      const dockTile = target?.closest("[data-dock-app-id]") as HTMLElement | null;
      if (dockTile?.dataset.dockAppId) {
        const req = buildDefaultAppMenu(dockTile.dataset.dockAppId, e.clientX, e.clientY);
        if (req) {
          openAppContextMenu(req);
          return;
        }
      }

      // 2. Clique direito dentro de uma janela de app (quando o app não abriu sub-menu mais específico)
      const appWin = target?.closest("[data-app-window-id]") as HTMLElement | null;
      if (appWin?.dataset.appWindowId) {
        const req = buildDefaultAppMenu(appWin.dataset.appWindowId, e.clientX, e.clientY);
        if (req) {
          openAppContextMenu(req);
          return;
        }
      }

      // 3. Área de trabalho -> menu do sistema
      setCustomContextMenu(null);
      setContextMenu({ x: e.clientX, y: e.clientY });
    },
    [buildDefaultAppMenu, openAppContextMenu]
  );

  return (
    <div
      onContextMenu={handleContextMenu}
      className={`viewport-frame ${state.theme === "dark" ? "theme-dark" : ""}`}
    >
      <SystemPreloader hydrated={hydrated} backgroundReady={backgroundReady} />
      <TopBar
        theme={state.theme}
        weather={weather}
        weatherOpen={weatherOpen}
        profile={userProfile}
        onlinePeers={companionPeers}
        profileOpen={profileOpen}
        unreadMessages={unreadDmCount}
        pageActive={pageActive}
        onToggleWeather={() => {
          setProfileOpen(false);
          setWeatherOpen((v) => !v);
        }}
        onToggleProfile={() => {
          setWeatherOpen(false);
          setProfileOpen((v) => !v);
        }}
        onToggleTheme={handleToggleTheme}
        onShowDesktop={() => {
          setLauncherOpen(false);
          setOpenFolderId(null);
          setWeatherOpen(false);
          setProfileOpen(false);
          setWallpaperPickerOpen(false);
          setContextMenu(null);
          setCustomContextMenu(null);
          setOpenAndFocused(() => ({ openAppIds: [], focusedAppId: null }));
          syncUrl(null);
        }}
      />

      <main
        ref={stageRef}
        className="stage-screen"
        aria-label="Área principal"
        onPointerDown={handleDesktopPointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        style={
          stageZoom !== 1
            ? { transform: `scale(${stageZoom})`, transformOrigin: "center center" }
            : undefined
        }
      >
        {/* Papel de parede fotográfico leve (0% GPU) com relógio por profundidade atrás das montanhas */}
        <WallpaperBackground
          theme={state.theme}
          prefs={wallpaperPrefs}
          customWallpaper={customWallpaper}
          timezone={weather.timezone}
          blurred={isBgBlurred}
          pageActive={pageActive}
          onReady={() => setBackgroundReady(true)}
        />

        {/* Atalhos de apps e Post-its personalizáveis na Área de Trabalho */}
        <DesktopCanvasLayer
          hidden={isBgBlurred}
          shortcuts={desktopShortcuts}
          notes={desktopNotes}
          appsById={appsById}
          onOpenApp={focusApp}
          onMoveShortcut={handleMoveDesktopShortcut}
          onRemoveShortcut={handleToggleDesktopShortcut}
          onCreateNote={handleCreateDesktopNote}
          onUpdateNote={handleUpdateDesktopNote}
          onDeleteNote={handleDeleteDesktopNote}
        />

        {/* Modal para escolher/enviar plano de fundo com análise automática de profundidade */}
        <WallpaperPickerModal
          open={wallpaperPickerOpen}
          theme={state.theme}
          prefs={wallpaperPrefs}
          customWallpaper={customWallpaper}
          onChangePrefs={handleChangeWallpaperPrefs}
          onChangeCustomWallpaper={setCustomWallpaper}
          onClose={() => setWallpaperPickerOpen(false)}
        />

        {/* Notch superior do clima descendo da borda preta */}
        <WeatherNotch
          open={weatherOpen}
          weather={weather}
          onClose={() => setWeatherOpen(false)}
          onRequestGps={handleRequestGpsLocation}
          onSelectLocation={handleSelectWeatherLocation}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
        />

        {/* Pílula flutuante estilo FaceTime quando o Meet está minimizado em chamada ativa */}
        {meetCallState.inCall && !state.openAppIds.includes("app-3") && (
          <button
            type="button"
            onClick={() => focusApp("app-3")}
            className="fixed right-5 top-12 z-[95] flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-600 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xl transition-transform hover:scale-[1.03] hover:bg-emerald-500"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            <span>Em chamada no Meet · Voltar</span>
          </button>
        )}

        {/* Renderiza os apps abertos na tela — e mantém o Meet (app-3) montado em segundo plano
            enquanto houver chamada ativa, para nunca desligar ao minimizar! */}
        {(meetCallState.inCall && !state.openAppIds.includes("app-3")
          ? ["app-3", ...state.openAppIds]
          : state.openAppIds
        ).map((appId, stackIndex) => {
          const app = appsById.get(appId);
          if (!app) return null;
          const isOpen = state.openAppIds.includes(app.id);
          const isFocused = state.focusedAppId === app.id;
          const layout = state.windows[app.id] || { bounds: null, isMaximized: false };

          return (
            <FloatingAppWindow
              key={app.id}
              app={app}
              isOpen={isOpen}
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
              onOpenContextMenu={openAppContextMenu}
              onlinePeers={companionPeers}
              remoteCursors={
                app.id === "app-2" && activeBoardByApp["app-2"]
                  ? companionPeers
                      .map(
                        (peer) =>
                          peer as GlobalOnlinePeer & { x?: number; y?: number; visible?: boolean }
                      )
                      .filter(
                        (p) =>
                          p.visible &&
                          p.activeApp === "app-2" &&
                          Boolean(p.activeBoardId) &&
                          p.activeBoardId === activeBoardByApp["app-2"] &&
                          typeof p.x === "number" &&
                          typeof p.y === "number" &&
                          p.x >= 0 &&
                          p.x <= 1 &&
                          p.y >= 0 &&
                          p.y <= 1
                      )
                      .map((p) => ({
                        clientId: p.clientId,
                        name: p.name,
                        color: p.color,
                        avatarDataUrl: p.avatarDataUrl,
                        x: p.x!,
                        y: p.y!
                      }))
                  : []
              }
              onInvitePeerToApp={handleInvitePeerToApp}
            />
          );
        })}

        {/* Tela maximizada "Todos os Apps" (Launchpad) */}
        <AppLauncherOverlay
          open={launcherOpen}
          items={dockItems}
          appsById={appsById}
          openAppIds={state.openAppIds}
          pinnedDockIds={pinnedDockIds}
          desktopShortcutIds={desktopShortcuts.map((s) => s.appId)}
          theme={state.theme}
          onSelectApp={handleSelectAppFromDock}
          onTogglePinApp={handleTogglePinApp}
          onToggleDesktopShortcut={handleToggleDesktopShortcut}
          onOpenFolder={(folderId) => {
            setAutoFocusFolderRename(false);
            setOpenFolderId(folderId);
          }}
          onReorder={handleReorderDock}
          onMergeIntoFolder={handleMergeIntoFolder}
          onClose={() => setLauncherOpen(false)}
        />

        {/* Box expandida da Pasta (com renomeação inline ao clicar no nome) */}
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

        {/* Painel de Perfil Global, Usuários Online & Chat Direto */}
        <ProfilePresenceModal
          open={profileOpen}
          theme={state.theme}
          profile={userProfile}
          peers={companionPeers}
          lastKnownCompanion={lastKnownCompanion}
          currentProjectName={currentProjectName}
          messages={directMessages}
          myClientId={myClientId}
          unreadMessages={unreadDmCount}
          onClearUnread={() => setUnreadDmCount(0)}
          onSendMessage={handleSendDirectMessage}
          onUpdateProfile={setProfile}
          onInvitePeerToApp={handleInvitePeerToApp}
          onClose={() => setProfileOpen(false)}
        />

        {/* Banner de convite ao vivo recebido de outro usuário online */}
        {incomingInvite && (
          <div className="app-content-area absolute right-4 top-4 z-[85] flex items-center gap-3 rounded-2xl border border-white/15 bg-[#121620]/95 px-4 py-3 text-white shadow-2xl backdrop-blur-xl">
            <span
              style={{ backgroundColor: incomingInvite.fromColor }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            >
              {incomingInvite.fromName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                {incomingInvite.fromName} te chamou para um projeto
              </div>
              <div className="truncate text-[11px] text-white/60">
                {incomingInvite.boardName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (incomingInvite.appId === "app-3" && incomingInvite.boardId) {
                  setAppState("app-3", { pendingRoomCode: incomingInvite.boardId });
                } else if (incomingInvite.appId === "app-2" && incomingInvite.boardId) {
                  const targetBoardId = incomingInvite.boardId;
                  window.setTimeout(() => {
                    window.dispatchEvent(
                      new CustomEvent("thistak:open-trello-board", { detail: { boardId: targetBoardId } })
                    );
                  }, 120);
                } else if (incomingInvite.boardId) {
                  setAppState(incomingInvite.appId, { activeBoardId: incomingInvite.boardId });
                }
                focusApp(incomingInvite.appId);
                setIncomingInvite(null);
              }}
              className="rounded-xl bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-600"
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setIncomingInvite(null)}
              className="rounded-lg px-1.5 py-1 text-[11px] text-white/50 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        {/* Menu de contexto próprio do thistakOS® e menus contextuais por app */}
        <SystemContextMenu
          position={contextMenu}
          customMenu={customContextMenu}
          theme={state.theme}
          hasOpenApps={state.openAppIds.length > 0}
          onOpenLauncher={() => setLauncherOpen(true)}
          onCreateNote={() => {
            const stageRect = stageRef.current?.getBoundingClientRect();
            const x = contextMenu && stageRect ? contextMenu.x - stageRect.left : undefined;
            const y = contextMenu && stageRect ? contextMenu.y - stageRect.top : undefined;
            handleCreateDesktopNote(x, y);
          }}
          onOpenMiro={() => focusApp("app-1")}
          onOpenTrello={() => focusApp("app-2")}
          onOpenWallpaperPicker={() => {
            setWeatherOpen(false);
            setProfileOpen(false);
            setWallpaperPickerOpen(true);
          }}
          onToggleTheme={handleToggleTheme}
          onToggleWeather={() => {
            setProfileOpen(false);
            setWeatherOpen((v) => !v);
          }}
          onToggleProfile={() => {
            setWeatherOpen(false);
            setProfileOpen((v) => !v);
          }}
          onMinimizeAll={() => {
            setOpenAndFocused(() => ({ openAppIds: [], focusedAppId: null }));
            syncUrl(null);
          }}
          onRefreshWeather={() => void fetchWeather()}
          onClose={() => {
            setContextMenu(null);
            setCustomContextMenu(null);
          }}
        />

        {/* Barra de tarefas / Dock flutuante no bottom */}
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
    </div>
  );
}
