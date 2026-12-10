"use client";

import React, { useEffect, useState } from "react";
import type { ThemeMode } from "@/lib/types";

interface DesktopClockProps {
  theme: ThemeMode;
  blurred?: boolean;
  pageActive: boolean;
}

function getClockParts(now: Date): { hours: string; minutes: string; dateLabel: string } {
  try {
    const parts = new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(now);
    const hours = parts.find((p) => p.type === "hour")?.value ?? "00";
    const minutes = parts.find((p) => p.type === "minute")?.value ?? "00";
    const rawDate = new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(now);
    const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
    return { hours, minutes, dateLabel };
  } catch {
    return {
      hours: String(now.getHours()).padStart(2, "0"),
      minutes: String(now.getMinutes()).padStart(2, "0"),
      dateLabel: ""
    };
  }
}

export function DesktopClock({ theme, blurred = false, pageActive }: DesktopClockProps) {
  const [clock, setClock] = useState<{ hours: string; minutes: string; dateLabel: string } | null>(
    null
  );

  useEffect(() => {
    if (!pageActive) return;
    const sync = () => setClock(getClockParts(new Date()));
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, [pageActive]);

  const isDark = theme === "dark";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center select-none transition-[filter,transform,opacity] duration-300 ease-out ${
        blurred ? "scale-[0.985] opacity-40 blur-[10px]" : "scale-100 opacity-100 blur-0"
      }`}
    >
      <div className="flex flex-col items-center -translate-y-4">
        <div
          className={`mb-1 text-[clamp(14px,1.4vw,20px)] font-medium tracking-[-0.01em] transition-colors duration-200 ${
            isDark ? "text-white/60" : "text-[#111318]/60"
          }`}
        >
          {clock?.dateLabel || "\u00A0"}
        </div>
        <div
          className={`flex items-baseline justify-center text-[clamp(88px,15vw,188px)] font-semibold leading-[0.92] tracking-[-0.04em] tabular-nums transition-colors duration-200 ${
            isDark ? "text-white/95" : "text-[#111318]"
          }`}
        >
          <span>{clock?.hours ?? "--"}</span>
          <span className="mx-[0.02em] -translate-y-[0.06em] opacity-80">:</span>
          <span>{clock?.minutes ?? "--"}</span>
        </div>
      </div>
    </div>
  );
}
