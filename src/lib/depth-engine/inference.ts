/**
 * thistakOS® Depth Engine — camada de inferência (SegFormer ADE20K + Depth Anything V2).
 *
 * Não importa nada diretamente: recebe o módulo `@huggingface/transformers` por parâmetro,
 * assim o mesmo código roda no Web Worker (WebGPU/WASM) e no script Node de pré-geração.
 */

export interface FloatMapLike {
  width: number;
  height: number;
  data: Float32Array;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export type TransformersModule = any;

export const SKY_MODEL_BROWSER = "Xenova/segformer-b2-finetuned-ade-512-512";
export const SKY_MODEL_OFFLINE = "Xenova/segformer-b4-finetuned-ade-512-512";
export const DEPTH_MODEL = "onnx-community/depth-anything-v2-small";

const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];

/** Redimensiona RGBA por média de área e devolve tensor NCHW normalizado. */
function toPixelValues(
  tf: TransformersModule,
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  outW: number,
  outH: number
): unknown {
  const plane = outW * outH;
  const out = new Float32Array(plane * 3);
  const fx = w / outW;
  const fy = h / outH;
  for (let y = 0; y < outH; y++) {
    const ys = Math.floor(y * fy);
    const ye = Math.max(ys + 1, Math.min(h, Math.floor((y + 1) * fy)));
    for (let x = 0; x < outW; x++) {
      const xs = Math.floor(x * fx);
      const xe = Math.max(xs + 1, Math.min(w, Math.floor((x + 1) * fx)));
      let r = 0;
      let g = 0;
      let b = 0;
      for (let yy = ys; yy < ye; yy++) {
        for (let xx = xs; xx < xe; xx++) {
          const i = (yy * w + xx) * 4;
          r += rgba[i];
          g += rgba[i + 1];
          b += rgba[i + 2];
        }
      }
      const cnt = (ye - ys) * (xe - xs) * 255;
      const o = y * outW + x;
      out[o] = (r / cnt - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
      out[plane + o] = (g / cnt - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
      out[plane * 2 + o] = (b / cnt - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
    }
  }
  return new tf.Tensor("float32", out, [1, 3, outH, outW]);
}

function fitShortSide(w: number, h: number, shortSide: number, multiple: number): [number, number] {
  const s = shortSide / Math.min(w, h);
  const ow = Math.max(multiple, Math.round((w * s) / multiple) * multiple);
  const oh = Math.max(multiple, Math.round((h * s) / multiple) * multiple);
  return [ow, oh];
}

const SUBJECT_LABELS = new Set([
  "person",
  "animal",
  "car",
  "airplane",
  "bus",
  "train",
  "truck",
  "boat",
  "ship",
  "bicycle",
  "minibike",
  "motorcycle",
  "tree",
  "plant",
  "flower",
  "palm",
  "sculpture",
  "statue",
  "tower",
  "bridge",
  "building",
  "skyscraper",
  "house",
  "lamp",
  "chandelier",
  "chair",
  "armchair",
  "sofa",
  "table",
  "vase",
  "bottle",
  "pot",
  "computer",
  "monitor",
  "television",
  "fountain",
  "tent",
  "umbrella",
  "sailboat",
  "van",
  "flag",
  "signboard",
  "bench",
  "rock",
  "boulder",
  "hill",
  "mountain"
]);

export interface LoadedModels {
  sky: any | null;
  skyIds: number[];
  subjectIds: number[];
  depth: any | null;
  device: string;
}

export async function loadDepthModels(
  tf: TransformersModule,
  opts: {
    skyModel: string;
    device: string;
    skyDtype?: string;
    depthDtype?: string;
    /** Pula modelos já carregados (para refazer só o que falhou em outro device). */
    skip?: { sky?: boolean; depth?: boolean };
    onProgress?: (p: unknown) => void;
  }
): Promise<LoadedModels> {
  const base = { device: opts.device, progress_callback: opts.onProgress };
  const [sky, depth] = await Promise.all([
    opts.skip?.sky
      ? null
      : tf.AutoModelForSemanticSegmentation.from_pretrained(opts.skyModel, { ...base, dtype: opts.skyDtype }).catch((e: unknown) => {
      console.warn("[depth-engine] SegFormer indisponível", e);
      return null;
    }),
    opts.skip?.depth
      ? null
      : tf.AutoModelForDepthEstimation.from_pretrained(DEPTH_MODEL, { ...base, dtype: opts.depthDtype }).catch((e: unknown) => {
      console.warn("[depth-engine] Depth Anything indisponível", e);
      return null;
    })
  ]);
  const skyIds: number[] = [];
  const subjectIds: number[] = [];
  const id2label = sky?.config?.id2label as Record<string, string> | undefined;
  if (id2label) {
    for (const [id, label] of Object.entries(id2label)) {
      const norm = String(label).toLowerCase().trim();
      if (norm === "sky") skyIds.push(Number(id));
      else if (SUBJECT_LABELS.has(norm)) subjectIds.push(Number(id));
    }
  }
  if (!skyIds.length) skyIds.push(2); // ADE20K: 2 = sky
  return { sky, skyIds, subjectIds, depth, device: opts.device };
}

export interface SemanticMaps {
  sky: FloatMapLike;
  subject: FloatMapLike;
}

/**
 * Em uma única passada da SegFormer, extrai probabilidade de céu E probabilidade
 * de assuntos de primeiro plano (pessoas, objetos, plantas, veículos, arquitetura).
 */
export async function predictSemantics(
  tf: TransformersModule,
  models: LoadedModels,
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  shortSide = 512
): Promise<SemanticMaps | null> {
  if (!models.sky) return null;
  const [ow, oh] = fitShortSide(w, h, shortSide, 32);
  const pixel_values = toPixelValues(tf, rgba, w, h, ow, oh);
  const { logits } = await models.sky({ pixel_values });
  const [, C, lh, lw] = logits.dims as number[];
  const raw = logits.data as Float32Array;
  const plane = lh * lw;
  const skyOut = new Float32Array(plane);
  const subOut = new Float32Array(plane);
  const skySet = new Set(models.skyIds);
  const subSet = new Set(models.subjectIds);
  for (let i = 0; i < plane; i++) {
    let max = -Infinity;
    for (let c = 0; c < C; c++) {
      const v = raw[c * plane + i];
      if (v > max) max = v;
    }
    let sum = 0;
    let skySum = 0;
    let subSum = 0;
    for (let c = 0; c < C; c++) {
      const e = Math.exp(raw[c * plane + i] - max);
      sum += e;
      if (skySet.has(c)) skySum += e;
      else if (subSet.has(c)) subSum += e;
    }
    skyOut[i] = skySum / sum;
    subOut[i] = subSum / sum;
  }
  return {
    sky: { width: lw, height: lh, data: skyOut },
    subject: { width: lw, height: lh, data: subOut }
  };
}

/** Probabilidade de céu (wrapper compatível). */
export async function predictSky(
  tf: TransformersModule,
  models: LoadedModels,
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  shortSide = 512
): Promise<FloatMapLike | null> {
  const res = await predictSemantics(tf, models, rgba, w, h, shortSide);
  return res ? res.sky : null;
}

/** Profundidade relativa (maior = mais perto) da Depth Anything V2. */
export async function predictDepth(
  tf: TransformersModule,
  models: LoadedModels,
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  shortSide = 518
): Promise<FloatMapLike | null> {
  if (!models.depth) return null;
  const [ow, oh] = fitShortSide(w, h, shortSide, 14);
  const pixel_values = toPixelValues(tf, rgba, w, h, ow, oh);
  const out = await models.depth({ pixel_values });
  const pd = out.predicted_depth;
  const dims = pd.dims as number[];
  const dh = dims[dims.length - 2];
  const dw = dims[dims.length - 1];
  return { width: dw, height: dh, data: Float32Array.from(pd.data as Float32Array) };
}
