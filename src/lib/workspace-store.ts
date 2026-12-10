"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_USER_PROFILE,
  DEFAULT_WORKSPACE_STATE,
  type DockEntry,
  type ThemeMode,
  type UserProfile,
  type WindowBounds,
  type WorkspacePersistedState
} from "./types";

const STORAGE_KEY = "workspace_hub_state_v2";
const PROFILE_STORAGE_KEY = "thistak_my_profile_v1";

function loadOwnProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return null;
  }
}

function saveOwnProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignora
  }
}

function normalizeDockItems(raw: unknown): DockEntry[] {
  if (!Array.isArray(raw)) return [];
  const result: DockEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (obj.type === "app" && typeof obj.id === "string") {
      result.push({ type: "app", id: obj.id });
    } else if (
      obj.type === "folder" &&
      typeof obj.id === "string" &&
      typeof obj.name === "string" &&
      Array.isArray(obj.appIds)
    ) {
      const appIds = obj.appIds.filter((x): x is string => typeof x === "string");
      if (appIds.length > 0) {
        result.push({ type: "folder", id: obj.id, name: obj.name, appIds });
      }
    }
  }
  return result;
}

function getOrCreateLocalUserId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const existing = window.localStorage.getItem("thistak_user_uid_v1");
    if (existing && existing.trim()) return existing.trim();
    const fresh = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem("thistak_user_uid_v1", fresh);
    return fresh;
  } catch {
    return undefined;
  }
}

function normalizeProfile(raw: unknown): UserProfile {
  const localUid = getOrCreateLocalUserId();
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_USER_PROFILE, ...(localUid ? { userId: localUid } : {}) };
  }
  const p = raw as Partial<UserProfile>;
  return {
    userId: typeof p.userId === "string" && p.userId.trim() ? p.userId.slice(0, 48) : localUid,
    name: typeof p.name === "string" && p.name.trim() ? p.name.slice(0, 24) : DEFAULT_USER_PROFILE.name,
    role: typeof p.role === "string" ? p.role.slice(0, 32) : DEFAULT_USER_PROFILE.role,
    color: typeof p.color === "string" && p.color ? p.color : DEFAULT_USER_PROFILE.color,
    status: p.status === "focus" || p.status === "away" ? p.status : "online",
    avatarDataUrl:
      typeof p.avatarDataUrl === "string" && p.avatarDataUrl.startsWith("data:image/")
        ? p.avatarDataUrl.slice(0, 120_000)
        : undefined,
    statusEmoji: typeof p.statusEmoji === "string" ? p.statusEmoji.slice(0, 8) : undefined,
    statusText: typeof p.statusText === "string" ? p.statusText.slice(0, 48) : undefined
  };
}

function normalizeState(raw: Partial<WorkspacePersistedState> | null | undefined): WorkspacePersistedState {
  if (!raw || typeof raw !== "object") return DEFAULT_WORKSPACE_STATE;
  return {
    openAppIds: Array.isArray(raw.openAppIds) ? raw.openAppIds : [],
    focusedAppId: typeof raw.focusedAppId === "string" ? raw.focusedAppId : null,
    theme: raw.theme === "dark" ? "dark" : "light",
    dockItems: normalizeDockItems(raw.dockItems),
    windows: raw.windows && typeof raw.windows === "object" ? raw.windows : {},
    apps: raw.apps && typeof raw.apps === "object" ? raw.apps : {},
    profile: normalizeProfile(raw.profile)
  };
}

