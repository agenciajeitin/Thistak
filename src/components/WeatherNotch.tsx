"use client";

import React, { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Search, X } from "lucide-react";

export interface SavedWeatherLocation {
  mode: "gps" | "city";
  lat: number;
  lon: number;
  city: string;
}

export interface WeatherData {
  temperature: number | null;
  feelsLike: number | null;
  humidity: number | null;
  windSpeed: number | null;
  tempMax: number | null;
  tempMin: number | null;
  rainChance: number | null;
  icon: string;
  label: string;
  isDay: boolean;
  city: string;
  timezone: string | null;
}

const SUN_COLOR = "#f5a623";
const CLOUD_COLOR = "#cfe3ff";
const RAIN_COLOR = "#3b82f6";

/** Ícones de clima estilo duotone Bold baseados no Print 1 */
export function WeatherGlyph({
  icon,
  isDay,
  className = "h-4 w-4"
}: {
  icon: string;
  isDay: boolean;
  className?: string;
}) {
  const baseProps = {
    viewBox: "0 0 24 24",
    fill: "none",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true
  };

  switch (icon) {
    case "clear":
      return isDay ? (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="4.5" stroke={SUN_COLOR} />
          <path
            d="M12 2.5V4.8 M12 19.2V21.5 M2.5 12H4.8 M19.2 12H21.5 M5.3 5.3L6.9 6.9 M17.1 17.1L18.7 18.7 M18.7 5.3L17.1 6.9 M6.9 17.1L5.3 18.7"
            stroke={SUN_COLOR}
          />
        </svg>
      ) : (
        <svg {...baseProps}>
          <path
            d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7Z"
            stroke={CLOUD_COLOR}
          />
        </svg>
      );

    case "partly-cloudy":
      return isDay ? (
        <svg {...baseProps}>
          <path d="M15.2 6.8a3.4 3.4 0 0 1 3.5 4.8" stroke={SUN_COLOR} />
          <path
            d="M15.8 2.8V4.3 M20.2 5.2L19.1 6.3 M21.8 9.6H20.3 M11.4 5.2L12.5 6.3"
            stroke={SUN_COLOR}
          />
          <path
            d="M7.5 19h8.8a3.6 3.6 0 0 0 .4-7.2 4.8 4.8 0 0 0-9.2-1A3.7 3.7 0 0 0 7.5 19Z"
            stroke={CLOUD_COLOR}
          />
        </svg>
      ) : (
        <svg {...baseProps}>
          <path
            d="M9.6 6.2a4.6 4.6 0 0 1-4.8 4.2 4.6 4.6 0 0 1 3-6.6 3.5 3.5 0 0 0 1.8 2.4Z"
            stroke={CLOUD_COLOR}
          />
          <path
            d="M8.5 19.2h8.5a3.5 3.5 0 0 0 .4-7 4.6 4.6 0 0 0-8.8-.9 3.6 3.6 0 0 0-.1 7.9Z"
            stroke={CLOUD_COLOR}
          />
        </svg>
      );

    case "fog":
      return (
        <svg {...baseProps}>
          <path d="M3.5 8.5c2.2-1 4.3 1 6.5 0s4.3 1 6.5 0 2.5-.6 4 0" stroke={CLOUD_COLOR} />
          <path d="M3.5 12.5c2.2-1 4.3 1 6.5 0s4.3 1 6.5 0 2.5-.6 4 0" stroke={CLOUD_COLOR} />
          <path d="M3.5 16.5c2.2-1 4.3 1 6.5 0s4.3 1 6.5 0 2.5-.6 4 0" stroke={CLOUD_COLOR} />
        </svg>
      );

    case "drizzle":
      return (
        <svg {...baseProps}>
          <path
            d="M6.8 14.8h10a3.4 3.4 0 0 0 .4-6.8 4.6 4.6 0 0 0-8.9-1 3.6 3.6 0 0 0-1.5 7.8Z"
            stroke={CLOUD_COLOR}
          />
          <path d="M9.2 18.2l-.7 1.6 M14.8 18.2l-.7 1.6" stroke={RAIN_COLOR} />
        </svg>
      );

    case "rain":
      return (
        <svg {...baseProps}>
          <path
            d="M15.8 5.2c0 0-4.2 5.4-4.2 8.2a4.2 4.2 0 1 0 8.4 0c0-2.8-4.2-8.2-4.2-8.2Z"
            stroke={RAIN_COLOR}
          />
          <path
            d="M7.2 7.8c0 0-2.2 2.8-2.2 4.3a2.2 2.2 0 1 0 4.4 0c0-1.5-2.2-4.3-2.2-4.3Z"
            stroke={RAIN_COLOR}
          />
        </svg>
      );

    case "snow":
      return (
        <svg {...baseProps}>
          <path d="M12 3.5V20.5 M4.6 7.8L19.4 16.2 M19.4 7.8L4.6 16.2" stroke={CLOUD_COLOR} />
          <path d="M10.2 5.2L12 6.8L13.8 5.2 M10.2 18.8L12 17.2L13.8 18.8" stroke={CLOUD_COLOR} />
        </svg>
      );

    case "storm":
      return (
        <svg {...baseProps}>
          <path
            d="M6.5 16.5H8.5 M15.8 16.5h1.5a3.5 3.5 0 0 0 .4-7 4.7 4.7 0 0 0-9.1-1 3.7 3.7 0 0 0-2.1 8Z"
            stroke={CLOUD_COLOR}
          />
          <path d="M13 11.2L10.3 15.8h2.6l-1.2 4.4 3.5-5.2h-2.5l1.3-3.8Z" fill={SUN_COLOR} stroke="none" />
        </svg>
      );

    case "cloudy":
    default:
      return (
        <svg {...baseProps}>
          <path
            d="M7 18h10.2a3.7 3.7 0 0 0 .4-7.4 5 5 0 0 0-9.6-1A3.9 3.9 0 0 0 7 18Z"
            stroke={CLOUD_COLOR}
          />
        </svg>
      );
  }
}

