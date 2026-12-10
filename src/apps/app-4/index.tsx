"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Compass,
  Droplets,
  MapPin,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Sun,
  Wind,
  X
} from "lucide-react";
import type { AppRuntimeContext } from "@/lib/types";
import { usePageActive } from "@/lib/use-page-active";
import { WeatherGlyph } from "@/components/WeatherNotch";
import {
  FEATURED_HUBS,
  WORLD_CONTINENTS,
  getSeasonForLatitude,
  getSubsolarPoint,
  type LonLat
} from "./world-land";
import { CreativeDirectorPanel } from "./CreativeDirectorPanel";

interface SearchResultItem {
  id: string;
  name: string;
  state: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number;
  lon: number;
  timezone: string | null;
}

interface PlaceDetails {
  lat: number;
  lon: number;
  city: string | null;
  state: string | null;
  country: string | null;
  countryCode: string | null;
  oceanName: string | null;
  timezone: string | null;
  utcOffsetSeconds: number | null;
  weather: {
    temperature: number | null;
    feelsLike: number | null;
    humidity: number | null;
    windSpeed: number | null;
    tempMax: number | null;
    tempMin: number | null;
    isDay: boolean;
    icon: string;
    label: string;
  };
}

interface PinnedPlace {
  id: string;
  name: string;
  country: string | null;
  lat: number;
  lon: number;
  timezone: string | null;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function formatCoords(lat: number, lon: number): string {
  const latDir = lat >= 0 ? "N" : "S";
  const lonDir = lon >= 0 ? "L" : "O";
  return `${Math.abs(lat).toFixed(2)}° ${latDir} · ${Math.abs(lon).toFixed(2)}° ${lonDir}`;
}

function getTimezoneOffsetMinutes(timeZone: string, date: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }).formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
    const utcFromZone = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
      get("second")
    );
    const utcNow = Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds()
    );
    return Math.round((utcFromZone - utcNow) / 60000);
  } catch {
    return null;
  }
}

function formatTimeDifference(
  targetTz: string | null,
  utcOffsetSeconds: number | null,
  lon: number,
  now: Date
): { label: string; detail: string } {
  const localOffsetMin = -now.getTimezoneOffset();
  let targetOffsetMin: number | null = null;

  if (targetTz) {
    targetOffsetMin = getTimezoneOffsetMinutes(targetTz, now);
  }
  if (targetOffsetMin === null && typeof utcOffsetSeconds === "number") {
    targetOffsetMin = Math.round(utcOffsetSeconds / 60);
  }
  if (targetOffsetMin === null) {
    // Fallback solar aproximado pela longitude
    targetOffsetMin = Math.round(lon / 15) * 60;
  }

  const diffMin = targetOffsetMin - localOffsetMin;
  if (Math.abs(diffMin) < 1) {
    return { label: "0h", detail: "Mesmo fuso que você" };
  }

  const sign = diffMin > 0 ? "+" : "-";
  const absMin = Math.abs(diffMin);
  const h = Math.floor(absMin / 60);
  const m = absMin % 60;
  const formatted = m > 0 ? `${sign}${h}h${String(m).padStart(2, "0")}` : `${sign}${h}h`;
  const detail = diffMin > 0 ? `${formatted.slice(1)} à frente de você` : `${formatted.slice(1)} atrás de você`;
  return { label: formatted, detail };
}

function formatPlaceClock(timeZone: string | null, utcOffsetSeconds: number | null, lon: number, now: Date): {
  time: string;
  seconds: string;
  weekday: string;
  dateStr: string;
} {
  if (timeZone) {
    try {
      const timeParts = new Intl.DateTimeFormat("pt-BR", {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).formatToParts(now);
      const hh = timeParts.find((p) => p.type === "hour")?.value ?? "00";
      const mm = timeParts.find((p) => p.type === "minute")?.value ?? "00";
      const ss = timeParts.find((p) => p.type === "second")?.value ?? "00";

      const weekdayRaw = new Intl.DateTimeFormat("pt-BR", {
        timeZone,
        weekday: "long"
      }).format(now);
      const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
      const dateStr = new Intl.DateTimeFormat("pt-BR", {
        timeZone,
        day: "2-digit",
        month: "short",
        year: "numeric"
      }).format(now);

      return { time: `${hh}:${mm}`, seconds: ss, weekday, dateStr };
    } catch {
      // fallback abaixo
    }
  }

  const offsetMs =
    typeof utcOffsetSeconds === "number"
      ? utcOffsetSeconds * 1000
      : Math.round(lon / 15) * 3600 * 1000;
  const shifted = new Date(now.getTime() + offsetMs);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  const ss = String(shifted.getUTCSeconds()).padStart(2, "0");
  const weekdayRaw = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long"
  }).format(shifted);
  const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
  const dateStr = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(shifted);

  return { time: `${hh}:${mm}`, seconds: ss, weekday, dateStr };
}

