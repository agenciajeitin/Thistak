"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  Check,
  Clock,
  Copy,
  FileText,
  Palette,
  Sparkles,
  Sun,
  Sunrise,
  Sunset
} from "lucide-react";

interface CreativeDirectorPanelProps {
  isDark: boolean;
  cityName: string;
  countryName: string | null;
  lat: number;
  lon: number;
  isDay: boolean;
  weatherIcon: string;
  weatherLabel: string;
  temperature: number | null;
  localTimeStr: string;
  timeDiffLabel: string;
  timeDiffDetail: string;
  seasonName: string;
  now: Date;
}

interface SolarSchedule {
  sunrise: string;
  morningGoldenEnd: string;
  eveningGoldenStart: string;
  sunset: string;
  blueHourEnd: string;
  kelvin: string;
  lightMood: string;
  lightTip: string;
}

function fmtHour(h: number): string {
  const norm = ((h % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.round((norm - hh) * 60) % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function computeSolarSchedule(lat: number, now: Date, localTimeStr: string, isDay: boolean, weatherIcon: string): SolarSchedule {
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
  // Declinação solar aproximada
  const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
  const latRad = (lat * Math.PI) / 180;
  const declRad = (decl * Math.PI) / 180;
  const cosH = Math.max(-0.98, Math.min(0.98, -Math.tan(latRad) * Math.tan(declRad)));
  const halfDayHours = (Math.acos(cosH) * 180) / Math.PI / 15;

  const sunriseH = 12 - halfDayHours;
  const sunsetH = 12 + halfDayHours;

  const [curH = 12, curM = 0] = localTimeStr.split(":").map(Number);
  const curHour = curH + curM / 60;

  let kelvin = "5600K";
  let lightMood = "Luz natural equilibrada";
  let lightTip = "Ótima para produto, moda e locação externa.";

  if (!isDay) {
    if (curHour >= sunsetH && curHour <= sunsetH + 0.75) {
      kelvin = "7500K";
      lightMood = "Blue Hour (Crepúsculo)";
      lightTip = "Ideal para arquitetura, neon e contraste quente/frio.";
    } else {
      kelvin = "3200K";
      lightMood = "Noturno / Luz Artificial";
      lightTip = "Explore iluminação prática, neon e chaves suaves.";
    }
  } else if (curHour <= sunriseH + 1.1 || curHour >= sunsetH - 1.1) {
    kelvin = "3400K";
    lightMood = "Golden Hour (Hora Dourada)";
    lightTip = "Luz quente e rasante — perfeita para retratos e editorial.";
  } else if (weatherIcon === "cloudy" || weatherIcon === "fog" || weatherIcon === "rain") {
    kelvin = "6500K";
    lightMood = "Softbox Natural (Nublado)";
    lightTip = "Sombras suaves sem estourar altas luzes — ótimo para pele.";
  } else if (Math.abs(curHour - 12) < 2) {
    kelvin = "5500K";
    lightMood = "Sol Zenital (Luz Dura)";
    lightTip = "Use difusor, sombra aberta ou rebatedor para suavizar.";
  }

  return {
    sunrise: fmtHour(sunriseH),
    morningGoldenEnd: fmtHour(sunriseH + 1),
    eveningGoldenStart: fmtHour(sunsetH - 1),
    sunset: fmtHour(sunsetH),
    blueHourEnd: fmtHour(sunsetH + 0.65),
    kelvin,
    lightMood,
    lightTip
  };
}

function buildAtmosphericPalette(
  isDay: boolean,
  weatherIcon: string,
  lat: number,
  lightMood: string
): { name: string; colors: string[] } {
  if (lightMood.includes("Golden")) {
    return {
      name: "Golden Editorial",
      colors: ["#261C15", "#B5653B", "#E69F5C", "#F6D4A7", "#FAF3E8"]
    };
  }
  if (!isDay) {
    return {
      name: "Nocturne Cinema",
      colors: ["#0B0F1A", "#1B263B", "#415A77", "#778DA9", "#E0A458"]
    };
  }
  if (weatherIcon === "rain" || weatherIcon === "storm" || weatherIcon === "drizzle") {
    return {
      name: "Rainy Brutalism",
      colors: ["#14191F", "#2D3A45", "#5B7083", "#A4B5C4", "#E6ECEF"]
    };
  }
  if (weatherIcon === "cloudy" || weatherIcon === "fog") {
    return {
      name: "Nordic Overcast",
      colors: ["#232629", "#5C636A", "#9EA6AE", "#D4D8DC", "#F4F5F6"]
    };
  }
  if (Math.abs(lat) < 24) {
    return {
      name: "Tropical Daylight",
      colors: ["#0F3D3E", "#1F7A7A", "#E8B059", "#F4DEC0", "#FDFBF7"]
    };
  }
  return {
    name: "Crisp Studio Sky",
    colors: ["#17253B", "#2F6690", "#81B2D9", "#DCE9F5", "#F9FAFB"]
  };
}

const SCOUT_TAGS = ["Locação", "Cliente", "Campanha", "Referência"];

export function CreativeDirectorPanel({
  isDark,
  cityName,
  countryName,
  lat,
  lon,
  isDay,
  weatherIcon,
  weatherLabel,
  temperature,
  localTimeStr,
  timeDiffLabel,
  timeDiffDetail,
  seasonName,
  now
}: CreativeDirectorPanelProps) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [scoutTag, setScoutTag] = useState<string>("Locação");
  const [scoutNote, setScoutNote] = useState<string>("");

  const cityKey = `${cityName.toLowerCase()}-${lat.toFixed(1)}-${lon.toFixed(1)}`;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("thistak_atlas_notes_v1");
      if (raw) {
        const map = JSON.parse(raw) as Record<string, { tag?: string; note?: string }>;
        setScoutTag(map[cityKey]?.tag || "Locação");
        setScoutNote(map[cityKey]?.note || "");
      } else {
        setScoutTag("Locação");
        setScoutNote("");
      }
    } catch {
      setScoutNote("");
    }
  }, [cityKey]);

  const persistScout = (nextTag: string, nextNote: string) => {
    setScoutTag(nextTag);
    setScoutNote(nextNote);
    try {
      const raw = window.localStorage.getItem("thistak_atlas_notes_v1");
      const map = raw ? (JSON.parse(raw) as Record<string, { tag?: string; note?: string }>) : {};
      map[cityKey] = { tag: nextTag, note: nextNote };
      window.localStorage.setItem("thistak_atlas_notes_v1", JSON.stringify(map));
    } catch {
      // ignora
    }
  };

  const solar = useMemo(
    () => computeSolarSchedule(lat, now, localTimeStr, isDay, weatherIcon),
    [lat, now, localTimeStr, isDay, weatherIcon]
  );

  const palette = useMemo(
    () => buildAtmosphericPalette(isDay, weatherIcon, lat, solar.lightMood),
    [isDay, weatherIcon, lat, solar.lightMood]
  );

  // Calcula sobreposição de horário comercial (09h-18h) entre você e a cidade selecionada
  const overlapInfo = useMemo(() => {
    const match = timeDiffLabel.match(/^([+-]?)(\d+)h/);
    const diffHours = match
      ? (match[1] === "-" ? -1 : 1) * Number(match[2])
      : 0;
    const goodLocalHours: number[] = [];
    for (let h = 9; h <= 18; h++) {
      const remoteH = ((h + diffHours) % 24 + 24) % 24;
      if (remoteH >= 9 && remoteH <= 18) goodLocalHours.push(h);
    }
    if (goodLocalHours.length === 0) {
      return { windowText: "Sem sobreposição comercial (09h–18h)", hours: [] as number[] };
    }
    const startH = goodLocalHours[0];
    const endH = goodLocalHours[goodLocalHours.length - 1];
    return {
      windowText: `${String(startH).padStart(2, "0")}:00 – ${String(endH).padStart(2, "0")}:00 (seu horário)`,
      hours: goodLocalHours
    };
  }, [timeDiffLabel]);

  const copyBrief = () => {
    const brief = [
      `📍 BRIEF DE LOCAÇÃO / CLIENTE — ${cityName}${countryName ? `, ${countryName}` : ""}`,
      `Tag: ${scoutTag}`,
      `Hora local: ${localTimeStr} (${timeDiffLabel} · ${timeDiffDetail})`,
      `Melhor janela de call: ${overlapInfo.windowText}`,
      `Clima: ${temperature ?? "--"}°C · ${weatherLabel} (${seasonName})`,
      `Luz natural: ${solar.lightMood} (~${solar.kelvin}) — ${solar.lightTip}`,
      `Golden Hour: ${solar.sunrise}–${solar.morningGoldenEnd} | ${solar.eveningGoldenStart}–${solar.sunset}`,
      `Paleta (${palette.name}): ${palette.colors.join(", ")}`,
      scoutNote.trim() ? `Notas de direção: ${scoutNote.trim()}` : ""
    ]
      .filter(Boolean)
      .join("\n");
    void navigator.clipboard?.writeText(brief);
    setCopiedBrief(true);
    window.setTimeout(() => setCopiedBrief(false), 2400);
  };

  const boxCls = `rounded-2xl border p-2.5 ${
    isDark ? "border-white/[0.08] bg-white/[0.03]" : "border-slate-900/[0.08] bg-slate-900/[0.025]"
  }`;

  return (
    <div className="space-y-2.5">
      {/* 1. Luz Natural & Golden Hour para Direção de Arte / Foto / Vídeo */}
      <div className={boxCls}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider opacity-60">
            <Camera className="h-3 w-3 text-amber-400" />
            <span>Luz Natural & Golden Hour</span>
          </span>
          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 font-mono text-[9.5px] font-bold text-amber-400">
            {solar.kelvin}
          </span>
        </div>

        <div className="text-[12px] font-bold leading-snug">{solar.lightMood}</div>
        <p className="mt-0.5 text-[10.5px] leading-snug opacity-70">{solar.lightTip}</p>

        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
          <div className={`rounded-xl px-2 py-1.5 ${isDark ? "bg-white/[0.04]" : "bg-black/[0.04]"}`}>
            <div className="flex items-center gap-1 opacity-60">
              <Sunrise className="h-3 w-3 text-amber-400" />
              <span>Manhã Dourada</span>
            </div>
            <div className="mt-0.5 font-mono font-semibold">
              {solar.sunrise} – {solar.morningGoldenEnd}
            </div>
          </div>
          <div className={`rounded-xl px-2 py-1.5 ${isDark ? "bg-white/[0.04]" : "bg-black/[0.04]"}`}>
            <div className="flex items-center gap-1 opacity-60">
              <Sunset className="h-3 w-3 text-orange-400" />
              <span>Tarde Dourada</span>
            </div>
            <div className="mt-0.5 font-mono font-semibold">
              {solar.eveningGoldenStart} – {solar.sunset}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Paleta Atmosférica da Cidade (Moodboard Instantâneo) */}
      <div className={boxCls}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider opacity-60">
            <Palette className="h-3 w-3 text-sky-400" />
            <span>Paleta · {palette.name}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(palette.colors.join(", "));
              setCopiedHex("ALL");
              window.setTimeout(() => setCopiedHex(null), 1600);
            }}
            className="text-[10px] font-semibold text-sky-400 hover:underline"
          >
            {copiedHex === "ALL" ? "Copiado!" : "Copiar HEXs"}
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {palette.colors.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(hex);
                setCopiedHex(hex);
                window.setTimeout(() => setCopiedHex(null), 1400);
              }}
              title={`Copiar ${hex}`}
              className="group flex flex-col items-center gap-1"
            >
              <span
                style={{ backgroundColor: hex }}
                className="flex h-8 w-full items-center justify-center rounded-lg border border-black/15 shadow-xs transition-transform group-hover:scale-105"
              >
                {copiedHex === hex && <Check className="h-3 w-3 text-white drop-shadow" />}
              </span>
              <span className="font-mono text-[8.5px] opacity-65">{hex.slice(1)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Janela de Reunião Global */}
      <div className={boxCls}>
        <div className="flex items-center justify-between text-[10px]">
          <span className="inline-flex items-center gap-1 font-mono font-semibold uppercase tracking-wider opacity-60">
            <Clock className="h-3 w-3 text-emerald-400" />
            <span>Janela de Call</span>
          </span>
          <span className="font-semibold text-emerald-400">{overlapInfo.windowText}</span>
        </div>
        <div className="mt-1.5 grid grid-cols-12 gap-0.5">
          {Array.from({ length: 12 }, (_, idx) => {
            const hour = 8 + idx;
            const active = overlapInfo.hours.includes(hour);
            return (
              <div
                key={hour}
                title={`${hour}h (seu horário)`}
                className={`h-2 rounded-full ${
                  active
                    ? "bg-emerald-400"
                    : isDark
                      ? "bg-white/10"
                      : "bg-black/10"
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* 4. Scouting & Brief de Produção */}
      <div className={boxCls}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider opacity-60">
            <FileText className="h-3 w-3 text-violet-400" />
            <span>Scouting & Notas</span>
          </span>
          <div className="flex gap-1">
            {SCOUT_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => persistScout(t, scoutNote)}
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                  scoutTag === t
                    ? "bg-[var(--user-accent,#0a84ff)] text-white"
                    : isDark
                      ? "bg-white/[0.06] opacity-65 hover:opacity-100"
                      : "bg-black/[0.06] opacity-65 hover:opacity-100"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={2}
          value={scoutNote}
          onChange={(e) => persistScout(scoutTag, e.target.value)}
          placeholder={`Anotações de direção criativa para ${cityName}...`}
          className={`w-full resize-none rounded-xl border px-2.5 py-1.5 text-[11px] outline-none select-text ${
            isDark
              ? "border-white/10 bg-black/25 text-white placeholder:text-white/35"
              : "border-black/10 bg-white text-slate-900 placeholder:text-black/35"
          }`}
        />

        <button
          type="button"
          onClick={copyBrief}
          style={{ backgroundColor: copiedBrief ? "#10b981" : "var(--user-accent, #0a84ff)" }}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          {copiedBrief ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copiedBrief ? "Brief de Locação copiado!" : "Copiar Brief de Locação"}</span>
        </button>
      </div>
    </div>
  );
}
