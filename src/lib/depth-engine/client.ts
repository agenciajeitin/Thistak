"use client";

import { computeClockPlacement, type PlacementResult } from "./core";
import { analyzeWallpaperDepth } from "@/lib/depth-wallpaper-analyzer";

export type DepthStage = "download" | "models" | "sky" | "depth" | "refine" | "heuristic";

export interface DepthProgress {
  stage: DepthStage;
  progress?: number;
}

export interface DepthAnalysis {
  imageDataUrl?: string;
  maskDataUrl: string | null;
  mode: "sky" | "subject" | "depth" | "none";
  coverage: number;
  colors: { gradient: string; solid: string; shadow: string };
  engine: "ai" | "heuristic";
}

export const DEPTH_STAGE_LABEL: Record<DepthStage, string> = {
  download: "Baixando modelos de IA",
  models: "Preparando modelos de IA",
  sky: "Identificando elementos da cena",
  depth: "Estimando planos de profundidade",
  refine: "Refinando bordas",
  heuristic: "Analisando silhueta"
};

/* -------------------------------------------------------------------------- */
/* Worker singleton                                                            */
/* -------------------------------------------------------------------------- */

interface Pending {
  resolve: (r: DepthAnalysis) => void;
  reject: (e: Error) => void;
  onProgress?: (p: DepthProgress) => void;
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./depth.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    const job = pending.get(msg.id);
    if (!job) return;
    if (msg.type === "progress") job.onProgress?.({ stage: msg.stage, progress: msg.progress });
    else if (msg.type === "result") {
      pending.delete(msg.id);
      job.resolve(msg.result as DepthAnalysis);
    } else if (msg.type === "error") {
      pending.delete(msg.id);
      job.reject(new Error(msg.message));
    }
  };
  worker.onerror = (e) => {
    const err = new Error(e.message || "Falha no worker de profundidade");
    pending.forEach((job) => job.reject(err));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function runWorker(
  source: Blob | string,
  encodeImage: boolean,
  onProgress?: (p: DepthProgress) => void
): Promise<DepthAnalysis> {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, source, encodeImage, maxImageWidth: 3840, workWidth: 2048 });
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Analisa qualquer imagem com a engine de IA (SegFormer + Depth Anything + Guided Filter).
 * Se WebGPU/WASM ou o download dos modelos falharem, cai para o analisador clássico.
 */
export async function analyzeImageDepth(
  source: Blob | string,
  opts: { encodeImage?: boolean; onProgress?: (p: DepthProgress) => void } = {}
): Promise<DepthAnalysis> {
  try {
    return await runWorker(source, Boolean(opts.encodeImage), opts.onProgress);
  } catch (err) {
    console.warn("[depth-engine] IA indisponível, usando analisador clássico:", err);
    opts.onProgress?.({ stage: "heuristic" });
    const src = typeof source === "string" ? source : await blobToDataUrl(source);
    const r = await analyzeWallpaperDepth(src);
    return {
      imageDataUrl: opts.encodeImage ? src : undefined,
      maskDataUrl: r.foregroundDataUrl,
      mode: r.hasDepthSubject ? "sky" : "none",
      coverage: r.foregroundCoveragePct / 100,
      colors: { gradient: r.autoClockGradient, solid: r.autoClockSolid, shadow: r.autoClockShadow },
      engine: "heuristic"
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Máscara em baixa resolução para o posicionamento do relógio                 */
/* -------------------------------------------------------------------------- */

export interface MaskAlpha {
  data: Uint8Array;
  width: number;
  height: number;
}

const maskCache = new Map<string, Promise<MaskAlpha>>();

export function loadMaskAlpha(src: string, targetWidth = 360): Promise<MaskAlpha> {
  const key = `${targetWidth}|${src.length > 200 ? src.slice(0, 64) + src.length + src.slice(-64) : src}`;
  const cached = maskCache.get(key);
  if (cached) return cached;
  const promise = new Promise<MaskAlpha>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const w = Math.min(targetWidth, img.naturalWidth);
      const h = Math.max(1, Math.round((img.naturalHeight * w) / img.naturalWidth));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const c = canvas.getContext("2d", { willReadFrequently: true });
      if (!c) return reject(new Error("canvas indisponível"));
      c.drawImage(img, 0, 0, w, h);
      const px = c.getImageData(0, 0, w, h).data;
      const data = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) data[i] = px[i * 4 + 3];
      resolve({ data, width: w, height: h });
    };
    img.onerror = () => reject(new Error("máscara não carregou"));
    img.src = src;
  });
  maskCache.set(key, promise);
  promise.catch(() => maskCache.delete(key));
  return promise;
}

/* -------------------------------------------------------------------------- */
/* Métricas reais dos glifos (fonte carregada) para encaixe preciso            */
/* -------------------------------------------------------------------------- */

let measureCanvas: HTMLCanvasElement | null = null;

export function measureGlyphFractions(el: HTMLElement): { top: number; bottom: number } {
  try {
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize) || 100;
    measureCanvas ??= document.createElement("canvas");
    const c = measureCanvas.getContext("2d")!;
    c.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    const m = c.measureText("0123456789");
    const fontAsc = m.fontBoundingBoxAscent ?? size * 0.9;
    const fontDesc = m.fontBoundingBoxDescent ?? size * 0.25;
    const lineHeight = cs.lineHeight === "normal" ? fontAsc + fontDesc : parseFloat(cs.lineHeight) || size;
    const baseline = (lineHeight - (fontAsc + fontDesc)) / 2 + fontAsc;
    const top = (baseline - m.actualBoundingBoxAscent) / lineHeight;
    const bottom = (baseline + Math.max(0, m.actualBoundingBoxDescent)) / lineHeight;
    if (!Number.isFinite(top) || !Number.isFinite(bottom) || bottom <= top) return { top: 0.14, bottom: 0.86 };
    return { top: Math.max(0, top), bottom: Math.min(1.1, bottom) };
  } catch {
    return { top: 0.14, bottom: 0.86 };
  }
}

export function placeClock(
  mask: MaskAlpha | null,
  container: HTMLElement,
  clock: HTMLElement,
  minTopPct = 5
): PlacementResult {
  const cr = container.getBoundingClientRect();
  const kr = clock.getBoundingClientRect();
  if (!mask || !cr.width || !kr.width) return { topPct: Math.max(10, minTopPct), scaleFactor: 1, occlusion: 0, hasOcclusion: false };
  const g = measureGlyphFractions(clock);
  return computeClockPlacement({
    mask: mask.data,
    maskWidth: mask.width,
    maskHeight: mask.height,
    viewportWidth: cr.width,
    viewportHeight: cr.height,
    clockWidth: kr.width,
    clockHeight: kr.height,
    glyphTopFrac: g.top,
    glyphBottomFrac: g.bottom,
    minTopPct
  });
}
