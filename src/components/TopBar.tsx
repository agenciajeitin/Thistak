"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@/lib/types";

interface TopBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onShowDesktop: () => void;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface BatteryState {
  level: number; // 0..100
  charging: boolean;
}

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

export function TopBar({ theme, onToggleTheme, onShowDesktop }: TopBarProps) {
  const [battery, setBattery] = useState<BatteryState>({
    level: 100,
    charging: false
  });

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

  return (
    <header className="os-topbar" aria-label="Barra superior do sistema">
      {/* Esquerda: logo da thistakOS® */}
      <div className="flex items-center">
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
