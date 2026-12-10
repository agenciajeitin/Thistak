import type { ComponentType, ReactNode } from "react";

export type ThemeMode = "light" | "dark";

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowLayoutState {
  bounds: WindowBounds | null;
  isMaximized: boolean;
}

export type DockEntry =
  | { type: "app"; id: string }
  | { type: "folder"; id: string; name: string; appIds: string[] };

export interface AppContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerAfter?: boolean;
  onClick: () => void;
}

export interface AppContextMenuRequest {
  x: number;
  y: number;
  title?: string;
  icon?: string;
  items: AppContextMenuItem[];
}

export interface OnlinePeerSummary {
  clientId: string;
  userId?: string;
  name: string;
  role?: string;
  color: string;
  status?: PresenceStatus;
  avatarDataUrl?: string;
  statusEmoji?: string;
  statusText?: string;
  activeApp?: string | null;
  activeBoardId?: string | null;
  activeBoardName?: string | null;
}

export interface DirectMessage {
  id: string;
  fromClientId: string;
  fromName: string;
  fromColor: string;
  fromAvatar?: string;
  text: string;
  createdAt: number;
}

export interface AppRuntimeContext<T extends Record<string, unknown> = Record<string, unknown>> {
  appId: string;
  appName: string;
  theme?: ThemeMode;
  userProfile?: UserProfile;
  state: T;
  setState: (partial: Partial<T>) => void;
  openContextMenu?: (request: AppContextMenuRequest) => void;
  onlinePeers?: OnlinePeerSummary[];
  onInvitePeerToApp?: (opts: {
    targetClientId?: string;
    appId: string;
    boardId?: string | null;
    boardName?: string;
  }) => void;
}

export interface WorkspaceAppDefinition {
  id: string;
  name: string;
  icon?: string;
  fullBleed?: boolean;
  component: ComponentType<AppRuntimeContext>;
}

export type PresenceStatus = "online" | "focus" | "away";

export interface UserProfile {
  /** Identificador persistente único deste navegador/usuário */
  userId?: string;
  name: string;
  role: string;
  color: string;
  status: PresenceStatus;
  /** Foto de perfil em data URL (160x160 JPEG leve) */
  avatarDataUrl?: string;
  /** Emoji de status personalizado (ex: ✨, 🎯, 🎧) */
  statusEmoji?: string;
  /** Frase de status personalizada */
  statusText?: string;
}

export interface WorkspacePersistedState {
  openAppIds: string[];
  focusedAppId: string | null;
  theme: ThemeMode;
  dockItems: DockEntry[];
  windows: Record<string, WindowLayoutState>;
  apps: Record<string, Record<string, unknown>>;
  profile?: UserProfile;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: "Você",
  role: "Criador",
  color: "#38bdf8",
  status: "online"
};

export const DEFAULT_WORKSPACE_STATE: WorkspacePersistedState = {
  openAppIds: [],
  focusedAppId: null,
  theme: "light",
  dockItems: [],
  windows: {},
  apps: {},
  profile: DEFAULT_USER_PROFILE
};
