"use client";

import React, { useEffect, useRef } from "react";

interface VoiceAvatarProps {
  name: string;
  color: string;
  avatarDataUrl?: string;
  audioStream: MediaStream | null;
  muted?: boolean;
  size?: "sm" | "lg";
}

/**
 * Avatar circular com ondas sonoras orgânicas atrás da foto reagindo em tempo real
 * ao volume e ao tom (frequências graves/médias/agudas) da voz de quem fala.
 */
export function VoiceAvatar({
  name,
  color,
  avatarDataUrl,
  audioStream,
  muted = false,
  size = "lg"
}: VoiceAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const avatarPx = size === "sm" ? 56 : 96;
  const stagePx = size === "sm" ? 116 : 210;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = stagePx * dpr;
    canvas.height = stagePx * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const hasAudio = Boolean(audioStream && !muted && audioStream.getAudioTracks().length > 0);
    if (!hasAudio || typeof AudioContext === "undefined") {
      ctx.clearRect(0, 0, stagePx, stagePx);
      return;
    }

    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let rafId = 0;
    let phase = 0;
    let smoothLevel = 0;
    let smoothPitch = 0.35;

    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") {
        void audioCtx.resume().catch(() => {});
      }
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source = audioCtx.createMediaStreamSource(audioStream!);
      source.connect(analyser);
    } catch {
      ctx.clearRect(0, 0, stagePx, stagePx);
      return;
    }

    const bins = new Uint8Array(analyser.frequencyBinCount);
    const cx = stagePx / 2;
    const cy = stagePx / 2;
    const baseR = avatarPx / 2 + 2;
    const maxExpand = (stagePx - avatarPx) / 2 - 6;

    const drawRing = (
      radius: number,
      amp: number,
      lobes: number,
      phaseOffset: number,
      alpha: number,
      lineWidth: number,
      fillAlpha: number
    ) => {
      const steps = 64;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const binIdx = Math.min(bins.length - 1, 2 + ((i * 18) % 26));
        const binNorm = bins[binIdx] / 255;
        const harmonic =
          Math.sin(t * lobes + phase + phaseOffset) * 0.55 +
          Math.cos(t * (lobes + 2) - phase * 1.35 + phaseOffset) * 0.45;
        const r = radius + harmonic * amp * (0.45 + binNorm * 0.75);
        const x = cx + Math.cos(t) * r;
        const y = cy + Math.sin(t) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      if (fillAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = fillAlpha;
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();
    };

    const render = () => {
      rafId = requestAnimationFrame(render);
      if (!analyser) return;
      analyser.getByteFrequencyData(bins);

      // Faixa vocal principal (bins 1..30) -> calcula energia e centroide espectral (tom)
      let sum = 0;
      let weightedSum = 0;
      const startBin = 1;
      const endBin = Math.min(bins.length - 1, 32);
      for (let i = startBin; i <= endBin; i++) {
        const v = bins[i] / 255;
        sum += v;
        weightedSum += v * (i - startBin);
      }
      const rawLevel = sum / (endBin - startBin + 1);
      // Gate suave para ignorar ruído mínimo de fundo
      const gated = Math.max(0, (rawLevel - 0.04) * 2.1);
      const level = Math.min(1, gated);
      const pitchNorm = sum > 0.08 ? Math.min(1, weightedSum / (sum * (endBin - startBin))) : smoothPitch;

      smoothLevel = smoothLevel * 0.78 + level * 0.22;
      smoothPitch = smoothPitch * 0.85 + pitchNorm * 0.15;

      ctx.clearRect(0, 0, stagePx, stagePx);
      if (smoothLevel < 0.015) return;

      // Tom mais agudo -> ondas mais rápidas e mais lóbulos; tom mais grave -> ondas mais amplas e suaves
      phase += 0.045 + smoothPitch * 0.09 + smoothLevel * 0.05;
      const lobes = Math.round(3 + smoothPitch * 5);

      // Halo radial suave atrás da foto
      const glow = ctx.createRadialGradient(cx, cy, baseR * 0.7, cx, cy, baseR + maxExpand * (0.45 + smoothLevel * 0.55));
      glow.addColorStop(0, `${color}55`);
      glow.addColorStop(0.6, `${color}1f`);
      glow.addColorStop(1, `${color}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + maxExpand, 0, Math.PI * 2);
      ctx.fill();

      // 3 ondas circulares orgânicas concêntricas
      const r1 = baseR + maxExpand * (0.18 + smoothLevel * 0.32);
      const r2 = baseR + maxExpand * (0.34 + smoothLevel * 0.54);
      const r3 = baseR + maxExpand * (0.5 + smoothLevel * 0.72);

      drawRing(r3, 2.5 + smoothLevel * 9, lobes + 1, 2.1, smoothLevel * 0.32, 1.4, smoothLevel * 0.06);
      drawRing(r2, 3 + smoothLevel * 11, lobes, 1.0, smoothLevel * 0.55, 1.8, smoothLevel * 0.11);
      drawRing(r1, 2.5 + smoothLevel * 8, Math.max(3, lobes - 1), 0, smoothLevel * 0.85, 2.2, smoothLevel * 0.18);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      try {
        source?.disconnect();
        analyser?.disconnect();
        void audioCtx?.close().catch(() => {});
      } catch {
        // ignora
      }
    };
  }, [audioStream, avatarPx, color, muted, stagePx]);

  return (
    <div
      style={{ width: stagePx, height: stagePx }}
      className="relative flex items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        style={{ width: stagePx, height: stagePx }}
        className="pointer-events-none absolute inset-0"
      />
      <div
        style={{
          width: avatarPx,
          height: avatarPx,
          backgroundColor: color
        }}
        className={`relative z-10 flex items-center justify-center overflow-hidden rounded-full font-bold text-white shadow-xl ring-2 ring-white/15 ${
          size === "sm" ? "text-lg" : "text-3xl"
        }`}
      >
        {avatarDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarDataUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          name.slice(0, 1).toUpperCase()
        )}
      </div>
    </div>
  );
}