/** Projeção ortográfica direta: retorna [x, y, zVisible] */
function projectOrtho(
  lonDeg: number,
  latDeg: number,
  cLonDeg: number,
  cLatDeg: number,
  radius: number,
  cx: number,
  cy: number
): [number, number, number] {
  const lam = lonDeg * DEG2RAD;
  const phi = latDeg * DEG2RAD;
  const lam0 = cLonDeg * DEG2RAD;
  const phi0 = cLatDeg * DEG2RAD;

  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const cosPhi0 = Math.cos(phi0);
  const sinPhi0 = Math.sin(phi0);
  const dLam = lam - lam0;
  const cosDLam = Math.cos(dLam);

  const cosC = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosDLam;
  const x = cx + radius * cosPhi * Math.sin(dLam);
  const y = cy - radius * (cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosDLam);
  return [x, y, cosC];
}

/** Projeção ortográfica inversa: tela (px, py) -> { lat, lon } ou null se fora da esfera */
function unprojectOrtho(
  px: number,
  py: number,
  cLonDeg: number,
  cLatDeg: number,
  radius: number,
  cx: number,
  cy: number
): { lat: number; lon: number } | null {
  const dx = (px - cx) / radius;
  const dy = -(py - cy) / radius;
  const rho = Math.hypot(dx, dy);
  if (rho > 1) return null;

  if (rho < 1e-6) {
    return { lat: cLatDeg, lon: cLonDeg };
  }

  const c = Math.asin(Math.min(1, rho));
  const sinC = Math.sin(c);
  const cosC = Math.cos(c);
  const phi0 = cLatDeg * DEG2RAD;
  const lam0 = cLonDeg * DEG2RAD;

  const phi = Math.asin(cosC * Math.sin(phi0) + (dy * sinC * Math.cos(phi0)) / rho);
  const lam =
    lam0 +
    Math.atan2(
      dx * sinC,
      rho * Math.cos(phi0) * cosC - dy * Math.sin(phi0) * sinC
    );

  let lon = lam * RAD2DEG;
  while (lon > 180) lon -= 360;
  while (lon < -180) lon += 360;
  const lat = phi * RAD2DEG;
  return { lat, lon };
}