interface WeatherNotchProps {
  open: boolean;
  weather: WeatherData;
  onClose: () => void;
  onRequestGps?: () => void;
  onSelectLocation?: (loc: SavedWeatherLocation) => void;
  gpsLoading?: boolean;
  gpsError?: string | null;
}

export function WeatherNotch({
  open,
  weather,
  onClose,
  onRequestGps,
  onSelectLocation,
  gpsLoading = false,
  gpsError = null
}: WeatherNotchProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<
    Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>
  >([]);

  useEffect(() => {
    if (!open) {
      setPickerOpen(false);
      return;
    }

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (ref.current?.contains(target)) return;
      if (target.closest("[data-weather-trigger]")) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pickerOpen) setPickerOpen(false);
        else onClose();
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, pickerOpen]);

  useEffect(() => {
    const q = cityQuery.trim();
    if (!pickerOpen || q.length < 2) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/weather?search=${encodeURIComponent(q)}`, {
          cache: "no-store"
        });
        if (res.ok) {
          const data = (await res.json()) as {
            results?: Array<{
              name: string;
              admin1?: string;
              country?: string;
              latitude: number;
              longitude: number;
            }>;
          };
          setResults(Array.isArray(data.results) ? data.results : []);
        }
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [cityQuery, pickerOpen]);

  return (
    <div
      ref={ref}
      aria-hidden={!open}
      className={`top-weather-notch-anchor ${open ? "is-open" : ""}`}
    >
      <div className="top-weather-notch">
        {/* Curva côncava superior esquerda */}
        <svg
          className="top-notch-fillet top-notch-fillet--left"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path d="M24 24 V0 H0 A24 24 0 0 1 24 24 Z" fill="#0b0c0e" />
        </svg>

        {/* Conteúdo puramente informativo com entrada escalonada após o líquido abrir */}
        <div className="top-weather-content">
          <span className="weather-item weather-item--1 font-semibold tabular-nums text-white/95">
            {weather.temperature !== null ? `${weather.temperature}°` : "--°"}
          </span>

          <span className="weather-item weather-item--2 font-medium text-white/85">
            {weather.label}
          </span>

          <span className="weather-item weather-item--3 inline-flex items-center">
            <WeatherGlyph
              icon={weather.icon}
              isDay={weather.isDay}
              className="h-4 w-4 text-white/90"
            />
          </span>

          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            title="Alterar sua cidade ou usar GPS"
            className="weather-item weather-item--4 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-white/75 transition-colors hover:bg-white/15 hover:text-white"
          >
            <MapPin className="h-3 w-3 opacity-80" />
            <span>{weather.city || "Local"}</span>
          </button>
        </div>

        {/* Curva côncava superior direita */}
        <svg
          className="top-notch-fillet top-notch-fillet--right"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path d="M0 24 V0 H24 A24 24 0 0 0 0 24 Z" fill="#0b0c0e" />
        </svg>
      </div>

      {/* Seletor individual de localização (GPS + busca de cidade) */}
      {open && pickerOpen && (
        <div className="mt-2 w-[300px] rounded-2xl border border-white/15 bg-[#12141a]/95 p-3 text-white shadow-2xl backdrop-blur-xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-white/90">
              Sua localização (individual)
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="rounded-md p-0.5 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {onRequestGps && (
            <button
              type="button"
              disabled={gpsLoading}
              onClick={() => {
                onRequestGps();
                setPickerOpen(false);
              }}
              className="mb-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--user-accent,#0a84ff)] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              <span>{gpsLoading ? "Obtendo localização..." : "Usar minha localização (GPS)"}</span>
            </button>
          )}

          {gpsError && (
            <p className="mb-2 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[10.5px] text-amber-300">
              {gpsError}
            </p>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              autoFocus
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Buscar cidade (ex: João Pessoa)..."
              className="w-full rounded-xl border border-white/15 bg-white/[0.06] py-1.5 pl-8 pr-3 text-[12px] text-white placeholder:text-white/40 outline-none focus:border-white/35"
            />
          </div>

          {searching && (
            <div className="mt-2 px-1 text-[11px] text-white/50">Buscando cidades...</div>
          )}

          {results.length > 0 && (
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {results.map((r, idx) => (
                <button
                  key={`${r.name}-${r.latitude}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectLocation?.({
                      mode: "city",
                      lat: r.latitude,
                      lon: r.longitude,
                      city: r.name
                    });
                    setCityQuery("");
                    setPickerOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11.5px] transition-colors hover:bg-white/10"
                >
                  <span className="font-medium text-white">{r.name}</span>
                  <span className="truncate pl-2 text-[10.5px] text-white/50">
                    {[r.admin1, r.country].filter(Boolean).join(", ")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
