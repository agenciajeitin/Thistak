"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@/lib/types";

interface TopBarProps {
  theme: ThemeMode;
  pageActive: boolean;
  onToggleTheme: () => void;
  onShowDesktop: () => void;
}

type VersionSyncStatus = "pending" | "updated" | "synced";

interface VersionStatusData {
  version: string;
  status: VersionSyncStatus;
  dirtyFiles: number;
  commitsAhead: number;
  releasedAt: number | null;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface BatteryState {
  level: number; // 0..100
  charging: boolean;
}

const STATUS_STYLE: Record<
  VersionSyncStatus,
  {
    pill: string;
    ping: string;
    dot: string;
    label: string;
    description: string;
  }
> = {
  pending: {
    pill: "border-amber-400/35 bg-amber-500/15 text-amber-300 hover:bg-amber-500/22",
    ping: "bg-amber-400",
    dot: "bg-amber-400",
    label: "Não subiu ainda",
    description: "Existem alterações neste teste que ainda não foram liberadas no sistema original."
  },
  updated: {
    pill: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/22",
    ping: "bg-emerald-400",
    dot: "bg-emerald-400",
    label: "Atualizado",
    description: "Versão liberada no sistema original e 100% sincronizada."
  },
  synced: {
    pill: "border-sky-400/35 bg-sky-500/15 text-sky-300 hover:bg-sky-500/22",
    ping: "bg-sky-400",
    dot: "bg-sky-400",
    label: "Sem alterações",
    description: "Sistema já atualizado e sem nenhuma edição nova desde a última liberação."
  }
};

function getBatteryColor(level: number, charging: boolean): string {
  if (charging) return "#4ade80";
  if (level <= 20) return "#f87171";
  if (level <= 35) return "#fb923c";
  if (level <= 60) return "#facc15";
  return "rgba(255,255,255,0.92)";
}

function BatteryIndicator({ level, charging }: { level: number; charging: boolean }) {
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  const fillWidth = (clamped / 100) * 20;
  const fillColor = getBatteryColor(clamped, charging);
  const isCritical = clamped <= 20 && !charging;
  const tipColor = clamped >= 95 ? fillColor : "rgba(255,255,255,0.28)";

  return (
    <div
      className={`inline-flex items-center rounded-md px-1 py-0.5 ${isCritical ? "animate-pulse" : ""}`}
      title={`Bateria: ${clamped}%${charging ? " (Carregando)" : ""}`}
      aria-label={`Bateria ${clamped}%${charging ? ", carregando" : ""}`}
    >
      <svg width="24" height="12" viewBox="0 0 24 12" fill="none" aria-hidden="true">
        <defs>
          <clipPath id="batteryPillClip">
            <rect x="0.5" y="1" width="20" height="10" rx="4.2" />
          </clipPath>
        </defs>
        <rect x="0.5" y="1" width="20" height="10" rx="4.2" fill="rgba(255,255,255,0.22)" />
        <g clipPath="url(#batteryPillClip)">
          <rect x="0.5" y="1" width={fillWidth} height="10" fill={fillColor} />
        </g>
        <path
          d="M21.4 4.1 C22.5 4.1 22.9 4.8 22.9 6 C22.9 7.2 22.5 7.9 21.4 7.9 Z"
          fill={tipColor}
        />
        {charging && (
          <path
            d="M11.1 2.4 L8.1 6.4 H10.2 L9.5 9.6 L12.9 5.5 H10.8 L11.1 2.4 Z"
            fill="#0b0c0e"
          />
        )}
      </svg>
    </div>
  );
}

export function TopBar({ theme, pageActive, onToggleTheme, onShowDesktop }: TopBarProps) {
  const [battery, setBattery] = useState<BatteryState>({
    level: 100,
    charging: false
  });
  const [isTestEnv, setIsTestEnv] = useState<boolean>(
    process.env.NEXT_PUBLIC_THISTAK_ENV === "test"
  );
  const [versionInfo, setVersionInfo] = useState<VersionStatusData>({
    version: "v1.0.0",
    status: "synced",
    dirtyFiles: 0,
    commitsAhead: 0,
    releasedAt: null
  });
  const [pillOpen, setPillOpen] = useState(false);
  const pillContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (
      process.env.NEXT_PUBLIC_THISTAK_ENV === "test" ||
      (typeof window !== "undefined" && window.location.port === "4001")
    ) {
      setIsTestEnv(true);
    }
  }, []);

  const fetchVersionStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/version-status", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<VersionStatusData> & { ok?: boolean };
      if (!data.ok) return;
      setVersionInfo({
        version: typeof data.version === "string" && data.version ? data.version : "v1.0.0",
        status:
          data.status === "pending" || data.status === "updated" || data.status === "synced"
            ? data.status
            : "synced",
        dirtyFiles: typeof data.dirtyFiles === "number" ? data.dirtyFiles : 0,
        commitsAhead: typeof data.commitsAhead === "number" ? data.commitsAhead : 0,
        releasedAt: typeof data.releasedAt === "number" ? data.releasedAt : null
      });
    } catch {
      // ignora falha momentânea
    }
  }, []);

  useEffect(() => {
    if (!isTestEnv || !pageActive) return;
    void fetchVersionStatus();
    const timer = window.setInterval(() => {
      void fetchVersionStatus();
    }, 3000);
    const onFocus = () => void fetchVersionStatus();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchVersionStatus, isTestEnv, pageActive]);

  useEffect(() => {
    if (!pillOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (pillContainerRef.current && !pillContainerRef.current.contains(e.target as Node)) {
        setPillOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPillOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pillOpen]);

  const handleAcknowledgeRelease = async () => {
    try {
      await fetch("/api/version-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ack" })
      });
      await fetchVersionStatus();
    } catch {
      // ignora
    }
  };

  // Leitura real da bateria do dispositivo via Battery Status API (com fallback limpo em 100%)
  useEffect(() => {
    let mounted = true;
    let manager: BatteryManagerLike | null = null;

    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== "function") return;

    const sync = () => {
      if (!mounted || !manager) return;
      setBattery({
        level: Math.round(manager.level * 100),
        charging: manager.charging
      });
    };

    nav
      .getBattery()
      .then((bat) => {
        if (!mounted) return;
        manager = bat;
        sync();
        bat.addEventListener("levelchange", sync);
        bat.addEventListener("chargingchange", sync);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (manager) {
        manager.removeEventListener("levelchange", sync);
        manager.removeEventListener("chargingchange", sync);
      }
    };
  }, []);

  const st = STATUS_STYLE[versionInfo.status];

  return (
    <header className="os-topbar" aria-label="Barra superior do sistema">
      {/* Esquerda: logo da thistakOS® + pill de versão/status no ambiente de testes */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-os-brand="true"
          onClick={onShowDesktop}
          title="Mostrar Área de Trabalho"
          aria-label="thistakOS — Mostrar Área de Trabalho"
          className="rounded-md px-1 py-0.5 text-[12.5px] font-semibold tracking-[-0.02em] text-white/90 transition-colors hover:bg-white/10 hover:text-white active:scale-[0.98]"
        >
          thistakOS<sup className="ml-[1px] text-[8px] font-medium text-white/60">®</sup>
        </button>

        {isTestEnv && (
          <div ref={pillContainerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setPillOpen((v) => !v);
                void fetchVersionStatus();
              }}
              aria-expanded={pillOpen}
              title={`Ambiente de Teste · ${versionInfo.version} · ${st.label}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-tight tabular-nums transition-colors ${st.pill}`}
            >
              <span className="relative flex h-2 w-2 items-center justify-center">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${st.ping}`}
                />
                <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${st.dot}`} />
              </span>
              <span>TESTE</span>
              <span className="opacity-55">·</span>
              <span>{versionInfo.version}</span>
            </button>

            {pillOpen && (
              <div className="app-content-area absolute left-0 top-[calc(100%+8px)] z-[110] w-[268px] rounded-2xl border border-white/12 bg-[#12141a] p-3.5 text-left text-white shadow-2xl">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-tight text-white/95">
                    Versão {versionInfo.version}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.pill}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    <span>{st.label}</span>
                  </span>
                </div>

                <p className="mb-3 text-[11px] leading-relaxed text-white/65">{st.description}</p>

                {versionInfo.status === "pending" && (
                  <div className="mb-3 rounded-xl border border-amber-400/20 bg-amber-500/10 px-2.5 py-2 text-[10.5px] text-amber-200/95">
                    <div className="font-semibold">
                      {versionInfo.dirtyFiles > 0 && (
                        <span>
                          {versionInfo.dirtyFiles}{" "}
                          {versionInfo.dirtyFiles === 1 ? "arquivo editado" : "arquivos editados"}
                        </span>
                      )}
                      {versionInfo.dirtyFiles > 0 && versionInfo.commitsAhead > 0 && " · "}
                      {versionInfo.commitsAhead > 0 && (
                        <span>
                          {versionInfo.commitsAhead}{" "}
                          {versionInfo.commitsAhead === 1 ? "commit pendente" : "commits pendentes"}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[10px] text-amber-200/70">
                      Original segue intacto no Tailscale (:4000). Use <code>npm run release</code>{" "}
                      quando quiser liberar.
                    </div>
                  </div>
                )}

                {versionInfo.status === "updated" && (
                  <button
                    type="button"
                    onClick={() => void handleAcknowledgeRelease()}
                    className="mb-3 w-full rounded-xl border border-emerald-400/25 bg-emerald-500/15 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
                  >
                    Marcar como visto (ficar azul)
                  </button>
                )}

                <div className="space-y-1.5 border-t border-white/10 pt-2.5 text-[10px] text-white/60">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    <span>Amarelo — Alterações ainda não subiram</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span>Verde — Atualizado no sistema original</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    <span>Azul — Em dia e sem alterações</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Centro livre */}
      <div aria-hidden="true" />

      {/* Direita: Light / Dark + Bateria */}
      <div className="flex items-center gap-2 text-[12px] font-medium text-white/80">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"}
          title={theme === "dark" ? "Modo claro" : "Modo escuro"}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-white/75 transition-colors hover:bg-white/10 hover:text-white"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>

        <BatteryIndicator level={battery.level} charging={battery.charging} />
      </div>
    </header>
  );
}
