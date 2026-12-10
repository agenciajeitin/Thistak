"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Check, MessageCircle, Send, Trash2, User, Users, X } from "lucide-react";
import type { DirectMessage, PresenceStatus, ThemeMode, UserProfile } from "@/lib/types";

export interface GlobalOnlinePeer {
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

interface ProfilePresenceModalProps {
  open: boolean;
  theme: ThemeMode;
  profile: UserProfile;
  peers: GlobalOnlinePeer[];
  lastKnownCompanion?: {
    name: string;
    color: string;
    avatarDataUrl?: string;
    lastSeenAt?: number;
  } | null;
  currentProjectName: string | null;
  messages: DirectMessage[];
  myClientId: string;
  unreadMessages: number;
  onClearUnread: () => void;
  onSendMessage: (text: string) => void;
  onUpdateProfile: (partial: Partial<UserProfile>) => void;
  onInvitePeerToApp: (opts: {
    targetClientId?: string;
    appId: string;
    boardId?: string | null;
    boardName?: string;
  }) => void;
  onClose: () => void;
}

const AVATAR_COLORS = [
  "#38bdf8",
  "#8b5cf6",
  "#f43f5e",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#64748b"
];

const STATUS_OPTIONS: Array<{ id: PresenceStatus; label: string; dot: string }> = [
  { id: "online", label: "Disponível", dot: "bg-emerald-400" },
  { id: "focus", label: "Focado", dot: "bg-amber-400" },
  { id: "away", label: "Ausente", dot: "bg-neutral-400" }
];

const QUICK_EMOJIS = ["✨", "🎯", "🎧", "☕", "🎨", "💻", "🚀", "🌙"];

const QUICK_STATUSES = [
  { emoji: "🎨", text: "Criando no Miro" },
  { emoji: "📋", text: "Organizando o Trello" },
  { emoji: "🎧", text: "Ouvindo música" },
  { emoji: "☕", text: "Pausa pro café" }
];

const APP_LABELS: Record<string, string> = {
  "app-1": "Miro",
  "app-2": "Trello",
  "app-3": "Meet",
  "app-4": "App 04",
  "app-5": "App 05",
  "app-6": "App 06"
};

/** Converte qualquer imagem enviada em um avatar quadrado 160x160 JPEG super leve (~12 KB). */
function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas indisponível"));
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function StatusDot({ status, isDark }: { status?: PresenceStatus; isDark: boolean }) {
  const color =
    status === "focus"
      ? "bg-amber-400"
      : status === "away"
        ? "bg-neutral-400"
        : "bg-emerald-400";
  return (
    <span
      className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 ${color} ${
        isDark ? "border-[#14171e]" : "border-[#f4f4f1]"
      }`}
    />
  );
}

export function ProfilePresenceModal({
  open,
  theme,
  profile,
  peers,
  lastKnownCompanion,
  currentProjectName,
  messages,
  myClientId,
  unreadMessages,
  onClearUnread,
  onSendMessage,
  onUpdateProfile,
  onInvitePeerToApp,
  onClose
}: ProfilePresenceModalProps) {
  const [tab, setTab] = useState<"online" | "chat" | "profile">("online");
  const [invitedKey, setInvitedKey] = useState<string | null>(null);
  const [dmInput, setDmInput] = useState("");
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && tab === "chat") {
      onClearUnread();
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, tab, messages.length, onClearUnread]);

  if (!open) return null;
  const isDark = theme === "dark";
  const companion = peers[0] || null;

  const triggerInviteApp = (appId: string, label: string, targetId?: string) => {
    onInvitePeerToApp({
      targetClientId: targetId,
      appId,
      boardName: label
    });
    const key = `${targetId || "all"}:${appId}`;
    setInvitedKey(key);
    window.setTimeout(() => {
      setInvitedKey((prev) => (prev === key ? null : prev));
    }, 2400);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressAvatarImage(file);
      onUpdateProfile({ avatarDataUrl: dataUrl });
    } catch {
      // ignora imagem inválida
    }
  };

  return (
    <div
      className="app-content-area absolute inset-0 z-[80] flex items-start justify-end p-3 pt-2"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-[372px] max-w-[calc(100vw-24px)] overflow-hidden rounded-3xl border shadow-2xl ${
          isDark
            ? "border-white/[0.1] bg-[#0b0c0e] text-white"
            : "border-black/[0.08] bg-white text-[#0f1115]"
        }`}
      >
        {/* Cabeçalho com abas */}
        <div
          className={`flex items-center justify-between border-b px-4 py-3 ${
            isDark ? "border-white/[0.08]" : "border-black/[0.07]"
          }`}
        >
          <div
            className={`flex items-center gap-1 rounded-xl p-1 ${
              isDark ? "bg-white/[0.06]" : "bg-[#f4f4f1]"
            }`}
          >
            <button
              type="button"
              onClick={() => setTab("online")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === "online"
                  ? isDark
                    ? "bg-white/15 text-white"
                    : "bg-white text-neutral-900 shadow-sm"
                  : isDark
                    ? "text-white/60 hover:text-white"
                    : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Online ({companion ? "2/2" : "1/2"})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("chat");
                onClearUnread();
              }}
              className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === "chat"
                  ? isDark
                    ? "bg-white/15 text-white"
                    : "bg-white text-neutral-900 shadow-sm"
                  : isDark
                    ? "text-white/60 hover:text-white"
                    : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Chat</span>
              {unreadMessages > 0 && tab !== "chat" && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sky-500 px-1 text-[9.5px] font-bold text-white">
                  {unreadMessages}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("profile")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === "profile"
                  ? isDark
                    ? "bg-white/15 text-white"
                    : "bg-white text-neutral-900 shadow-sm"
                  : isDark
                    ? "text-white/60 hover:text-white"
                    : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Perfil</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className={`rounded-full p-1.5 transition-colors ${
              isDark
                ? "text-white/60 hover:bg-white/10 hover:text-white"
                : "text-neutral-500 hover:bg-black/5"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Aba ONLINE — focada no duo (Você + sua amiga) */}
        {tab === "online" && (
          <div className="space-y-3 p-4">
            {/* Seu card */}
            <div
              className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.07] bg-[#f4f4f1]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  <span
                    style={{ backgroundColor: profile.color }}
                    className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white shadow"
                  >
                    {profile.avatarDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profile.avatarDataUrl}
                        alt={profile.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      profile.name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <StatusDot status={profile.status} isDark={isDark} />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold">{profile.name}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                        isDark ? "bg-white/10 text-white/70" : "bg-black/[0.06] text-neutral-600"
                      }`}
                    >
                      Você
                    </span>
                  </div>
                  {(profile.statusEmoji || profile.statusText) ? (
                    <div className="truncate text-[11px] opacity-75">
                      {profile.statusEmoji ? `${profile.statusEmoji} ` : ""}
                      {profile.statusText}
                    </div>
                  ) : (
                    <div className="truncate text-[11px] opacity-55">
                      {currentProjectName ? `Em ${currentProjectName}` : profile.role}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTab("profile")}
                className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  isDark
                    ? "bg-white/10 text-white/85 hover:bg-white/15"
                    : "bg-white text-neutral-700 shadow-xs hover:bg-neutral-50"
                }`}
              >
                Editar
              </button>
            </div>

            {/* Card da sua amiga (Online com convite por app OU Offline explícito) */}
            {companion ? (
              <div
                className={`space-y-2.5 rounded-2xl border p-3 ${
                  isDark ? "border-emerald-500/25 bg-emerald-500/[0.06]" : "border-emerald-500/25 bg-emerald-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative shrink-0">
                      <span
                        style={{ backgroundColor: companion.color }}
                        className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white shadow"
                      >
                        {companion.avatarDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={companion.avatarDataUrl}
                            alt={companion.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          companion.name.slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <StatusDot status={companion.status} isDark={isDark} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold">{companion.name}</span>
                        <span className="text-[10px] font-semibold text-emerald-500">Online</span>
                      </div>
                      {(companion.statusEmoji || companion.statusText) && (
                        <div className="truncate text-[11px] opacity-80">
                          {companion.statusEmoji ? `${companion.statusEmoji} ` : ""}
                          {companion.statusText}
                        </div>
                      )}
                      <div className="truncate text-[10.5px] opacity-55">
                        {companion.activeBoardName
                          ? `Em ${companion.activeBoardName}`
                          : companion.activeApp
                            ? `No ${APP_LABELS[companion.activeApp] || companion.activeApp}`
                            : "Na área de trabalho"}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setTab("chat");
                      onClearUnread();
                    }}
                    title="Enviar mensagem"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isDark ? "bg-white/10 text-white hover:bg-white/20" : "bg-white text-[#0f1115] shadow-xs hover:bg-black/5"
                    }`}
                  >
                    <MessageCircle className="h-4 w-4" />
                  </button>
                </div>

                {/* Chamar individualmente para cada app */}
                <div className="border-t border-current/10 pt-2">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-55">
                    Chamar para um app
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "app-1", label: "Miro", icon: "/icons/board-app.png" },
                      { id: "app-2", label: "Trello", icon: "/icons/trello-app.png" },
                      { id: "app-3", label: "Meet", icon: "/icons/meet-app.svg" }
                    ].map((app) => {
                      const sent = invitedKey === `${companion.clientId}:${app.id}`;
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => triggerInviteApp(app.id, app.label, companion.clientId)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                            sent
                              ? "bg-emerald-500 text-white"
                              : isDark
                                ? "bg-white/10 text-white hover:bg-white/18"
                                : "bg-white text-[#0f1115] shadow-xs hover:bg-black/5"
                          }`}
                        >
                          {sent ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={app.icon} alt="" className="h-3.5 w-3.5 rounded-[3px]" />
                          )}
                          <span>{sent ? "Enviado" : app.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                  isDark ? "border-white/[0.08] bg-white/[0.02]" : "border-black/[0.08] bg-[#f4f4f1]/70"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative shrink-0 opacity-65">
                    <span
                      style={{ backgroundColor: lastKnownCompanion?.color || "#64748b" }}
                      className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white"
                    >
                      {lastKnownCompanion?.avatarDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={lastKnownCompanion.avatarDataUrl}
                          alt={lastKnownCompanion.name}
                          className="h-full w-full object-cover grayscale"
                        />
                      ) : (
                        (lastKnownCompanion?.name || "A").slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 bg-neutral-400 ${
                        isDark ? "border-[#0b0c0e]" : "border-[#f4f4f1]"
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold opacity-75">
                        {lastKnownCompanion?.name || "Sua amiga"}
                      </span>
                      <span className="rounded-full bg-neutral-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold opacity-70">
                        Offline
                      </span>
                    </div>
                    <div className="text-[11px] opacity-50">
                      Você ainda pode deixar uma mensagem no Chat
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTab("chat");
                    onClearUnread();
                  }}
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                    isDark ? "bg-white/10 text-white hover:bg-white/15" : "bg-white text-[#0f1115] shadow-xs hover:bg-black/5"
                  }`}
                >
                  Mensagem
                </button>
              </div>
            )}
          </div>
        )}

        {/* Aba CHAT — Mensagens diretas um para o outro */}
        {tab === "chat" && (
          <div className="flex h-[360px] flex-col">
            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center opacity-55">
                  <MessageCircle className="mb-2 h-7 w-7 opacity-60" />
                  <div className="text-[12.5px] font-semibold">Chat direto entre vocês</div>
                  <p className="mt-1 max-w-[220px] text-[11px]">
                    Envie recados, links ou combine em qual app vão trabalhar.
                  </p>
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.fromClientId === myClientId;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-end gap-2 ${isMine ? "justify-end" : "justify-start"}`}
                    >
                      {!isMine && (
                        <span
                          style={{ backgroundColor: m.fromColor }}
                          className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[9px] font-bold text-white"
                        >
                          {m.fromAvatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.fromAvatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            m.fromName.slice(0, 1).toUpperCase()
                          )}
                        </span>
                      )}
                      <div className={`max-w-[78%] ${isMine ? "items-end" : "items-start"} flex flex-col`}>
                        <div
                          style={isMine ? { backgroundColor: profile.color || "#0a84ff" } : undefined}
                          className={`select-text rounded-2xl px-3 py-1.5 text-[12.5px] leading-snug ${
                            isMine
                              ? "text-white"
                              : isDark
                                ? "bg-[#14171e] text-white/90"
                                : "bg-[#f4f4f1] text-[#0f1115]"
                          }`}
                        >
                          {m.text}
                        </div>
                        <span className="mt-0.5 px-1 text-[9.5px] opacity-45">
                          {new Intl.DateTimeFormat("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit"
                          }).format(new Date(m.createdAt))}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!dmInput.trim()) return;
                onSendMessage(dmInput.trim());
                setDmInput("");
              }}
              className={`flex items-center gap-2 border-t p-3 ${
                isDark ? "border-white/[0.08]" : "border-black/[0.07]"
              }`}
            >
              <input
                type="text"
                value={dmInput}
                onChange={(e) => setDmInput(e.target.value)}
                placeholder="Escreva uma mensagem..."
                className={`flex-1 rounded-full border px-3.5 py-1.5 text-[12.5px] focus:outline-none ${
                  isDark
                    ? "border-white/10 bg-[#14171e] text-white placeholder:text-white/35 focus:border-sky-400"
                    : "border-black/10 bg-[#f4f4f1] text-[#0f1115] placeholder:text-black/35 focus:border-sky-500"
                }`}
              />
              <button
                type="submit"
                disabled={!dmInput.trim()}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500 text-white transition-colors hover:bg-sky-600 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* Aba MEU PERFIL — foto, nome, status personalizado, emoji e cor */}
        {tab === "profile" && (
          <div className="max-h-[72vh] space-y-4 overflow-y-auto p-4">
            {/* Avatar com upload de foto */}
            <div className="flex items-center gap-3.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Alterar foto de perfil"
                  style={{ backgroundColor: profile.color }}
                  className="group relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full text-lg font-bold text-white shadow-md"
                >
                  {profile.avatarDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.avatarDataUrl}
                      alt={profile.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    profile.name.slice(0, 1).toUpperCase()
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-5 w-5 text-white" />
                  </span>
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className={`rounded-xl px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                      isDark
                        ? "bg-white/12 text-white hover:bg-white/20"
                        : "bg-[#f4f4f1] text-[#0f1115] hover:bg-black/10"
                    }`}
                  >
                    {profile.avatarDataUrl ? "Trocar foto" : "Subir foto"}
                  </button>
                  {profile.avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdateProfile({ avatarDataUrl: undefined })}
                      title="Remover foto"
                      className="rounded-xl p-1.5 text-rose-400 transition-colors hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[10.5px] opacity-55">
                  Sua foto e status aparecem ao vivo para sua amiga.
                </p>
              </div>
            </div>

            {/* Nome e Função */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold opacity-70">Nome</label>
                <input
                  type="text"
                  maxLength={24}
                  value={profile.name}
                  onChange={(e) => onUpdateProfile({ name: e.target.value })}
                  className={`w-full rounded-xl border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                    isDark
                      ? "border-white/10 bg-[#14171e] text-white focus:border-sky-400"
                      : "border-black/10 bg-[#f4f4f1] text-[#0f1115] focus:border-sky-500"
                  }`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold opacity-70">Função</label>
                <input
                  type="text"
                  maxLength={32}
                  value={profile.role}
                  onChange={(e) => onUpdateProfile({ role: e.target.value })}
                  className={`w-full rounded-xl border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                    isDark
                      ? "border-white/10 bg-[#14171e] text-white focus:border-sky-400"
                      : "border-black/10 bg-[#f4f4f1] text-[#0f1115] focus:border-sky-500"
                  }`}
                />
              </div>
            </div>

            {/* Status de presença */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold opacity-70">Presença</label>
              <div className="grid grid-cols-3 gap-1.5">
                {STATUS_OPTIONS.map((st) => {
                  const active = profile.status === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onUpdateProfile({ status: st.id })}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[11.5px] font-semibold transition-colors ${
                        active
                          ? isDark
                            ? "border-white/30 bg-white/15 text-white"
                            : "border-black/20 bg-[#0f1115] text-white"
                          : isDark
                            ? "border-white/[0.08] bg-[#14171e] text-white/70 hover:text-white"
                            : "border-black/[0.07] bg-[#f4f4f1] text-neutral-700 hover:bg-black/10"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status personalizado (Emoji livre + Frase) */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold opacity-70">
                Emoji e status do perfil
              </label>
              <div className="mb-2 flex flex-wrap items-center gap-1">
                <input
                  type="text"
                  maxLength={8}
                  value={profile.statusEmoji || ""}
                  onChange={(e) => onUpdateProfile({ statusEmoji: e.target.value })}
                  placeholder="😀"
                  title="Digite ou cole qualquer emoji (Win + .)"
                  className={`h-7 w-11 rounded-lg border text-center text-[15px] focus:outline-none ${
                    isDark
                      ? "border-white/15 bg-[#14171e] text-white focus:border-[var(--user-accent,#0a84ff)]"
                      : "border-black/15 bg-[#f4f4f1] text-[#0f1115] focus:border-[var(--user-accent,#0a84ff)]"
                  }`}
                />
                {QUICK_EMOJIS.map((em) => {
                  const active = profile.statusEmoji === em;
                  return (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onUpdateProfile({ statusEmoji: active ? "" : em })}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg text-[14px] transition-transform ${
                        active
                          ? isDark
                            ? "scale-110 bg-white/20 ring-1 ring-white/40"
                            : "scale-110 bg-black/10 ring-1 ring-black/25"
                          : "opacity-75 hover:scale-105 hover:opacity-100"
                      }`}
                    >
                      {em}
                    </button>
                  );
                })}
                {["🌸", "🦋", "🌙", "☕", "🎨", "🎵"].map((em) => {
                  const active = profile.statusEmoji === em;
                  return (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onUpdateProfile({ statusEmoji: active ? "" : em })}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg text-[14px] transition-transform ${
                        active
                          ? isDark
                            ? "scale-110 bg-white/20 ring-1 ring-white/40"
                            : "scale-110 bg-black/10 ring-1 ring-black/25"
                          : "opacity-75 hover:scale-105 hover:opacity-100"
                      }`}
                    >
                      {em}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                maxLength={48}
                value={profile.statusText || ""}
                onChange={(e) => onUpdateProfile({ statusText: e.target.value })}
                placeholder="No que você está trabalhando agora?"
                className={`w-full rounded-xl border px-3 py-1.5 text-[12.5px] focus:outline-none ${
                  isDark
                    ? "border-white/10 bg-[#14171e] text-white placeholder:text-white/35 focus:border-sky-400"
                    : "border-black/10 bg-[#f4f4f1] text-[#0f1115] placeholder:text-black/35 focus:border-sky-500"
                }`}
              />
              <div className="mt-2 flex flex-wrap gap-1">
                {QUICK_STATUSES.map((qs) => (
                  <button
                    key={qs.text}
                    type="button"
                    onClick={() =>
                      onUpdateProfile({ statusEmoji: qs.emoji, statusText: qs.text })
                    }
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                      isDark
                        ? "bg-white/[0.06] text-white/70 hover:bg-white/15 hover:text-white"
                        : "bg-[#f4f4f1] text-neutral-600 hover:bg-black/10 hover:text-neutral-900"
                    }`}
                  >
                    {qs.emoji} {qs.text}
                  </button>
                ))}
              </div>
            </div>

            {/* Cor de preferência (aplicada no sistema & apps) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[11px] font-semibold opacity-70">
                  Cor de preferência (sistema & apps)
                </label>
                <span className="font-mono text-[10px] opacity-55">
                  {(profile.color || "#38bdf8").toUpperCase()}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {AVATAR_COLORS.map((col) => {
                  const active = profile.color === col;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => onUpdateProfile({ color: col })}
                      style={{ backgroundColor: col }}
                      className={`h-6 w-6 rounded-full transition-transform ${
                        active ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#0b0c0e]" : "hover:scale-105"
                      }`}
                    />
                  );
                })}
                <label
                  title="Escolher qualquer cor personalizada"
                  className={`flex h-6 cursor-pointer items-center gap-1.5 rounded-full border px-2 text-[10.5px] font-medium ${
                    isDark
                      ? "border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/12"
                      : "border-black/15 bg-black/[0.04] text-neutral-700 hover:bg-black/10"
                  }`}
                >
                  <input
                    type="color"
                    value={profile.color || "#38bdf8"}
                    onChange={(e) => onUpdateProfile({ color: e.target.value })}
                    className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                  />
                  <span>Livre</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
