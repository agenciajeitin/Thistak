"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Send,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  X
} from "lucide-react";
import { DEFAULT_USER_PROFILE, type AppRuntimeContext } from "@/lib/types";
import {
  extractRoomCode,
  generateRoomCode,
  useMeetRtc,
  type RemotePeerView,
  type ScreenResolutionPreset
} from "./use-meet-rtc";
import { VoiceAvatar } from "./VoiceAvatar";

/** Mantém as funções de código/link preservadas no código, mas ocultas na UI para uso direto entre vocês duas. */
const SHOW_LINK_CONTROLS = false;

const SCREEN_RES_OPTIONS: Array<{ id: ScreenResolutionPreset; label: string }> = [
  { id: "native", label: "Nativa (Máx.)" },
  { id: "4k", label: "4K" },
  { id: "1440p", label: "1440p" },
  { id: "1080p", label: "1080p" },
  { id: "720p", label: "720p" }
];

function VideoStreamView({
  stream,
  muted = false,
  mirror = false,
  fit = "cover",
  className = ""
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  fit?: "cover" | "contain";
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} ${
        mirror ? "-scale-x-100" : ""
      } ${className}`}
    />
  );
}

function RemoteAudioPlayer({
  stream,
  sinkId,
  onBlocked
}: {
  stream: MediaStream | null;
  sinkId?: string;
  onBlocked?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = 1;
    el.muted = false;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (stream) {
      void el.play().catch(() => {
        onBlocked?.();
      });
    }
  }, [stream, onBlocked]);
  useEffect(() => {
    const el = audioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (el && sinkId && typeof el.setSinkId === "function") {
      void el.setSinkId(sinkId).catch(() => {});
    }
  }, [sinkId]);
  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

function AvatarPlaceholder({
  name,
  color,
  avatarDataUrl,
  audioStream = null,
  muted = false,
  size = "lg"
}: {
  name: string;
  color: string;
  avatarDataUrl?: string;
  audioStream?: MediaStream | null;
  muted?: boolean;
  size?: "sm" | "lg";
}) {
  return (
    <VoiceAvatar
      name={name}
      color={color}
      avatarDataUrl={avatarDataUrl}
      audioStream={audioStream}
      muted={muted}
      size={size}
    />
  );
}

export function App3({
  theme = "light",
  userProfile,
  state,
  setState,
  openContextMenu,
  onlinePeers = [],
  onInvitePeerToApp
}: AppRuntimeContext) {
  const isDark = theme === "dark";
  const profile = userProfile || DEFAULT_USER_PROFILE;
  const rtc = useMeetRtc(profile);

  const [joinInput, setJoinInput] = useState<string>(
    typeof state.lastRoomCode === "string" ? state.lastRoomCode : ""
  );
  const [copied, setCopied] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screenMenuOpen, setScreenMenuOpen] = useState(false);
  const [invitedPeerIds, setInvitedPeerIds] = useState<Record<string, boolean>>({});
  const [chatInput, setChatInput] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [secureOrigin, setSecureOrigin] = useState<string | null>(null);
  const isSecureContext = typeof window === "undefined" ? true : window.isSecureContext;
  const screenStageRef = useRef<HTMLDivElement | null>(null);
  const prevMsgLenRef = useRef(0);

  // Descobre automaticamente o endereço HTTPS seguro do Tailscale (ex: https://notezin.tail35b4f7.ts.net)
  useEffect(() => {
    void fetch("/api/network-info")
      .then((r) => r.json())
      .then((d: { httpsUrl?: string | null }) => {
        if (d.httpsUrl) setSecureOrigin(d.httpsUrl);
      })
      .catch(() => {});
  }, []);

  // Notifica o shell sobre chamada ativa (para manter montado em segundo plano ao minimizar)
  // e salva a sala ativa no sessionStorage para reconectar automaticamente se a página recarregar
  const [reconnectRoom, setReconnectRoom] = useState<string | null>(null);
  const autoReconnectTriedRef = useRef(false);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("thistak:meet-call-state", {
        detail: {
          inCall: rtc.inCall,
          roomId: rtc.roomId,
          peerCount: rtc.remotePeers.length + 1
        }
      })
    );
    if (rtc.inCall && rtc.roomId) {
      try {
        window.sessionStorage.setItem("thistak_active_meet_call_v1", rtc.roomId);
      } catch {
        // ignora
      }
      setReconnectRoom(null);
    }
  }, [rtc.inCall, rtc.roomId, rtc.remotePeers.length]);

  useEffect(() => {
    if (autoReconnectTriedRef.current || rtc.inCall) return;
    autoReconnectTriedRef.current = true;
    try {
      const savedRoom = window.sessionStorage.getItem("thistak_active_meet_call_v1");
      if (savedRoom && savedRoom.trim()) {
        setReconnectRoom(savedRoom.trim());
        setJoinInput(savedRoom.trim());
        void rtc.joinRoom(savedRoom.trim()).catch(() => {});
      }
    } catch {
      // ignora
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEndCall = () => {
    try {
      window.sessionStorage.removeItem("thistak_active_meet_call_v1");
    } catch {
      // ignora
    }
    setReconnectRoom(null);
    window.dispatchEvent(
      new CustomEvent("thistak:meet-call-state", {
        detail: { inCall: false, roomId: "", peerCount: 0 }
      })
    );
    rtc.leaveRoom();
  };

  // Entra automaticamente na sala quando aceitar um convite de chamada
  useEffect(() => {
    const pending = typeof state.pendingRoomCode === "string" ? state.pendingRoomCode.trim() : "";
    if (!pending) return;
    setState({ pendingRoomCode: "", lastRoomCode: pending });
    setJoinInput(pending);
    if (!rtc.inCall || rtc.roomId !== pending) {
      void rtc.joinRoom(pending);
    }
  }, [rtc, setState, state.pendingRoomCode]);

  const invitePeerToCall = (peerId: string) => {
    if (!onInvitePeerToApp || !rtc.roomId) return;
    onInvitePeerToApp({
      targetClientId: peerId,
      appId: "app-3",
      boardId: rtc.roomId,
      boardName: `Chamada no Meet (${rtc.roomId})`
    });
    setInvitedPeerIds((prev) => ({ ...prev, [peerId]: true }));
    window.setTimeout(() => {
      setInvitedPeerIds((prev) => ({ ...prev, [peerId]: false }));
    }, 2800);
  };

  // Lê automaticamente ?room=XXXX da URL quando alguém abre um link compartilhado
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get("room");
    if (urlRoom) {
      setJoinInput(extractRoomCode(urlRoom));
    }
  }, []);

  // Conta mensagens não lidas quando o chat está fechado
  useEffect(() => {
    if (rtc.messages.length > prevMsgLenRef.current && !chatOpen) {
      setUnreadCount((c) => c + (rtc.messages.length - prevMsgLenRef.current));
    }
    prevMsgLenRef.current = rtc.messages.length;
  }, [rtc.messages.length, chatOpen]);

  const preferredOrigin = useMemo(() => {
    if (secureOrigin) return secureOrigin;
    return typeof window !== "undefined" ? window.location.origin : "";
  }, [secureOrigin]);

  const callLink = useMemo(() => {
    if (!rtc.roomId || !preferredOrigin) return "";
    return `${preferredOrigin}/app/app-3?room=${encodeURIComponent(rtc.roomId)}`;
  }, [preferredOrigin, rtc.roomId]);

  const copyCallLink = (explicitCode?: string) => {
    const code = explicitCode || rtc.roomId;
    if (!code || !preferredOrigin) return;
    const link = `${preferredOrigin}/app/app-3?room=${encodeURIComponent(code)}`;
    void navigator.clipboard?.writeText(link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleCallOnlinePeer = async (peerId?: string) => {
    const code = generateRoomCode();
    setJoinInput(code);
    setState({ lastRoomCode: code });
    await rtc.joinRoom(code);
    if (onInvitePeerToApp) {
      onInvitePeerToApp({
        targetClientId: peerId,
        appId: "app-3",
        boardId: code,
        boardName: "Chamada ao vivo no Meet"
      });
      if (peerId) {
        setInvitedPeerIds((prev) => ({ ...prev, [peerId]: true }));
        window.setTimeout(() => {
          setInvitedPeerIds((prev) => ({ ...prev, [peerId]: false }));
        }, 2800);
      }
    }
  };

  const handleStartNewCall = async () => {
    const code = generateRoomCode();
    setJoinInput(code);
    setState({ lastRoomCode: code });
    if (SHOW_LINK_CONTROLS) copyCallLink(code);
    await rtc.joinRoom(code);
  };

  const handleJoinCall = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = extractRoomCode(joinInput) || generateRoomCode();
    setJoinInput(code);
    setState({ lastRoomCode: code });
    await rtc.joinRoom(code);
  };

  const handleFullscreenScreen = () => {
    const el = screenStageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  };

  // Decide qual tela compartilhada vai para o palco principal (remota tem prioridade; senão local)
  const activeScreenPresentation = useMemo((): {
    stream: MediaStream;
    label: string;
    isLocal: boolean;
  } | null => {
    const remotePresenting = rtc.remotePeers.find((p) => p.screenStream);
    if (remotePresenting && remotePresenting.screenStream) {
      return {
        stream: remotePresenting.screenStream,
        label: `Tela de ${remotePresenting.meta.name}`,
        isLocal: false
      };
    }
    if (rtc.screenOn && rtc.localScreenStream) {
      return {
        stream: rtc.localScreenStream,
        label: "Você está apresentando sua tela",
        isLocal: true
      };
    }
    return null;
  }, [rtc.localScreenStream, rtc.remotePeers, rtc.screenOn]);

  const handleContextMenu = (e: React.MouseEvent) => {
    if (!openContextMenu) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    e.preventDefault();
    e.stopPropagation();

    if (!rtc.inCall) {
      openContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: "Meet",
        icon: "/icons/meet-app.svg",
        items: [
          {
            id: "meet-new",
            label: "Criar nova chamada e copiar link",
            icon: <Video className="h-3.5 w-3.5" />,
            onClick: () => void handleStartNewCall()
          },
          {
            id: "meet-test-media",
            label: "Testar câmera e microfone",
            icon: <Mic className="h-3.5 w-3.5" />,
            onClick: () => void rtc.initLocalMedia(rtc.micOn, rtc.camOn)
          }
        ]
      });
      return;
    }

    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: "Meet",
      icon: "/icons/meet-app.svg",
      items: [
        ...(SHOW_LINK_CONTROLS
          ? [
              {
                id: "meet-copy",
                label: "Copiar link da chamada",
                icon: <Copy className="h-3.5 w-3.5" />,
                dividerAfter: true,
                onClick: () => copyCallLink()
              }
            ]
          : []),
        {
          id: "meet-mic",
          label: rtc.micOn ? "Silenciar microfone" : "Ativar microfone",
          icon: rtc.micOn ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />,
          onClick: rtc.toggleMic
        },
        {
          id: "meet-cam",
          label: rtc.camOn ? "Desligar câmera" : "Ligar câmera",
          icon: rtc.camOn ? <VideoOff className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />,
          onClick: rtc.toggleCam
        },
        {
          id: "meet-screen",
          label: rtc.screenOn ? "Parar compartilhamento de tela" : "Compartilhar tela (Máx. resolução)",
          icon: <MonitorUp className="h-3.5 w-3.5" />,
          dividerAfter: true,
          onClick: () => void rtc.startScreenShare()
        },
        {
          id: "meet-chat",
          label: chatOpen ? "Fechar chat" : "Abrir chat da chamada",
          icon: <MessageSquare className="h-3.5 w-3.5" />,
          dividerAfter: true,
          onClick: () => {
            setChatOpen((v) => !v);
            setUnreadCount(0);
          }
        },
        {
          id: "meet-leave",
          label: "Encerrar chamada",
          icon: <PhoneOff className="h-3.5 w-3.5" />,
          danger: true,
          onClick: handleEndCall
        }
      ]
    });
  };

  const renderAudioVideoSettingsPanel = () => (
    <div
      className={`space-y-3 rounded-2xl border p-3.5 text-left shadow-2xl ${
        isDark
          ? "border-white/15 bg-[#14171e] text-white"
          : "border-black/10 bg-white text-[#0f1115]"
      }`}
    >
      <div className="flex items-center justify-between border-b border-current/10 pb-2">
        <span className="text-[12.5px] font-semibold">Áudio, Vídeo &amp; Dispositivos</span>
        <button
          type="button"
          onClick={() => setSettingsOpen(false)}
          className="rounded-full p-1 opacity-60 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Microfone */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold opacity-70">
          <Mic className="h-3 w-3" />
          <span>Microfone</span>
        </label>
        <select
          value={rtc.selectedMicId}
          onChange={(e) => void rtc.selectMicrophone(e.target.value)}
          className={`w-full rounded-xl border px-2.5 py-1.5 text-[12px] focus:outline-none ${
            isDark
              ? "border-white/15 bg-[#0b0c0e] text-white"
              : "border-black/10 bg-[#f4f4f1] text-[#0f1115]"
          }`}
        >
          {rtc.microphones.length === 0 ? (
            <option value="">Padrão do sistema</option>
          ) : (
            rtc.microphones.map((m) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Câmera */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold opacity-70">
          <Video className="h-3 w-3" />
          <span>Câmera</span>
        </label>
        <select
          value={rtc.selectedCamId}
          onChange={(e) => void rtc.selectCamera(e.target.value)}
          className={`w-full rounded-xl border px-2.5 py-1.5 text-[12px] focus:outline-none ${
            isDark
              ? "border-white/15 bg-[#0b0c0e] text-white"
              : "border-black/10 bg-[#f4f4f1] text-[#0f1115]"
          }`}
        >
          {rtc.cameras.length === 0 ? (
            <option value="">Padrão do sistema</option>
          ) : (
            rtc.cameras.map((c) => (
              <option key={c.deviceId} value={c.deviceId}>
                {c.label}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Saída de áudio */}
      {rtc.speakers.length > 0 && (
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold opacity-70">
            <Volume2 className="h-3 w-3" />
            <span>Saída de áudio</span>
          </label>
          <select
            value={rtc.selectedSpeakerId}
            onChange={(e) => rtc.setSelectedSpeakerId(e.target.value)}
            className={`w-full rounded-xl border px-2.5 py-1.5 text-[12px] focus:outline-none ${
              isDark
                ? "border-white/15 bg-[#0b0c0e] text-white"
                : "border-black/10 bg-[#f4f4f1] text-[#0f1115]"
            }`}
          >
            {rtc.speakers.map((s) => (
              <option key={s.deviceId} value={s.deviceId}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Toggles de Supressão de ruído & Isolamento de voz */}
      <div className="space-y-2 border-t border-current/10 pt-2.5">
        <label className="flex cursor-pointer items-center justify-between gap-2 text-[12px]">
          <div>
            <div className="font-semibold">Supressão de ruído</div>
            <div className="text-[10.5px] opacity-55">Reduz ruído de fundo e teclado</div>
          </div>
          <input
            type="checkbox"
            checked={rtc.audioSettings.noiseSuppression}
            onChange={(e) =>
              void rtc.updateAudioSettings({ noiseSuppression: e.target.checked })
            }
            className="h-4 w-4 accent-[#1a73e8]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-2 text-[12px]">
          <div>
            <div className="font-semibold">Isolamento de voz</div>
            <div className="text-[10.5px] opacity-55">Prioriza sua voz com filtro vocal</div>
          </div>
          <input
            type="checkbox"
            checked={rtc.audioSettings.voiceIsolation}
            onChange={(e) =>
              void rtc.updateAudioSettings({ voiceIsolation: e.target.checked })
            }
            className="h-4 w-4 accent-[#1a73e8]"
          />
        </label>
      </div>
    </div>
  );

  /* ---------------------------------------------------------------------- */
  /* TELA DE LOBBY (PRÉ-CHAMADA)                                            */
  /* ---------------------------------------------------------------------- */
  if (!rtc.inCall) {
    return (
      <div
        onContextMenu={handleContextMenu}
        className={`flex h-full w-full items-center justify-center overflow-y-auto p-6 select-none ${
          isDark ? "bg-[#0b0c0e] text-white" : "bg-[#f4f4f1] text-[#0f1115]"
        }`}
      >
        <div className="grid w-full max-w-[920px] items-center gap-8 md:grid-cols-[1.2fr_1fr]">
          {/* Preview de câmera antes de entrar */}
          <div className="space-y-3">
            <div
              className={`relative aspect-video w-full overflow-hidden rounded-3xl border shadow-2xl ${
                isDark ? "border-white/10 bg-[#14171e]" : "border-black/[0.08] bg-white"
              }`}
            >
              {rtc.localCameraStream && rtc.camOn && rtc.localCameraStream.getVideoTracks().length > 0 ? (
                <VideoStreamView stream={rtc.localCameraStream} muted mirror />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3">
                  <AvatarPlaceholder
                    name={profile.name}
                    color={profile.color}
                    avatarDataUrl={profile.avatarDataUrl}
                    audioStream={rtc.localCameraStream}
                    muted={!rtc.micOn}
                  />
                  <span className={`text-xs ${isDark ? "text-white/55" : "text-black/50"}`}>
                    {rtc.localCameraStream ? "Câmera desligada" : "Clique em testar ou inicie uma chamada"}
                  </span>
                </div>
              )}

              {/* Controles sobre o preview */}
              <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!rtc.localCameraStream) {
                      void rtc.initLocalMedia(!rtc.micOn, rtc.camOn);
                    }
                    rtc.toggleMic();
                  }}
                  title={rtc.micOn ? "Desativar microfone" : "Ativar microfone"}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                    rtc.micOn
                      ? "border-white/20 bg-black/55 text-white hover:bg-black/75"
                      : "border-rose-500 bg-rose-500 text-white hover:bg-rose-600"
                  }`}
                >
                  {rtc.micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!rtc.localCameraStream) {
                      void rtc.initLocalMedia(rtc.micOn, !rtc.camOn);
                    }
                    rtc.toggleCam();
                  }}
                  title={rtc.camOn ? "Desativar câmera" : "Ativar câmera"}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                    rtc.camOn
                      ? "border-white/20 bg-black/55 text-white hover:bg-black/75"
                      : "border-rose-500 bg-rose-500 text-white hover:bg-rose-600"
                  }`}
                >
                  {rtc.camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!rtc.localCameraStream) void rtc.initLocalMedia(rtc.micOn, rtc.camOn);
                    setSettingsOpen((v) => !v);
                  }}
                  title="Configurações de microfone, câmera e isolamento de voz"
                  className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                    settingsOpen
                      ? "border-[#1a73e8] bg-[#1a73e8] text-white"
                      : "border-white/20 bg-black/55 text-white hover:bg-black/75"
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </div>

              <div className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-300 backdrop-blur-md">
                <Sparkles className="h-3 w-3" />
                <span>Full HD · Tela 4K sem compressão</span>
              </div>
            </div>

            {settingsOpen && renderAudioVideoSettingsPanel()}

            {!isSecureContext && secureOrigin && (
              <div
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3 text-left ${
                  isDark
                    ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
                    : "border-amber-500/30 bg-amber-50 text-amber-900"
                }`}
              >
                <div className="min-w-0 text-[11.5px]">
                  <div className="font-semibold">Conexão HTTP bloqueia microfone e câmera</div>
                  <div className="opacity-75">Abra pelo link seguro do Tailscale (HTTPS):</div>
                </div>
                <a
                  href={`${secureOrigin}/app/app-3${joinInput ? `?room=${encodeURIComponent(extractRoomCode(joinInput))}` : ""}`}
                  className="shrink-0 rounded-xl bg-[#1a73e8] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1b66c9]"
                >
                  Abrir HTTPS
                </a>
              </div>
            )}

            {rtc.mediaError && (
              <p className={`text-center text-xs ${isDark ? "text-amber-300" : "text-amber-700"}`}>
                {rtc.mediaError}
              </p>
            )}
          </div>

          {/* Ações focadas apenas nos seus perfis (chamar instantaneamente) */}
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/meet-app.svg" alt="Meet" className="h-8 w-8 rounded-lg shadow-xs" />
                <h1 className="text-2xl font-semibold tracking-tight">thistak Meet</h1>
              </div>
              <p className={`text-[13px] leading-relaxed ${isDark ? "text-white/60" : "text-black/60"}`}>
                Chamadas diretas em voz, vídeo e compartilhamento de tela em resolução máxima sem perder qualidade.
              </p>
            </div>

            {/* Card do seu perfil + quem está online */}
            <div className="space-y-2.5">
              {reconnectRoom && (
                <div
                  className={`rounded-2xl border p-4 ${
                    isDark
                      ? "border-amber-400/30 bg-amber-500/10"
                      : "border-amber-500/30 bg-amber-50"
                  }`}
                >
                  <div className="mb-1 text-[13px] font-bold text-amber-500">
                    Chamada anterior ainda ativa
                  </div>
                  <p className="mb-3 text-[11.5px] opacity-75">
                    Você ainda não finalizou a chamada anterior. Clique abaixo para reconectar na mesma sala.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void rtc.joinRoom(reconnectRoom)}
                      className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-[12px] font-semibold text-white hover:bg-emerald-500"
                    >
                      Reconectar agora
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          window.sessionStorage.removeItem("thistak_active_meet_call_v1");
                        } catch {
                          // ignora
                        }
                        setReconnectRoom(null);
                      }}
                      className={`rounded-xl px-3 py-2 text-[12px] font-semibold ${
                        isDark ? "bg-white/10 hover:bg-white/15" : "bg-black/10 hover:bg-black/15"
                      }`}
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              )}

              {onlinePeers.length > 0 ? (
                onlinePeers.map((peer) => (
                  <div
                    key={peer.clientId}
                    className={`rounded-2xl border p-3.5 ${
                      isDark
                        ? "border-emerald-500/25 bg-emerald-500/[0.06]"
                        : "border-emerald-500/25 bg-emerald-50/70"
                    }`}
                  >
                    <div className="mb-3 flex items-center gap-3">
                      <div className="relative shrink-0">
                        <span
                          style={{ backgroundColor: peer.color }}
                          className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-white shadow"
                        >
                          {peer.avatarDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={peer.avatarDataUrl}
                              alt={peer.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            peer.name.slice(0, 1).toUpperCase()
                          )}
                        </span>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 bg-emerald-400 ${
                            isDark ? "border-[#0b0c0e]" : "border-white"
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-semibold">{peer.name}</span>
                          <span className="text-[11px] font-semibold text-emerald-500">Online</span>
                        </div>
                        <div className={`truncate text-[11.5px] ${isDark ? "text-white/60" : "text-black/55"}`}>
                          {peer.statusText
                            ? `${peer.statusEmoji ? `${peer.statusEmoji} ` : ""}${peer.statusText}`
                            : "Disponível para chamada"}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCallOnlinePeer(peer.clientId)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1a73e8] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-lg shadow-[#1a73e8]/25 transition-colors hover:bg-[#1b66c9]"
                    >
                      <Video className="h-4 w-4" />
                      <span>Chamar {peer.name} agora</span>
                    </button>
                  </div>
                ))
              ) : (
                <div
                  className={`space-y-3 rounded-2xl border p-4 ${
                    isDark ? "border-white/10 bg-[#14171e]" : "border-black/[0.08] bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2 text-[13px] font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full bg-neutral-400" />
                    <span>Sua amiga está offline no momento</span>
                  </div>
                  <p className={`text-[12px] ${isDark ? "text-white/55" : "text-black/55"}`}>
                    Assim que ela ficar online no thistakOS®, o perfil dela aparece aqui para você chamar em 1 clique.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleStartNewCall()}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                      isDark
                        ? "bg-white/12 text-white hover:bg-white/20"
                        : "bg-[#0f1115] text-white hover:bg-black/85"
                    }`}
                  >
                    <Video className="h-4 w-4" />
                    <span>Abrir sala e aguardar</span>
                  </button>
                </div>
              )}
            </div>

            {SHOW_LINK_CONTROLS && (
              <>
                <div className={`flex items-center gap-3 text-[11px] ${isDark ? "text-white/40" : "text-black/40"}`}>
                  <div className={`h-px flex-1 ${isDark ? "bg-white/10" : "bg-black/10"}`} />
                  <span>ou entre com um código / link</span>
                  <div className={`h-px flex-1 ${isDark ? "bg-white/10" : "bg-black/10"}`} />
                </div>

                <form onSubmit={(e) => void handleJoinCall(e)} className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-white/45" : "text-black/40"}`} />
                    <input
                      type="text"
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value)}
                      placeholder="thk-xxxx-yyy ou link da chamada"
                      className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-[13px] focus:border-[#1a73e8] focus:outline-none ${
                        isDark
                          ? "border-white/15 bg-[#14171e] text-white placeholder:text-white/35"
                          : "border-black/10 bg-white text-[#0f1115] placeholder:text-black/35"
                      }`}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!joinInput.trim()}
                    className={`rounded-xl px-4 py-2.5 text-[13px] font-semibold transition-colors disabled:opacity-40 ${
                      isDark
                        ? "bg-white/12 text-white hover:bg-white/20"
                        : "bg-[#0f1115] text-white hover:bg-black/85"
                    }`}
                  >
                    Participar
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* TELA EM CHAMADA (ESTILO GOOGLE MEET — LIGHT & DARK MODE)               */
  /* ---------------------------------------------------------------------- */
  const renderPeerTile = (peer: RemotePeerView, compact = false) => (
    <div
      key={peer.meta.clientId}
      className={`relative overflow-hidden rounded-2xl border ${
        isDark ? "border-white/10 bg-[#14171e]" : "border-black/[0.08] bg-white shadow-sm"
      } ${compact ? "aspect-video w-full shrink-0" : "h-full min-h-[220px] w-full"}`}
    >
      {peer.cameraStream && peer.meta.camOn ? (
        <VideoStreamView stream={peer.cameraStream} />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <AvatarPlaceholder
            name={peer.meta.name}
            color={peer.meta.color}
            avatarDataUrl={peer.meta.avatarDataUrl}
            audioStream={peer.audioStream}
            muted={!peer.meta.micOn}
            size={compact ? "sm" : "lg"}
          />
        </div>
      )}

      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11.5px] font-medium text-white backdrop-blur-md">
        <span
          className={`h-2 w-2 rounded-full ${
            peer.connectionState === "connected" ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
          }`}
        />
        <span>{peer.meta.name}</span>
        {!peer.meta.micOn && <MicOff className="h-3 w-3 text-rose-400" />}
      </div>
    </div>
  );

  const renderLocalTile = (compact = false) => (
    <div
      className={`relative overflow-hidden rounded-2xl border ${
        isDark ? "border-white/10 bg-[#14171e]" : "border-black/[0.08] bg-white shadow-sm"
      } ${compact ? "aspect-video w-full shrink-0" : "h-full min-h-[220px] w-full"}`}
    >
      {rtc.localCameraStream && rtc.camOn && rtc.localCameraStream.getVideoTracks().length > 0 ? (
        <VideoStreamView stream={rtc.localCameraStream} muted mirror />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <AvatarPlaceholder
            name={profile.name}
            color={profile.color}
            avatarDataUrl={profile.avatarDataUrl}
            audioStream={rtc.localCameraStream}
            muted={!rtc.micOn}
            size={compact ? "sm" : "lg"}
          />
        </div>
      )}

      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11.5px] font-medium text-white backdrop-blur-md">
        <span>{profile.name} (Você)</span>
        {!rtc.micOn && <MicOff className="h-3 w-3 text-rose-400" />}
      </div>
    </div>
  );

  return (
    <div
      onContextMenu={handleContextMenu}
      className={`relative flex h-full w-full flex-col overflow-hidden select-none ${
        isDark ? "bg-[#0b0c0e] text-white" : "bg-[#f4f4f1] text-[#0f1115]"
      }`}
    >
      {/* Áudio remoto de todos os participantes */}
      {rtc.remotePeers.map((p) => (
        <RemoteAudioPlayer
          key={`aud-${p.meta.clientId}`}
          stream={p.audioStream}
          sinkId={rtc.selectedSpeakerId}
          onBlocked={() => setAudioBlocked(true)}
        />
      ))}

      {audioBlocked && (
        <div className="absolute left-1/2 top-3 z-50 -translate-x-1/2">
          <button
            type="button"
            onClick={() => {
              document.querySelectorAll("audio").forEach((a) => {
                void a.play().catch(() => {});
              });
              setAudioBlocked(false);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-[#1a73e8] px-4 py-1.5 text-xs font-semibold text-white shadow-xl hover:bg-[#1b66c9]"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Clique para ativar o áudio da chamada</span>
          </button>
        </div>
      )}

      {/* Área central: Palco (Tela compartilhada ou Grade de câmeras) + Chat opcional */}
      <div className="flex min-h-0 flex-1 overflow-hidden p-3 pb-2 gap-3">
        <div className="relative flex min-h-0 flex-1 gap-3 overflow-hidden">
          {activeScreenPresentation ? (
            <>
              {/* Palco principal da tela em resolução máxima (sem corte) */}
              <div
                ref={screenStageRef}
                className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black"
              >
                <VideoStreamView
                  stream={activeScreenPresentation.stream}
                  muted={activeScreenPresentation.isLocal}
                  fit="contain"
                />
                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-[11.5px] font-medium text-white backdrop-blur-md">
                  <MonitorUp className="h-3.5 w-3.5 text-[#8ab4f8]" />
                  <span>{activeScreenPresentation.label}</span>
                  {rtc.screenInfo && activeScreenPresentation.isLocal && (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {rtc.screenInfo}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleFullscreenScreen}
                  title="Tela cheia"
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white/85 backdrop-blur-md transition-colors hover:bg-black/90 hover:text-white"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>

              {/* Faixa lateral com as câmeras */}
              <div className="hidden w-[220px] shrink-0 flex-col gap-2.5 overflow-y-auto md:flex">
                {rtc.remotePeers.map((p) => renderPeerTile(p, true))}
                {renderLocalTile(true)}
              </div>
            </>
          ) : (
            <div
              className={`grid h-full w-full gap-3 ${
                rtc.remotePeers.length > 0 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {rtc.remotePeers.map((p) => renderPeerTile(p, false))}
              {renderLocalTile(false)}
            </div>
          )}

          {/* Banner flutuante quando está sozinho aguardando a amiga entrar + chamar quem está online */}
          {rtc.remotePeers.length === 0 && !activeScreenPresentation && (
            <div
              className={`absolute left-4 top-4 w-[330px] max-w-[calc(100%-32px)] space-y-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl ${
                isDark
                  ? "border-white/12 bg-[#14171e]/95 text-white"
                  : "border-black/10 bg-white/95 text-[#0f1115]"
              }`}
            >
              <div>
                <div className="text-[13px] font-semibold">
                  {onlinePeers.length > 0 ? "Aguardando entrar na chamada" : "Sala aberta"}
                </div>
                <p className={`mt-0.5 text-[11.5px] ${isDark ? "text-white/60" : "text-black/60"}`}>
                  {onlinePeers.length > 0
                    ? "Chame instantaneamente clicando abaixo:"
                    : "Assim que sua amiga entrar online, ela aparece aqui."}
                </p>
              </div>

              {onlinePeers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide opacity-55">
                    Online agora
                  </div>
                  {onlinePeers.map((peer) => (
                    <div
                      key={peer.clientId}
                      className={`flex items-center justify-between gap-2 rounded-xl p-2 ${
                        isDark ? "bg-white/[0.06]" : "bg-[#f4f4f1]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          style={{ backgroundColor: peer.color }}
                          className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-bold text-white"
                        >
                          {peer.avatarDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={peer.avatarDataUrl} alt={peer.name} className="h-full w-full object-cover" />
                          ) : (
                            peer.name.slice(0, 1).toUpperCase()
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[12px] font-semibold">{peer.name}</div>
                          <div className="flex items-center gap-1 text-[10px] text-emerald-500">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            <span>Online</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => invitePeerToCall(peer.clientId)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          invitedPeerIds[peer.clientId]
                            ? "bg-emerald-500 text-white"
                            : "bg-[#1a73e8] text-white hover:bg-[#1b66c9]"
                        }`}
                      >
                        {invitedPeerIds[peer.clientId] ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Chamando</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3" />
                            <span>Chamar</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {SHOW_LINK_CONTROLS && (
                <div
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 ${
                    isDark ? "bg-black/40" : "bg-[#f4f4f1]"
                  }`}
                >
                  <span className="flex-1 select-text truncate font-mono text-[11px] text-[#1a73e8]">
                    {callLink || rtc.roomId}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyCallLink()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1a73e8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1b66c9]"
                  >
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copied ? "Copiado" : "Copiar"}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Painel lateral de Chat */}
        {chatOpen && (
          <aside
            className={`flex w-[290px] shrink-0 flex-col overflow-hidden rounded-2xl border ${
              isDark ? "border-white/10 bg-[#14171e] text-white" : "border-black/[0.08] bg-white text-[#0f1115]"
            }`}
          >
            <div
              className={`flex items-center justify-between border-b px-4 py-3 ${
                isDark ? "border-white/10" : "border-black/[0.07]"
              }`}
            >
              <span className="text-[13.5px] font-semibold">Chat da chamada</span>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className={`rounded-full p-1 ${
                  isDark ? "text-white/60 hover:bg-white/10 hover:text-white" : "text-black/50 hover:bg-black/5 hover:text-black"
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
              {rtc.messages.length === 0 ? (
                <p className={`pt-8 text-center text-[11.5px] ${isDark ? "text-white/45" : "text-black/45"}`}>
                  As mensagens aparecem apenas durante esta chamada.
                </p>
              ) : (
                rtc.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.isMine ? "items-end" : "items-start"}`}
                  >
                    <span className={`mb-0.5 text-[10px] ${isDark ? "text-white/50" : "text-black/50"}`}>
                      {m.isMine ? "Você" : m.authorName}
                    </span>
                    <div
                      className={`max-w-[85%] select-text rounded-2xl px-3 py-1.5 text-[12.5px] ${
                        m.isMine
                          ? "bg-[#1a73e8] text-white"
                          : isDark
                            ? "bg-white/10 text-white/90"
                            : "bg-[#f4f4f1] text-[#0f1115]"
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatInput.trim()) return;
                rtc.sendChatMessage(chatInput);
                setChatInput("");
              }}
              className={`flex items-center gap-1.5 border-t p-2.5 ${
                isDark ? "border-white/10" : "border-black/[0.07]"
              }`}
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Enviar mensagem..."
                className={`flex-1 rounded-full px-3.5 py-1.5 text-[12.5px] focus:outline-none focus:ring-1 focus:ring-[#1a73e8] ${
                  isDark
                    ? "bg-white/10 text-white placeholder:text-white/40"
                    : "bg-[#f4f4f1] text-[#0f1115] placeholder:text-black/40"
                }`}
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1a73e8] text-white disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* Barra inferior de controles estilo Google Meet */}
      <footer className="flex h-16 shrink-0 items-center justify-between gap-2 px-4">
        {/* Esquerda: Status da chamada (código/link ocultos quando SHOW_LINK_CONTROLS=false) */}
        <div className="flex min-w-0 items-center gap-2">
          {SHOW_LINK_CONTROLS ? (
            <>
              <span className={`hidden font-mono text-[12.5px] font-medium sm:inline ${isDark ? "text-white/80" : "text-black/75"}`}>
                {rtc.roomId}
              </span>
              <button
                type="button"
                onClick={() => copyCallLink()}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                  isDark
                    ? "bg-white/10 text-white/90 hover:bg-white/18"
                    : "bg-white text-[#0f1115] shadow-xs hover:bg-black/5"
                }`}
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "Link copiado!" : "Copiar link"}</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 text-[12px] font-medium">
              <span
                className={`h-2 w-2 rounded-full ${
                  rtc.remotePeers.length > 0 ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
                }`}
              />
              <span className={isDark ? "text-white/80" : "text-black/75"}>
                {rtc.remotePeers.length > 0 ? "Em chamada · 2/2" : "Aguardando..."}
              </span>
            </div>
          )}
        </div>

        {/* Centro: Controles principais (Mic, Câmera, Tela com opções, Encerrar) */}
        <div className="relative flex items-center gap-2.5">
          {screenMenuOpen && !rtc.screenOn && (
            <div
              className={`absolute bottom-14 left-1/2 z-40 w-[285px] -translate-x-1/2 space-y-3 rounded-2xl border p-3.5 text-left shadow-2xl ${
                isDark
                  ? "border-white/15 bg-[#14171e] text-white"
                  : "border-black/10 bg-white text-[#0f1115]"
              }`}
            >
              <div className="flex items-center justify-between border-b border-current/10 pb-2">
                <span className="text-[12.5px] font-semibold">Compartilhar tela</span>
                <button
                  type="button"
                  onClick={() => setScreenMenuOpen(false)}
                  className="rounded-full p-1 opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold opacity-70">Resolução</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SCREEN_RES_OPTIONS.map((opt) => {
                    const active = rtc.screenConfig.resolution === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => rtc.updateScreenConfig({ resolution: opt.id })}
                        className={`rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? "bg-[#1a73e8] text-white"
                            : isDark
                              ? "bg-white/[0.08] text-white/80 hover:bg-white/15"
                              : "bg-[#f4f4f1] text-[#0f1115] hover:bg-black/10"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold opacity-70">Taxa de quadros</span>
                <div className="flex gap-1">
                  {([60, 30] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => rtc.updateScreenConfig({ fps })}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        rtc.screenConfig.fps === fps
                          ? "bg-[#1a73e8] text-white"
                          : isDark
                            ? "bg-white/[0.08] text-white/80 hover:bg-white/15"
                            : "bg-[#f4f4f1] text-[#0f1115] hover:bg-black/10"
                      }`}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold opacity-70">Áudio da tela</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => rtc.updateScreenConfig({ withAudio: true })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      rtc.screenConfig.withAudio
                        ? "bg-[#1a73e8] text-white"
                        : isDark
                          ? "bg-white/[0.08] text-white/80 hover:bg-white/15"
                          : "bg-[#f4f4f1] text-[#0f1115] hover:bg-black/10"
                    }`}
                  >
                    Com áudio
                  </button>
                  <button
                    type="button"
                    onClick={() => rtc.updateScreenConfig({ withAudio: false })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      !rtc.screenConfig.withAudio
                        ? "bg-[#1a73e8] text-white"
                        : isDark
                          ? "bg-white/[0.08] text-white/80 hover:bg-white/15"
                          : "bg-[#f4f4f1] text-[#0f1115] hover:bg-black/10"
                    }`}
                  >
                    Sem áudio
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setScreenMenuOpen(false);
                  void rtc.startScreenShare();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1a73e8] py-2 text-[12px] font-semibold text-white hover:bg-[#1b66c9]"
              >
                <MonitorUp className="h-3.5 w-3.5" />
                <span>Compartilhar agora</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={rtc.toggleMic}
            title={rtc.micOn ? "Desativar microfone" : "Ativar microfone"}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
              rtc.micOn
                ? isDark
                  ? "bg-[#222733] text-white hover:bg-[#2d3342]"
                  : "bg-white text-[#0f1115] shadow-sm hover:bg-black/5"
                : "bg-[#ea4335] text-white hover:bg-[#d93025]"
            }`}
          >
            {rtc.micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={rtc.toggleCam}
            title={rtc.camOn ? "Desativar câmera" : "Ativar câmera"}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
              rtc.camOn
                ? isDark
                  ? "bg-[#222733] text-white hover:bg-[#2d3342]"
                  : "bg-white text-[#0f1115] shadow-sm hover:bg-black/5"
                : "bg-[#ea4335] text-white hover:bg-[#d93025]"
            }`}
          >
            {rtc.camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (rtc.screenOn) {
                rtc.stopScreenShare();
              } else {
                setSettingsOpen(false);
                setScreenMenuOpen((v) => !v);
              }
            }}
            title={
              rtc.screenOn
                ? "Parar compartilhamento de tela"
                : "Escolher resolução e áudio para apresentar tela"
            }
            className={`flex h-11 items-center gap-2 rounded-full px-4 text-[12.5px] font-semibold transition-colors ${
              rtc.screenOn || screenMenuOpen
                ? "bg-[#1a73e8] text-white hover:bg-[#1b66c9]"
                : isDark
                  ? "bg-[#222733] text-white hover:bg-[#2d3342]"
                  : "bg-white text-[#0f1115] shadow-sm hover:bg-black/5"
            }`}
          >
            <MonitorUp className="h-4 w-4" />
            <span className="hidden sm:inline">
              {rtc.screenOn ? "Parar tela" : "Apresentar tela"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleEndCall}
            title="Sair da chamada"
            className="flex h-11 w-14 items-center justify-center rounded-full bg-[#ea4335] text-white transition-colors hover:bg-[#d93025]"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>

        {/* Direita: Qualidade + Config Áudio/Vídeo + Chat */}
        <div className="relative flex items-center gap-2">
          {settingsOpen && (
            <div className="absolute bottom-14 right-0 z-40 w-[290px]">
              {renderAudioVideoSettingsPanel()}
            </div>
          )}

          <span
            className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold lg:inline-flex ${
              isDark ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-500/15 text-emerald-700"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>
              {rtc.audioSettings.voiceIsolation ? "Voz Isolada" : "Máx. Qualidade"}
            </span>
          </span>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            title="Microfone, câmera, supressão de ruído e isolamento de voz"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              settingsOpen
                ? "bg-[#1a73e8] text-white"
                : isDark
                  ? "bg-white/10 text-white/85 hover:bg-white/18"
                  : "bg-white text-[#0f1115] shadow-xs hover:bg-black/5"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setChatOpen((v) => !v);
              setUnreadCount(0);
            }}
            title="Chat da chamada"
            className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              chatOpen
                ? "bg-[#1a73e8] text-white"
                : isDark
                  ? "bg-white/10 text-white/85 hover:bg-white/18"
                  : "bg-white text-[#0f1115] shadow-xs hover:bg-black/5"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            {unreadCount > 0 && !chatOpen && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ea4335] px-1 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
