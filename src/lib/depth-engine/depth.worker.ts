/**
 * Web Worker da Depth Engine: roda SegFormer + Depth Anything (WebGPU, com fallback WASM)
 * e o refinamento por Guided Filter fora da thread principal — a UI nunca trava.
 */
import * as tf from "@huggingface/transformers";
import { buildDepthMatte, deriveClockColors } from "./core";
import { loadDepthModels, predictDepth, predictSemantics, SKY_MODEL_BROWSER, type LoadedModels } from "./inference";

/* eslint-disable @typescript-eslint/no-explicit-any */
const ctx: any = self;

export interface WorkerRequest {
  id: number;
  source: Blob | string;
  /** Codifica também a imagem (≤ maxImageWidth) como JPEG — usado em uploads. */
  encodeImage: boolean;
  maxImageWidth: number;
  workWidth: number;
}

let modelsPromise: Promise<LoadedModels> | null = null;
const fileProgress = new Map<string, { loaded: number; total: number }>();

function post(msg: unknown) {
  ctx.postMessage(msg);
}

function onDownloadProgress(id: number) {
  return (p: any) => {
    if (p?.status !== "progress" || !p.file) return;
    fileProgress.set(`${p.name}/${p.file}`, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
    let loaded = 0;
    let total = 0;
    fileProgress.forEach((f) => {
      loaded += f.loaded;
      total += f.total;
    });
    post({ type: "progress", id, stage: "download", progress: total ? loaded / total : 0 });
  };
}

async function getModels(id: number): Promise<LoadedModels> {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      tf.env.allowLocalModels = false;
      let hasGpu = false;
      try {
        hasGpu = Boolean(ctx.navigator?.gpu && (await ctx.navigator.gpu.requestAdapter()));
      } catch {
        hasGpu = false;
      }
      const onProgress = onDownloadProgress(id);
      if (hasGpu) {
        const gpu = await loadDepthModels(tf, {
          skyModel: SKY_MODEL_BROWSER,
          device: "webgpu",
          skyDtype: "fp32",
          depthDtype: "fp16",
          onProgress
        });
        if (gpu.sky && gpu.depth) return gpu;
        // Completa no WASM o que a WebGPU não conseguiu carregar
        const cpu = await loadDepthModels(tf, {
          skyModel: SKY_MODEL_BROWSER,
          device: "wasm",
          skyDtype: "q8",
          depthDtype: "q8",
          skip: { sky: Boolean(gpu.sky), depth: Boolean(gpu.depth) },
          onProgress
        });
        return {
          sky: gpu.sky ?? cpu.sky,
          skyIds: gpu.sky ? gpu.skyIds : cpu.skyIds,
          subjectIds: gpu.sky ? gpu.subjectIds : cpu.subjectIds,
          depth: gpu.depth ?? cpu.depth,
          device: "webgpu+wasm"
        };
      }
      return loadDepthModels(tf, {
        skyModel: SKY_MODEL_BROWSER,
        device: "wasm",
        skyDtype: "q8",
        depthDtype: "q8",
        onProgress
      });
    })().catch((err) => {
      modelsPromise = null;
      throw err;
    });
  }
  return modelsPromise;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

ctx.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, source, encodeImage, maxImageWidth, workWidth } = event.data;
  try {
    const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
    const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });

    const W = Math.min(workWidth, bitmap.width);
    const H = Math.max(1, Math.round((bitmap.height * W) / bitmap.width));
    const work = new OffscreenCanvas(W, H);
    const wctx = work.getContext("2d", { willReadFrequently: true })!;
    wctx.imageSmoothingQuality = "high";
    wctx.drawImage(bitmap, 0, 0, W, H);
    const rgba = wctx.getImageData(0, 0, W, H).data;

    post({ type: "progress", id, stage: "models" });
    const models = await getModels(id);
    if (!models.sky && !models.depth) throw new Error("Nenhum modelo de IA disponível");

    post({ type: "progress", id, stage: "sky" });
    const sem = await predictSemantics(tf, models, rgba, W, H, 512);
    post({ type: "progress", id, stage: "depth" });
    const depth = await predictDepth(tf, models, rgba, W, H, 518);

    post({ type: "progress", id, stage: "refine" });
    const matte = buildDepthMatte({
      width: W,
      height: H,
      rgba,
      sky: sem?.sky ?? null,
      subject: sem?.subject ?? null,
      depth
    });
    const colors = deriveClockColors(rgba, W, H, matte.mode === "none" ? null : matte.alpha);

    let maskDataUrl: string | null = null;
    if (matte.mode !== "none" && matte.coverage > 0.01) {
      const maskCanvas = new OffscreenCanvas(W, H);
      const mctx = maskCanvas.getContext("2d")!;
      const maskImg = mctx.createImageData(W, H);
      for (let i = 0; i < W * H; i++) {
        maskImg.data[i * 4] = 255;
        maskImg.data[i * 4 + 1] = 255;
        maskImg.data[i * 4 + 2] = 255;
        maskImg.data[i * 4 + 3] = matte.alpha[i];
      }
      mctx.putImageData(maskImg, 0, 0);
      maskDataUrl = await blobToDataUrl(await maskCanvas.convertToBlob({ type: "image/png" }));
    }

    let imageDataUrl: string | undefined;
    if (encodeImage) {
      const iw = Math.min(maxImageWidth, bitmap.width);
      const ih = Math.max(1, Math.round((bitmap.height * iw) / bitmap.width));
      const out = new OffscreenCanvas(iw, ih);
      const octx = out.getContext("2d")!;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(bitmap, 0, 0, iw, ih);
      imageDataUrl = await blobToDataUrl(await out.convertToBlob({ type: "image/jpeg", quality: 0.9 }));
    }
    bitmap.close();

    post({
      type: "result",
      id,
      result: {
        imageDataUrl,
        maskDataUrl,
        mode: matte.mode,
        coverage: matte.coverage,
        colors,
        engine: "ai",
        device: models.device
      }
    });
  } catch (err) {
    post({ type: "error", id, message: err instanceof Error ? err.message : String(err) });
  }
};