export function App4({ theme, state, setState }: AppRuntimeContext) {
  const isDark = theme === "dark";
  const pageActive = usePageActive();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Estado da câmera do globo em refs para 60fps sem re-render do React
  const camRef = useRef({
    lon: -38,
    lat: 12,
    zoom: 1,
    targetLon: null as number | null,
    targetLat: null as number | null,
    vx: 0,
    vy: 0,
    dragging: false,
    movedDist: 0,
    lastX: 0,
    lastY: 0
  });

  const [now, setNow] = useState<Date>(() => new Date());
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<"overview" | "creative">("creative");
  const [searching, setSearching] = useState(false);

  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lon: number }>({
    lat: -23.5505,
    lon: -46.6333
  });
  const [place, setPlace] = useState<PlaceDetails | null>(null);
  const [loadingPlace, setLoadingPlace] = useState(false);

  const savedPins = useMemo<PinnedPlace[]>(() => {
    const raw = state.pinnedPlaces;
    if (Array.isArray(raw)) return raw as PinnedPlace[];
    return [
      {
        id: "sp",
        name: "São Paulo",
        country: "Brasil",
        lat: -23.5505,
        lon: -46.6333,
        timezone: "America/Sao_Paulo"
      },
      {
        id: "tyo",
        name: "Tóquio",
        country: "Japão",
        lat: 35.6762,
        lon: 139.6503,
        timezone: "Asia/Tokyo"
      },
      {
        id: "ldn",
        name: "Londres",
        country: "Reino Unido",
        lat: 51.5074,
        lon: -0.1278,
        timezone: "Europe/London"
      }
    ];
  }, [state.pinnedPlaces]);

  // Relógio ao vivo (pausa automaticamente ao sair da aba)
  useEffect(() => {
    if (!pageActive) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [pageActive]);

  const fetchPlaceDetails = useCallback(async (lat: number, lon: number) => {
    setSelectedCoords({ lat, lon });
    setLoadingPlace(true);
    try {
      const res = await fetch(
        `/api/globe-place?lat=${encodeURIComponent(lat.toFixed(4))}&lon=${encodeURIComponent(
          lon.toFixed(4)
        )}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as PlaceDetails;
        setPlace(data);
      }
    } catch {
      // mantém último estado
    } finally {
      setLoadingPlace(false);
    }
  }, []);

  // Carrega São Paulo (ou ponto inicial) no primeiro mount
  useEffect(() => {
    void fetchPlaceDetails(-23.5505, -46.6333);
  }, [fetchPlaceDetails]);

  const flyTo = useCallback((lat: number, lon: number) => {
    camRef.current.targetLat = Math.max(-80, Math.min(80, lat));
    camRef.current.targetLon = lon;
    camRef.current.vx = 0;
    camRef.current.vy = 0;
  }, []);

  // Busca por país, estado ou cidade (debounced)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/globe-place?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResultItem[] };
          setSearchResults(Array.isArray(data.results) ? data.results : []);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Render loop do Globo Astronômico (Canvas HiDPI 60fps, pausa ao sair da tela)
  useEffect(() => {
    if (!pageActive) return;
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(200, Math.floor(rect.width));
        const h = Math.max(200, Math.floor(rect.height));

        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
        }

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const cam = camRef.current;

          // Fly-to suave ou inércia / rotação lenta contemplativa
          if (cam.targetLon !== null && cam.targetLat !== null) {
            let dLon = cam.targetLon - cam.lon;
            while (dLon > 180) dLon -= 360;
            while (dLon < -180) dLon += 360;
            const dLat = cam.targetLat - cam.lat;
            cam.lon += dLon * 0.12;
            cam.lat += dLat * 0.12;
            if (Math.abs(dLon) < 0.08 && Math.abs(dLat) < 0.08) {
              cam.lon = cam.targetLon;
              cam.lat = cam.targetLat;
              cam.targetLon = null;
              cam.targetLat = null;
            }
          } else if (!cam.dragging) {
            if (Math.abs(cam.vx) > 0.01 || Math.abs(cam.vy) > 0.01) {
              cam.lon -= cam.vx;
              cam.lat = Math.max(-80, Math.min(80, cam.lat + cam.vy));
              cam.vx *= 0.93;
              cam.vy *= 0.93;
            }
          }

          while (cam.lon > 180) cam.lon -= 360;
          while (cam.lon < -180) cam.lon += 360;

          ctx.clearRect(0, 0, w, h);

          // Centraliza o globo deslocado levemente à esquerda quando em telas largas para equilibrar com o card à direita
          const cx = w > 760 ? w * 0.37 : w * 0.5;
          const cy = h * 0.51;
          const baseRadius = Math.min(w * (w > 760 ? 0.33 : 0.4), h * 0.39);
          const radius = baseRadius * cam.zoom;

          // Paleta científica / app de constelação (Dark vs Light)
          const ink = isDark ? "226, 234, 248" : "15, 23, 42";
          const accent = "56, 189, 248";

          // 1. Halo atmosférico sutil + anel astrolábio externo (graus 0-360°)
          const halo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.18);
          halo.addColorStop(0, `rgba(${accent}, ${isDark ? 0.08 : 0.06})`);
          halo.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2);
          ctx.fill();

          // Anel graduado externo estilo instrumento astronômico
          const dialR = radius + 16;
          ctx.strokeStyle = `rgba(${ink}, ${isDark ? 0.14 : 0.12})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
          ctx.stroke();

          for (let deg = 0; deg < 360; deg += 5) {
            const rad = deg * DEG2RAD;
            const major = deg % 30 === 0;
            const mid = deg % 15 === 0;
            const len = major ? 7 : mid ? 4.5 : 2;
            ctx.strokeStyle = `rgba(${ink}, ${major ? 0.36 : 0.14})`;
            ctx.lineWidth = major ? 1 : 0.6;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(rad) * (dialR - len), cy + Math.sin(rad) * (dialR - len));
            ctx.lineTo(cx + Math.cos(rad) * dialR, cy + Math.sin(rad) * dialR);
            ctx.stroke();
          }

          // Marcadores cardinais discretos (N / L / S / O)
          ctx.font = "500 9px var(--font-mono), monospace";
          ctx.fillStyle = `rgba(${ink}, 0.45)`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("N · 0°", cx, cy - dialR - 11);
          ctx.fillText("S · 180°", cx, cy + dialR + 11);
          ctx.fillText("L · 90°", cx + dialR + 18, cy);
          ctx.fillText("O · 270°", cx - dialR - 18, cy);

          // 2. Esfera base do globo (oceano / fundo cartográfico)
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.clip();

          const sphereGrad = ctx.createRadialGradient(
            cx - radius * 0.28,
            cy - radius * 0.28,
            radius * 0.1,
            cx,
            cy,
            radius
          );
          if (isDark) {
            sphereGrad.addColorStop(0, "#101829");
            sphereGrad.addColorStop(0.7, "#090d18");
            sphereGrad.addColorStop(1, "#04060c");
          } else {
            sphereGrad.addColorStop(0, "#ffffff");
            sphereGrad.addColorStop(0.75, "#eef3f9");
            sphereGrad.addColorStop(1, "#dde6f2");
          }
          ctx.fillStyle = sphereGrad;
          ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

          // 3. Grade celeste / cartográfica (Meridianos e Paralelos a cada 15°)
          for (let lon = -180; lon < 180; lon += 15) {
            ctx.beginPath();
            let started = false;
            for (let lat = -85; lat <= 85; lat += 4) {
              const [px, py, z] = projectOrtho(lon, lat, cam.lon, cam.lat, radius, cx, cy);
              if (z >= 0) {
                if (!started) {
                  ctx.moveTo(px, py);
                  started = true;
                } else {
                  ctx.lineTo(px, py);
                }
              } else {
                started = false;
              }
            }
            ctx.strokeStyle =
              lon === 0
                ? `rgba(${accent}, ${isDark ? 0.24 : 0.26})`
                : `rgba(${ink}, ${isDark ? 0.08 : 0.08})`;
            ctx.lineWidth = lon === 0 ? 0.9 : 0.55;
            ctx.stroke();
          }

          for (let lat = -75; lat <= 75; lat += 15) {
            ctx.beginPath();
            let started = false;
            for (let lon = -180; lon <= 180; lon += 4) {
              const [px, py, z] = projectOrtho(lon, lat, cam.lon, cam.lat, radius, cx, cy);
              if (z >= 0) {
                if (!started) {
                  ctx.moveTo(px, py);
                  started = true;
                } else {
                  ctx.lineTo(px, py);
                }
              } else {
                started = false;
              }
            }
            const isEquator = lat === 0;
            ctx.strokeStyle = isEquator
              ? `rgba(${accent}, ${isDark ? 0.28 : 0.3})`
              : `rgba(${ink}, ${isDark ? 0.08 : 0.08})`;
            ctx.lineWidth = isEquator ? 0.9 : 0.55;
            ctx.stroke();
          }

          // 4. Continentes e Ilhas (preenchimento sutil + linha vetorial nítida)
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          for (const poly of WORLD_CONTINENTS) {
            ctx.beginPath();
            let started = false;
            let visiblePts = 0;

            for (let i = 0; i < poly.length; i++) {
              const [lon, lat] = poly[i];
              const [px, py, z] = projectOrtho(lon, lat, cam.lon, cam.lat, radius, cx, cy);
              if (z >= -0.02) {
                visiblePts++;
                // Clampa levemente na borda do horizonte para evitar cortes bruscos
                let vx = px;
                let vy = py;
                if (z < 0) {
                  const dx = px - cx;
                  const dy = py - cy;
                  const d = Math.hypot(dx, dy) || 1;
                  vx = cx + (dx / d) * radius;
                  vy = cy + (dy / d) * radius;
                }
                if (!started) {
                  ctx.moveTo(vx, vy);
                  started = true;
                } else {
                  ctx.lineTo(vx, vy);
                }
              } else {
                started = false;
              }
            }

            if (visiblePts > 1) {
              ctx.fillStyle = isDark ? "rgba(148, 175, 215, 0.11)" : "rgba(15, 23, 42, 0.075)";
              ctx.fill();
              ctx.strokeStyle = isDark ? "rgba(226, 236, 250, 0.48)" : "rgba(15, 23, 42, 0.45)";
              ctx.lineWidth = 0.95;
              ctx.stroke();
            }
          }

          // 5. Terminador Solar ao vivo (curva sutil Dia / Noite sobre o globo)
          const subsolar = getSubsolarPoint(new Date());
          const subLam = subsolar.lon * DEG2RAD;
          const subPhi = subsolar.lat * DEG2RAD;
          const sunX = Math.cos(subPhi) * Math.sin(subLam);
          const sunY = Math.sin(subPhi);
          const sunZ = Math.cos(subPhi) * Math.cos(subLam);

          // Desenha sombra suave no hemisfério noturno usando amostragem angular
          const nightStep = 6;
          for (let sy = -radius; sy <= radius; sy += nightStep) {
            for (let sx = -radius; sx <= radius; sx += nightStep) {
              if (sx * sx + sy * sy > radius * radius) continue;
              const coord = unprojectOrtho(cx + sx, cy + sy, cam.lon, cam.lat, radius, cx, cy);
              if (!coord) continue;
              const pPhi = coord.lat * DEG2RAD;
              const pLam = coord.lon * DEG2RAD;
              const px3 = Math.cos(pPhi) * Math.sin(pLam);
              const py3 = Math.sin(pPhi);
              const pz3 = Math.cos(pPhi) * Math.cos(pLam);
              const dot = px3 * sunX + py3 * sunY + pz3 * sunZ;
              if (dot < 0.06) {
                const alpha = Math.min(0.32, Math.max(0, (0.06 - dot) * 0.65));
                ctx.fillStyle = isDark
                  ? `rgba(2, 4, 10, ${alpha})`
                  : `rgba(15, 23, 42, ${alpha * 0.45})`;
                ctx.fillRect(cx + sx, cy + sy, nightStep, nightStep);
              }
            }
          }

          // 6. Nós de referência estilo constelação (Hubs) + Lugares fixados
          const allNodes: Array<{ name: string; lat: number; lon: number; pinned?: boolean }> = [
            ...FEATURED_HUBS.map((h) => ({ name: h.name, lat: h.lat, lon: h.lon })),
            ...savedPins.map((p) => ({ name: p.name, lat: p.lat, lon: p.lon, pinned: true }))
          ];

          for (const node of allNodes) {
            const [px, py, z] = projectOrtho(node.lon, node.lat, cam.lon, cam.lat, radius, cx, cy);
            if (z <= 0.05) continue;
            ctx.fillStyle = node.pinned
              ? "#fbbf24"
              : isDark
              ? "rgba(226, 236, 250, 0.72)"
              : "rgba(15, 23, 42, 0.62)";
            ctx.beginPath();
            ctx.arc(px, py, node.pinned ? 3 : 2, 0, Math.PI * 2);
            ctx.fill();
          }

          // 7. Retícula astronômica do ponto selecionado
          const [selX, selY, selZ] = projectOrtho(
            selectedCoords.lon,
            selectedCoords.lat,
            cam.lon,
            cam.lat,
            radius,
            cx,
            cy
          );
          if (selZ >= 0) {
            // Anel pulsante
            const pulse = (Math.sin(performance.now() * 0.004) + 1) * 0.5;
            ctx.strokeStyle = `rgba(${accent}, ${0.35 + pulse * 0.4})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(selX, selY, 10 + pulse * 5, 0, Math.PI * 2);
            ctx.stroke();

            // Cruz de mira fina
            ctx.strokeStyle = `rgba(${accent}, 0.85)`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(selX - 16, selY);
            ctx.lineTo(selX - 6, selY);
            ctx.moveTo(selX + 6, selY);
            ctx.lineTo(selX + 16, selY);
            ctx.moveTo(selX, selY - 16);
            ctx.lineTo(selX, selY - 6);
            ctx.moveTo(selX, selY + 6);
            ctx.lineTo(selX, selY + 16);
            ctx.stroke();

            // Ponto central
            ctx.fillStyle = "#38bdf8";
            ctx.beginPath();
            ctx.arc(selX, selY, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();

          // Borda nítida da esfera
          ctx.strokeStyle = `rgba(${ink}, ${isDark ? 0.28 : 0.25})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isDark, pageActive, savedPins, selectedCoords]);

  // Handlers de interação no Globo (arrastar, girar, clicar e zoom)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cam = camRef.current;
    cam.dragging = true;
    cam.movedDist = 0;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.targetLon = null;
    cam.targetLat = null;
    cam.vx = 0;
    cam.vy = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cam = camRef.current;
    if (!cam.dragging) return;
    const dx = e.clientX - cam.lastX;
    const dy = e.clientY - cam.lastY;
    cam.movedDist += Math.hypot(dx, dy);
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;

    const sens = 0.28 / cam.zoom;
    cam.lon -= dx * sens;
    cam.lat = Math.max(-80, Math.min(80, cam.lat + dy * sens));
    cam.vx = dx * sens * 0.7;
    cam.vy = dy * sens * 0.7;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cam = camRef.current;
    cam.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignora
    }

    // Se foi um clique limpo (sem arrastar), seleciona o ponto exato no globo!
    if (cam.movedDist < 6 && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w > 760 ? w * 0.37 : w * 0.5;
      const cy = h * 0.51;
      const baseRadius = Math.min(w * (w > 760 ? 0.33 : 0.4), h * 0.39);
      const radius = baseRadius * cam.zoom;

      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      // Verifica se clicou próximo a algum hub em destaque para snap preciso
      for (const hub of FEATURED_HUBS) {
        const [hx, hy, hz] = projectOrtho(hub.lon, hub.lat, cam.lon, cam.lat, radius, cx, cy);
        if (hz > 0.05 && Math.hypot(px - hx, py - hy) < 14) {
          flyTo(hub.lat, hub.lon);
          void fetchPlaceDetails(hub.lat, hub.lon);
          return;
        }
      }

      const geo = unprojectOrtho(px, py, cam.lon, cam.lat, radius, cx, cy);
      if (geo) {
        void fetchPlaceDetails(geo.lat, geo.lon);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const cam = camRef.current;
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    cam.zoom = Math.max(0.75, Math.min(2.6, cam.zoom * factor));
  };

  const activePlaceTitle =
    place?.city || place?.state || place?.country || place?.oceanName || "Ponto no Globo";
  const activeSubtitle = [place?.state, place?.country]
    .filter((v, idx, arr) => v && v !== activePlaceTitle && arr.indexOf(v) === idx)
    .join(" · ");

  const clockInfo = useMemo(
    () =>
      formatPlaceClock(
        place?.timezone ?? null,
        place?.utcOffsetSeconds ?? null,
        selectedCoords.lon,
        now
      ),
    [place?.timezone, place?.utcOffsetSeconds, selectedCoords.lon, now]
  );

  const timeDiff = useMemo(
    () =>
      formatTimeDifference(
        place?.timezone ?? null,
        place?.utcOffsetSeconds ?? null,
        selectedCoords.lon,
        now
      ),
    [place?.timezone, place?.utcOffsetSeconds, selectedCoords.lon, now]
  );

  const seasonInfo = useMemo(
    () => getSeasonForLatitude(selectedCoords.lat, now),
    [selectedCoords.lat, now]
  );

  const isPinned = savedPins.some(
    (p) => Math.abs(p.lat - selectedCoords.lat) < 0.25 && Math.abs(p.lon - selectedCoords.lon) < 0.25
  );

  const togglePin = () => {
    if (isPinned) {
      const next = savedPins.filter(
        (p) =>
          !(Math.abs(p.lat - selectedCoords.lat) < 0.25 && Math.abs(p.lon - selectedCoords.lon) < 0.25)
      );
      setState({ pinnedPlaces: next });
    } else {
      const next: PinnedPlace[] = [
        ...savedPins,
        {
          id: `pin-${Date.now().toString(36)}`,
          name: activePlaceTitle,
          country: place?.country || null,
          lat: selectedCoords.lat,
          lon: selectedCoords.lon,
          timezone: place?.timezone || null
        }
      ];
      setState({ pinnedPlaces: next });
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex h-full w-full flex-col overflow-hidden select-none ${
        isDark ? "bg-[#050810] text-slate-100" : "bg-[#f4f7fb] text-slate-900"
      }`}
    >
      {/* Canvas 3D do Globo Astronômico */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Barra superior minimalista: Busca por País, Estado ou Cidade */}
      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3 p-4">
        <div className="pointer-events-auto relative w-full max-w-[330px]">
          <div
            className={`flex items-center gap-2 rounded-2xl border px-3 py-2 backdrop-blur-xl transition-colors ${
              isDark
                ? "border-white/12 bg-[#0b101d]/80 text-white focus-within:border-sky-400/50"
                : "border-slate-900/10 bg-white/85 text-slate-900 shadow-sm focus-within:border-sky-500/60"
            }`}
          >
            <Search className="h-3.5 w-3.5 shrink-0 opacity-55" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Buscar país, estado ou cidade..."
              className="w-full bg-transparent text-[12px] font-medium outline-none placeholder:opacity-45"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchResults([]);
                }}
                className="rounded-full p-0.5 opacity-55 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {searchOpen && (searching || searchResults.length > 0) && (
            <div
              className={`mt-1.5 max-h-[260px] overflow-y-auto rounded-2xl border p-1.5 shadow-2xl backdrop-blur-2xl ${
                isDark
                  ? "border-white/12 bg-[#0b101d]/95 text-white"
                  : "border-slate-900/10 bg-white/95 text-slate-900"
              }`}
            >
              {searching ? (
                <div className="px-3 py-2 text-[11px] opacity-60">Consultando coordenadas...</div>
              ) : (
                searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery(item.name);
                      flyTo(item.lat, item.lon);
                      void fetchPlaceDetails(item.lat, item.lon);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                      isDark ? "hover:bg-white/10" : "hover:bg-slate-900/[0.06]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{item.name}</div>
                      <div className="truncate text-[10px] opacity-55">
                        {[item.state, item.country].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 font-mono text-[9.5px] opacity-45">
                      {item.lat.toFixed(1)}°, {item.lon.toFixed(1)}°
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Controles discretos de zoom / reset do globo */}
        <div
          className={`pointer-events-auto flex items-center gap-1 rounded-xl border p-1 backdrop-blur-xl ${
            isDark
              ? "border-white/10 bg-[#0b101d]/75 text-white/80"
              : "border-slate-900/10 bg-white/85 text-slate-700 shadow-sm"
          }`}
        >
          <button
            type="button"
            title="Aumentar zoom"
            onClick={() => {
              camRef.current.zoom = Math.min(2.6, camRef.current.zoom * 1.18);
            }}
            className="rounded-lg p-1.5 transition-colors hover:bg-sky-500/15"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Diminuir zoom"
            onClick={() => {
              camRef.current.zoom = Math.max(0.75, camRef.current.zoom * 0.85);
            }}
            className="rounded-lg p-1.5 transition-colors hover:bg-sky-500/15"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Centralizar no ponto selecionado"
            onClick={() => {
              camRef.current.zoom = 1;
              flyTo(selectedCoords.lat, selectedCoords.lon);
            }}
            className="rounded-lg p-1.5 transition-colors hover:bg-sky-500/15"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Card Científico / Astronômico com Informações do Lugar Selecionado */}
      <div className="pointer-events-none relative z-10 flex flex-1 items-center justify-end px-4 pb-2">
        <div
          className={`pointer-events-auto max-h-[calc(100%-8px)] w-full max-w-[336px] overflow-y-auto rounded-3xl border p-4 transition-all ${
            isDark
              ? "border-white/12 bg-[#0e121e] text-white shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
              : "border-slate-900/10 bg-white text-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.12)]"
          }`}
        >
          {/* Cabeçalho do lugar */}
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-sky-400">
                <Compass className="h-3 w-3" />
                <span>{formatCoords(selectedCoords.lat, selectedCoords.lon)}</span>
              </div>
              <h2 className="mt-1 truncate text-[17px] font-semibold tracking-tight">
                {loadingPlace && !place ? "Localizando..." : activePlaceTitle}
              </h2>
              {activeSubtitle && (
                <p className="truncate text-[11px] opacity-60">{activeSubtitle}</p>
              )}
            </div>

            <button
              type="button"
              onClick={togglePin}
              title={isPinned ? "Remover dos fixados" : "Fixar lugar para comparar horários"}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                isPinned
                  ? "border-amber-400/50 bg-amber-400/15 text-amber-400"
                  : isDark
                  ? "border-white/10 text-white/55 hover:bg-white/10 hover:text-white"
                  : "border-slate-900/10 text-slate-500 hover:bg-slate-900/5 hover:text-slate-900"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" fill={isPinned ? "currentColor" : "none"} />
            </button>
          </div>

          {/* Abas: Direção Criativa (Golden Hour, Paleta, Call Overlap, Scouting) vs Visão Geral */}
          <div
            className={`mb-3 grid grid-cols-2 gap-1 rounded-xl p-1 ${
              isDark ? "bg-white/[0.06]" : "bg-slate-900/[0.05]"
            }`}
          >
            <button
              type="button"
              onClick={() => setPanelTab("creative")}
              style={
                panelTab === "creative"
                  ? { backgroundColor: "var(--user-accent, #0a84ff)" }
                  : undefined
              }
              className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
                panelTab === "creative" ? "text-white shadow-xs" : "opacity-65 hover:opacity-100"
              }`}
            >
              Direção Criativa
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("overview")}
              style={
                panelTab === "overview"
                  ? { backgroundColor: "var(--user-accent, #0a84ff)" }
                  : undefined
              }
              className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
                panelTab === "overview" ? "text-white shadow-xs" : "opacity-65 hover:opacity-100"
              }`}
            >
              Hora & Clima
            </button>
          </div>

          {panelTab === "creative" ? (
            <CreativeDirectorPanel
              isDark={isDark}
              cityName={activePlaceTitle}
              countryName={place?.country || null}
              lat={selectedCoords.lat}
              lon={selectedCoords.lon}
              isDay={place?.weather.isDay !== false}
              weatherIcon={place?.weather.icon || "partly-cloudy"}
              weatherLabel={place?.weather.label || "Tempo estável"}
              temperature={place?.weather.temperature ?? null}
              localTimeStr={clockInfo.time}
              timeDiffLabel={timeDiff.label}
              timeDiffDetail={timeDiff.detail}
              seasonName={seasonInfo.name}
              now={now}
            />
          ) : (
            <>

          {/* Horário Local + Dia + Diferença de Fuso */}
          <div
            className={`mb-3 rounded-2xl border p-3 ${
              isDark ? "border-white/[0.08] bg-white/[0.03]" : "border-slate-900/[0.07] bg-slate-900/[0.03]"
            }`}
          >
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-[32px] font-semibold tracking-tight leading-none">
                  {clockInfo.time}
                </span>
                <span className="font-mono text-[12px] opacity-50">:{clockInfo.seconds}</span>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  place?.weather.isDay !== false
                    ? "bg-amber-400/15 text-amber-400"
                    : "bg-indigo-400/15 text-indigo-300"
                }`}
              >
                {place?.weather.isDay !== false ? (
                  <Sun className="h-3 w-3" />
                ) : (
                  <Moon className="h-3 w-3" />
                )}
                <span>{place?.weather.isDay !== false ? "Dia" : "Noite"}</span>
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="font-medium opacity-80">
                {clockInfo.weekday} · {clockInfo.dateStr}
              </span>
            </div>

            <div
              className={`mt-2 flex items-center justify-between border-t pt-2 text-[10.5px] ${
                isDark ? "border-white/[0.07]" : "border-slate-900/[0.07]"
              }`}
            >
              <span className="opacity-55">Diferença de hora</span>
              <span className="font-mono font-semibold text-sky-400">
                {timeDiff.label} · {timeDiff.detail}
              </span>
            </div>
          </div>

          {/* Grade: Clima + Estação do Ano */}
          <div className="grid grid-cols-2 gap-2">
            {/* Clima */}
            <div
              className={`rounded-2xl border p-2.5 ${
                isDark ? "border-white/[0.08] bg-white/[0.03]" : "border-slate-900/[0.07] bg-slate-900/[0.03]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9px] uppercase tracking-wider opacity-50">
                  Clima
                </span>
                <WeatherGlyph
                  icon={place?.weather.icon || "partly-cloudy"}
                  isDay={place?.weather.isDay !== false}
                  className="h-4 w-4"
                />
              </div>
              <div className="mt-1 text-[20px] font-semibold tabular-nums leading-tight">
                {place?.weather.temperature !== null && place?.weather.temperature !== undefined
                  ? `${place.weather.temperature}°C`
                  : "--°"}
              </div>
              <div className="mt-0.5 truncate text-[10px] opacity-65">
                {place?.weather.label || "Carregando..."}
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[9.5px] opacity-55">
                <span className="inline-flex items-center gap-0.5">
                  <Wind className="h-2.5 w-2.5" />
                  {place?.weather.windSpeed ?? "--"} km/h
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <Droplets className="h-2.5 w-2.5" />
                  {place?.weather.humidity ?? "--"}%
                </span>
              </div>
            </div>

            {/* Estação do Ano */}
            <div
              className={`rounded-2xl border p-2.5 ${
                isDark ? "border-white/[0.08] bg-white/[0.03]" : "border-slate-900/[0.07] bg-slate-900/[0.03]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9px] uppercase tracking-wider opacity-50">
                  Estação
                </span>
                <span className="text-xs leading-none">{seasonInfo.symbol}</span>
              </div>
              <div className="mt-1 text-[16px] font-semibold leading-tight">
                {seasonInfo.name}
              </div>
              <div className="mt-0.5 truncate text-[10px] opacity-65">{seasonInfo.zone}</div>
              <div className="mt-1.5 truncate font-mono text-[9.5px] opacity-50">
                {place?.timezone || "UTC Solar"}
              </div>
            </div>
          </div>
            </>
          )}
        </div>
      </div>

      {/* Barra inferior discreta: Lugares fixados para comparar horários de marcas */}
      <div className="pointer-events-none relative z-10 flex items-center gap-2 overflow-x-auto px-4 pb-3">
        {savedPins.map((pin) => {
          const pinClock = formatPlaceClock(pin.timezone, null, pin.lon, now);
          const isSelected =
            Math.abs(pin.lat - selectedCoords.lat) < 0.25 &&
            Math.abs(pin.lon - selectedCoords.lon) < 0.25;
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => {
                flyTo(pin.lat, pin.lon);
                void fetchPlaceDetails(pin.lat, pin.lon);
              }}
              className={`pointer-events-auto flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] backdrop-blur-xl transition-colors ${
                isSelected
                  ? "border-sky-400/60 bg-sky-500/20 text-sky-300"
                  : isDark
                  ? "border-white/10 bg-[#0a0f1c]/75 text-white/80 hover:bg-white/10"
                  : "border-slate-900/10 bg-white/85 text-slate-800 shadow-sm hover:bg-white"
              }`}
            >
              <MapPin className="h-3 w-3 text-sky-400" />
              <span className="font-medium">{pin.name}</span>
              <span className="font-mono text-[10.5px] opacity-65 tabular-nums">
                {pinClock.time}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