export function useWorkspaceStore() {
  const [state, setState] = useState<WorkspacePersistedState>(DEFAULT_WORKSPACE_STATE);
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef<WorkspacePersistedState>(DEFAULT_WORKSPACE_STATE);
  const dirtyRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  const flushToServer = useCallback((payload: WorkspacePersistedState, useBeacon = false) => {
    // Envia ao servidor APENAS os dados compartilhados dos apps (nunca perfil, tema, janelas ou dock pessoais)
    const body = JSON.stringify({ apps: payload.apps });
    if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/state", blob);
      dirtyRef.current = false;
      return;
    }

    fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true
    })
      .then(() => {
        dirtyRef.current = false;
      })
      .catch(() => {});
  }, []);

  const persist = useCallback(
    (next: WorkspacePersistedState) => {
      stateRef.current = next;
      dirtyRef.current = true;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignora erro de quota
      }

      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }

      syncTimerRef.current = window.setTimeout(() => {
        flushToServer(next);
      }, 220);
    },
    [flushToServer]
  );

  // Auto-save contínuo segundo a segundo + garantia ao sair/ocultar a aba
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (!hydrated || !dirtyRef.current) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
      } catch {
        // ignore
      }
      flushToServer(stateRef.current);
    }, 1000);

    const handleLeave = () => {
      if (!hydrated) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
      } catch {
        // ignore
      }
      flushToServer(stateRef.current, true);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") handleLeave();
    };

    window.addEventListener("beforeunload", handleLeave);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("beforeunload", handleLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [hydrated, flushToServer]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      let localState: WorkspacePersistedState = DEFAULT_WORKSPACE_STATE;
      const ownProfile = loadOwnProfile();
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          localState = normalizeState(JSON.parse(raw));
        }
      } catch {
        // ignora parse inválido
      }
      if (ownProfile) {
        localState = { ...localState, profile: ownProfile };
      }

      if (!cancelled) {
        setState(localState);
      }

      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.ok) {
          const serverRaw = await res.json();
          const serverState = normalizeState(serverRaw);
          if (!cancelled) {
            // Merge inteligente dos apps compartilhados: vence sempre a versão mais recente (_updatedAt)
            const mergedApps: Record<string, Record<string, unknown>> = { ...localState.apps };
            for (const [appId, sApp] of Object.entries(serverState.apps)) {
              const lApp = localState.apps[appId];
              const sTs = typeof sApp?._updatedAt === "number" ? sApp._updatedAt : 0;
              const lTs = typeof lApp?._updatedAt === "number" ? lApp._updatedAt : 0;
              if (!lApp || sTs >= lTs) {
                mergedApps[appId] = sApp;
              }
            }

            // Configurações pessoais (janelas, tema, dock, perfil) ficam 100% isoladas por navegador
            const merged: WorkspacePersistedState = {
              openAppIds: localState.openAppIds,
              focusedAppId: localState.focusedAppId,
              theme: localState.theme,
              dockItems: localState.dockItems,
              windows: localState.windows,
              apps: mergedApps,
              profile: ownProfile || localState.profile || DEFAULT_USER_PROFILE
            };
            setState(merged);
            stateRef.current = merged;
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // segue com localStorage
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }

    void loadInitial();

    return () => {
      cancelled = true;
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const setOpenAndFocused = useCallback(
    (updater: (prev: WorkspacePersistedState) => { openAppIds: string[]; focusedAppId: string | null }) => {
      setState((prev) => {
        const { openAppIds, focusedAppId } = updater(prev);
        const next: WorkspacePersistedState = {
          ...prev,
          openAppIds,
          focusedAppId
        };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setDockItems = useCallback(
    (updater: DockEntry[] | ((prev: DockEntry[]) => DockEntry[])) => {
      setState((prev) => {
        const nextItems = typeof updater === "function" ? updater(prev.dockItems) : updater;
        const next: WorkspacePersistedState = { ...prev, dockItems: nextItems };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      setState((prev) => {
        const next = { ...prev, theme };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setWindowBounds = useCallback(
    (appId: string, bounds: WindowBounds, forceUnmaximize = false) => {
      setState((prev) => {
        const existing = prev.windows[appId] || { bounds: null, isMaximized: false };
        const next: WorkspacePersistedState = {
          ...prev,
          windows: {
            ...prev.windows,
            [appId]: {
              ...existing,
              bounds,
              isMaximized: forceUnmaximize ? false : existing.isMaximized
            }
          }
        };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const toggleWindowMaximized = useCallback(
    (appId: string) => {
      setState((prev) => {
        const existing = prev.windows[appId] || { bounds: null, isMaximized: false };
        const next: WorkspacePersistedState = {
          ...prev,
          windows: {
            ...prev.windows,
            [appId]: { ...existing, isMaximized: !existing.isMaximized }
          }
        };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setAppState = useCallback(
    (appId: string, partial: Record<string, unknown>) => {
      setState((prev) => {
        const next: WorkspacePersistedState = {
          ...prev,
          apps: {
            ...prev.apps,
            [appId]: {
              ...(prev.apps[appId] || {}),
              ...partial,
              _updatedAt: Date.now()
            }
          }
        };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setProfile = useCallback(
    (partial: Partial<UserProfile>) => {
      setState((prev) => {
        const updatedProfile = normalizeProfile({
          ...(prev.profile || DEFAULT_USER_PROFILE),
          ...partial
        });
        saveOwnProfile(updatedProfile);
        const next: WorkspacePersistedState = {
          ...prev,
          profile: updatedProfile
        };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  return {
    state,
    hydrated,
    setOpenAndFocused,
    setDockItems,
    setTheme,
    setProfile,
    setWindowBounds,
    toggleWindowMaximized,
    setAppState
  };
}
