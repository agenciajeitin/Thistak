"use client";

import React, { useEffect, useState } from "react";
import { Maximize2, Minimize2, Moon, Sun } from "lucide-react";
import type { ThemeMode, UserProfile } from "@/lib/types";
import { WeatherGlyph, type WeatherData } from "./WeatherNotch";
import type { GlobalOnlinePeer } from "./ProfilePresenceModal";

interface TopBarProps {
  theme: ThemeMode;
  weather: WeatherData;
  weatherOpen: boolean;
  profile: UserProfile;
  onlinePeers: GlobalOnlinePeer[];
  profileOpen: boolean;
  unreadMessages?: number;
  pageActive: boolean;
  onToggleWeather: () => void;
  onToggleProfile: () => void;
  onToggleTheme: () => void;
  onShowDesktop: () => void;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface BatteryState {
  supported: boolean;
  level: number; // 0..100
  charging: boolean;
}

function getBatteryColor(level: number, charging: boolean): string {
  if (charging) return "#4ade80"; // verde estilo Print 1
  if (level <= 20) return "#f87171"; // vermelho crítico
  if (level <= 35) return "#fb923c"; // laranja atenção
  if (level <= 60) return "#facc15"; // amarelo médio
  return "rgba(255,255,255,0.92)"; // branco saudável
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
        {/* Fundo sólido arredondado estilo Print 1 */}
        <rect x="0.5" y="1" width="20" height="10" rx="4.2" fill="rgba(255,255,255,0.22)" />
        {/* Nível preenchido dentro da cápsula */}
        <g clipPath="url(#batteryPillClip)">
          <rect x="0.5" y="1" width={fillWidth} height="10" fill={fillColor} />
        </g>
        {/* Terminal arredondado direito */}
        <path d="M21.4 4.1 C22.5 4.1 22.9 4.8 22.9 6 C22.9 7.2 22.5 7.9 21.4 7.9 Z" fill={tipColor} />
        {/* Raio escuro centralizado dentro da bateria quando carregando */}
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

export function TopBar({
  theme,
  weather,
  weatherOpen,
  profile,
  onlinePeers,
  profileOpen,
  unreadMessages = 0,
  pageActive,
  onToggleWeather,
  onToggleProfile,
  onToggleTheme,
  onShowDesktop
}: TopBarProps) {
  const [battery, setBattery] = useState<BatteryState>({
    supported: false,
    level: 100,
    charging: false
  });
  const [fps, setFps] = useState<number>(60);
  const [isSystemFullscreen, setIsSystemFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const syncFs = () => {
      setIsSystemFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", syncFs);
    return () => document.removeEventListener("fullscreenchange", syncFs);
  }, []);

  const toggleSystemFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  // Medidor real de FPS (pausa 100% ao sair da tela e retoma automaticamente ao voltar)
  useEffect(() => {
    if (!pageActive) return;
    let rafId = 0;
    let frames = 0;
    let lastSample = performance.now();

    const measure = (now: number) => {
      frames += 1;
      const elapsed = now - lastSample;
      if (elapsed >= 500) {
        setFps(Math.round((frames * 1000) / elapsed));
        frames = 0;
        lastSample = now;
      }
      rafId = requestAnimationFrame(measure);
    };

    rafId = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(rafId);
  }, [pageActive]);

  // Leitura real da bateria do dispositivo via Battery Status API
  useEffect(() => {
    let mounted = true;
    let manager: BatteryManagerLike | null = null;

    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== "function") return;

    const sync = () => {
      if (!mounted || !manager) return;
      setBattery({
        supported: true,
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

  return (
    <header className="os-topbar" aria-label="Barra superior do sistema">
      {/* Esquerda: thistakOS® (clique para mostrar Área de Trabalho) + Pill limpa de FPS */}
      <div className="flex items-center gap-2.5">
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

        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold tabular-nums tracking-tight text-white/75"
          title="Taxa de quadros atual do sistema (DLSS)"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              fps >= 52 ? "bg-emerald-400" : fps >= 28 ? "bg-amber-400" : "bg-red-400"
            }`}
          />
          <span>{fps} FPS</span>
        </span>

        {process.env.NEXT_PUBLIC_THISTAK_ENV === "test" && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-300"
            title="Ambiente de Testes e Atualizações (porta 4001 · dados isolados do sistema original)"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
            <span>TESTE</span>
          </span>
        )}
      </div>

      {/* Centro livre (data e relógio ficam apenas na área de trabalho) */}
      <div aria-hidden="true" />

      {/* Direita: Online & Perfil + Clima + Tema Claro/Escuro + Bateria */}
      <div className="flex items-center gap-2 text-[12px] font-medium text-white/80">
        {/* Quem está online (você + sua amiga) & Perfil global do thistakOS® */}
        <button
          type="button"
          onClick={onToggleProfile}
          aria-expanded={profileOpen}
          title={`${profile.name}${profile.statusText ? ` · ${profile.statusEmoji ? `${profile.statusEmoji} ` : ""}${profile.statusText}` : ""} (${onlinePeers.length + 1}/2 online)`}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
            profileOpen
              ? "border-white/25 bg-white/15 text-white"
              : "border-white/10 bg-white/[0.06] text-white/85 hover:bg-white/12 hover:text-white"
          }`}
        >
          <span className="flex items-center -space-x-1">
            <span
              style={{ backgroundColor: profile.color }}
              className="flex h-4 w-4 items-center justify-center overflow-hidden rounded-full border border-[#0b0c0e] text-[8.5px] font-bold text-white"
            >
              {profile.avatarDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatarDataUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                profile.name.slice(0, 1).toUpperCase()
              )}
            </span>
            {onlinePeers.slice(0, 1).map((p) => (
              <span
                key={p.clientId}
                style={{ backgroundColor: p.color }}
                className="flex h-4 w-4 items-center justify-center overflow-hidden rounded-full border border-[#0b0c0e] text-[8.5px] font-bold text-white"
              >
                {p.avatarDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.avatarDataUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  p.name.slice(0, 1).toUpperCase()
                )}
              </span>
            ))}
          </span>
          {profile.statusEmoji && (
            <span className="text-[11px] leading-none">{profile.statusEmoji}</span>
          )}
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              profile.status === "focus"
                ? "bg-amber-400"
                : profile.status === "away"
                  ? "bg-neutral-400"
                  : "bg-emerald-400"
            }`}
          />
          <span className="tabular-nums">{onlinePeers.length > 0 ? "2/2" : "1/2"}</span>
          {unreadMessages > 0 && (
            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sky-500 px-1 text-[9.5px] font-bold text-white">
              {unreadMessages}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={toggleSystemFullscreen}
          title={isSystemFullscreen ? "Sair da tela cheia do sistema" : "Deixar sistema em tela cheia (mantendo a borda)"}
          aria-label={isSystemFullscreen ? "Sair da tela cheia" : "Tela cheia do sistema"}
          className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
            isSystemFullscreen
              ? "bg-white/15 text-white"
              : "text-white/75 hover:bg-white/10 hover:text-white"
          }`}
        >
          {isSystemFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          data-weather-trigger
          onClick={onToggleWeather}
          aria-expanded={weatherOpen}
          title={weather.city ? `${weather.city} · ${weather.label}` : weather.label}
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 transition-colors ${
            weatherOpen
              ? "bg-white/15 text-white"
              : "text-white/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <WeatherGlyph icon={weather.icon} isDay={weather.isDay} />
          <span className="tabular-nums tracking-tight">
            {weather.temperature !== null ? `${weather.temperature}°` : "--°"}
          </span>
        </button>

        {/* Alternador Light / Dark */}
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

        {/* Nível de bateria do dispositivo */}
        {battery.supported && (
          <BatteryIndicator level={battery.level} charging={battery.charging} />
        )}
      </div>
    </header>
  );
}
