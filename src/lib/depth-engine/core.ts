/**
 * thistakOS® Depth Engine — núcleo puro (sem DOM, sem dependências).
 *
 * Roda igual no navegador (Web Worker) e no Node (script de pré-geração dos presets).
 * Recebe a imagem + mapas de IA (probabilidade de céu da SegFormer e profundidade da
 * Depth Anything) e devolve uma máscara alpha de primeiro plano com bordas refinadas
 * por Guided Filter colorido em duas escalas, no estilo do Depth Effect do macOS / iPadOS.
 *
 * IMPORTANTE: manter este arquivo sem imports e sem sintaxe TS não-apagável
 * (enum, namespace, parameter properties) — o Node executa direto via type stripping.
 */

export interface FloatMap {
  width: number;
  height: number;
  data: Float32Array;
}

export type MatteMode = "sky" | "subject" | "depth" | "none";

export interface MatteInput {
  width: number;
  height: number;
  /** RGBA 8-bit na resolução de trabalho (width × height). */
  rgba: Uint8ClampedArray | Uint8Array;
  /** Probabilidade de céu 0..1 (qualquer resolução). */
  sky: FloatMap | null;
  /** Probabilidade de assunto semântico de primeiro plano 0..1 (pessoas, objetos, plantas, arquitetura). */
  subject?: FloatMap | null;
  /** Profundidade relativa (maior = mais perto), qualquer resolução e escala. */
  depth: FloatMap | null;
}

export interface MatteResult {
  width: number;
  height: number;
  /** Alpha 0..255 do primeiro plano (width × height). */
  alpha: Uint8Array;
  mode: MatteMode;
  skyFraction: number;
  coverage: number;
}

export interface ClockColors {
  gradient: string;
  solid: string;
  shadow: string;
  skyLuminance: number;
}

/* -------------------------------------------------------------------------- */
/* Utilitários numéricos                                                      */
/* -------------------------------------------------------------------------- */

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function resizeBilinear(src: FloatMap, w: number, h: number): FloatMap {
  const out = new Float32Array(w * h);
  const sx = src.width / w;
  const sy = src.height / h;
  const sw = src.width;
  const shMax = src.height - 1;
  const swMax = src.width - 1;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(shMax, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(shMax, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(swMax, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(swMax, x0 + 1);
      const tx = fx - x0;
      const a = src.data[y0 * sw + x0];
      const b = src.data[y0 * sw + x1];
      const c = src.data[y1 * sw + x0];
      const d = src.data[y1 * sw + x1];
      out[y * w + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    }
  }
  return { width: w, height: h, data: out };
}

/** Redução por média de área (sem aliasing), usada para o guia da escala média. */
export function downsampleArea(src: Float32Array, w: number, h: number, nw: number, nh: number): Float32Array {
  const out = new Float32Array(nw * nh);
  const fx = w / nw;
  const fy = h / nh;
  for (let y = 0; y < nh; y++) {
    const ys = Math.floor(y * fy);
    const ye = Math.max(ys + 1, Math.min(h, Math.floor((y + 1) * fy)));
    for (let x = 0; x < nw; x++) {
      const xs = Math.floor(x * fx);
      const xe = Math.max(xs + 1, Math.min(w, Math.floor((x + 1) * fx)));
      let acc = 0;
      for (let yy = ys; yy < ye; yy++) {
        const row = yy * w;
        for (let xx = xs; xx < xe; xx++) acc += src[row + xx];
      }
      out[y * nw + x] = acc / ((ye - ys) * (xe - xs));
    }
  }
  return out;
}

/** Média em janela (2r+1)² com bordas normalizadas — O(N) independente do raio. */
export function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    const initEnd = Math.min(r, w - 1);
    for (let x = 0; x <= initEnd; x++) acc += src[row + x];
    for (let x = 0; x < w; x++) {
      if (x > 0) {
        const xa = x + r;
        const xr = x - r - 1;
        if (xa < w) acc += src[row + xa];
        if (xr >= 0) acc -= src[row + xr];
      }
      const cnt = Math.min(x + r, w - 1) - Math.max(x - r, 0) + 1;
      tmp[row + x] = acc / cnt;
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    const initEnd = Math.min(r, h - 1);
    for (let y = 0; y <= initEnd; y++) acc += tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      if (y > 0) {
        const ya = y + r;
        const yr = y - r - 1;
        if (ya < h) acc += tmp[ya * w + x];
        if (yr >= 0) acc -= tmp[yr * w + x];
      }
      const cnt = Math.min(y + r, h - 1) - Math.max(y - r, 0) + 1;
      out[y * w + x] = acc / cnt;
    }
  }
  return out;
}

function mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] * b[i];
  return out;
}

/**
 * Guided Filter colorido (He et al.). Faz a máscara "grudar" nas bordas reais da foto
 * (cristas de montanha, torres, galhos) mesmo quando a máscara de entrada é borrada.
 */
export function guidedFilterColor(
  Ir: Float32Array,
  Ig: Float32Array,
  Ib: Float32Array,
  p: Float32Array,
  w: number,
  h: number,
  r: number,
  eps: number
): Float32Array {
  const n = w * h;
  const mR = boxMean(Ir, w, h, r);
  const mG = boxMean(Ig, w, h, r);
  const mB = boxMean(Ib, w, h, r);
  const mP = boxMean(p, w, h, r);
  const mRP = boxMean(mul(Ir, p), w, h, r);
  const mGP = boxMean(mul(Ig, p), w, h, r);
  const mBP = boxMean(mul(Ib, p), w, h, r);
  const vRR = boxMean(mul(Ir, Ir), w, h, r);
  const vRG = boxMean(mul(Ir, Ig), w, h, r);
  const vRB = boxMean(mul(Ir, Ib), w, h, r);
  const vGG = boxMean(mul(Ig, Ig), w, h, r);
  const vGB = boxMean(mul(Ig, Ib), w, h, r);
  const vBB = boxMean(mul(Ib, Ib), w, h, r);

  const aR = new Float32Array(n);
  const aG = new Float32Array(n);
  const aB = new Float32Array(n);
  const bb = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const mr = mR[i];
    const mg = mG[i];
    const mb = mB[i];
    const mp = mP[i];
    const cR = mRP[i] - mr * mp;
    const cG = mGP[i] - mg * mp;
    const cB = mBP[i] - mb * mp;
    const rr = vRR[i] - mr * mr + eps;
    const rg = vRG[i] - mr * mg;
    const rb = vRB[i] - mr * mb;
    const gg = vGG[i] - mg * mg + eps;
    const gb = vGB[i] - mg * mb;
    const b2 = vBB[i] - mb * mb + eps;
    // Inversa da matriz simétrica 3x3
    const i00 = gg * b2 - gb * gb;
    const i01 = gb * rb - rg * b2;
    const i02 = rg * gb - gg * rb;
    const i11 = rr * b2 - rb * rb;
    const i12 = rb * rg - rr * gb;
    const i22 = rr * gg - rg * rg;
    const det = rr * i00 + rg * i01 + rb * i02;
    const inv = det !== 0 ? 1 / det : 0;
    const ar = (i00 * cR + i01 * cG + i02 * cB) * inv;
    const ag = (i01 * cR + i11 * cG + i12 * cB) * inv;
    const ab = (i02 * cR + i12 * cG + i22 * cB) * inv;
    aR[i] = ar;
    aG[i] = ag;
    aB[i] = ab;
    bb[i] = mp - ar * mr - ag * mg - ab * mb;
  }

  const maR = boxMean(aR, w, h, r);
  const maG = boxMean(aG, w, h, r);
  const maB = boxMean(aB, w, h, r);
  const mbb = boxMean(bb, w, h, r);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    q[i] = maR[i] * Ir[i] + maG[i] * Ig[i] + maB[i] * Ib[i] + mbb[i];
  }
  return q;
}

/** Normaliza profundidade pelos percentis 2–98 para 0..1. */
function normalizeRobust(data: Float32Array): Float32Array {
  const sorted = Float32Array.from(data).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)];
  const hi = sorted[Math.floor(sorted.length * 0.98)];
  const range = hi - lo || 1;
  const out = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = clamp01((data[i] - lo) / range);
  return out;
}

/** Limiar de Otsu em 0..1; devolve também a separabilidade (0..1). */
function otsu(data: Float32Array): { threshold: number; separability: number } {
  const bins = 128;
  const hist = new Float64Array(bins);
  let mean = 0;
  for (let i = 0; i < data.length; i++) {
    const b = Math.min(bins - 1, Math.floor(data[i] * bins));
    hist[b]++;
    mean += data[i];
  }
  const total = data.length;
  mean /= total;
  let variance = 0;
  for (let i = 0; i < data.length; i++) variance += (data[i] - mean) ** 2;
  variance /= total;

  let wB = 0;
  let sumB = 0;
  let sumAll = 0;
  for (let b = 0; b < bins; b++) sumAll += hist[b] * ((b + 0.5) / bins);
  let best = 0;
  let bestT = 0.5;
  for (let b = 0; b < bins; b++) {
    wB += hist[b];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += hist[b] * ((b + 0.5) / bins);
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = (wB / total) * (wF / total) * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      bestT = (b + 1) / bins;
    }
  }
  return { threshold: bestT, separability: variance > 0 ? best / variance : 0 };
}

/**
 * Remove ilhas soltas de primeiro plano (estrelas, pássaros, ruído de nuvem) e
 * fecha furos minúsculos dentro do assunto. Opera sobre a máscara binária.
 */
function cleanupIslands(fg: Float32Array, w: number, h: number, allowFloating = false): void {
  const n = w * h;
  const labels = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);

  const process = (isFgPass: boolean) => {
    labels.fill(-1);
    for (let start = 0; start < n; start++) {
      const inSet = isFgPass ? fg[start] >= 0.5 : fg[start] < 0.5;
      if (!inSet || labels[start] !== -1) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      labels[start] = start;
      let touchesBottom = false;
      let touchesTop = false;
      let touchesSideLow = false;
      while (head < tail) {
        const pos = queue[head++];
        const y = (pos / w) | 0;
        const x = pos - y * w;
        if (y === h - 1) touchesBottom = true;
        if (y === 0) touchesTop = true;
        if ((x === 0 || x === w - 1) && y > h * 0.35) touchesSideLow = true;
        const nb = [y > 0 ? pos - w : -1, y < h - 1 ? pos + w : -1, x > 0 ? pos - 1 : -1, x < w - 1 ? pos + 1 : -1];
        for (let k = 0; k < 4; k++) {
          const q = nb[k];
          if (q < 0 || labels[q] !== -1) continue;
          const qIn = isFgPass ? fg[q] >= 0.5 : fg[q] < 0.5;
          if (!qIn) continue;
          labels[q] = start;
          queue[tail++] = q;
        }
      }
      const area = tail;
      let remove: boolean;
      if (isFgPass) {
        if (allowFloating) {
          // Em fotos sem céu/horizonte, objetos podem flutuar no centro (ex: flor, luminária, retrato)
          remove = area < n * 0.008;
        } else {
          // Primeiro plano válido: ancorado embaixo/laterais ou grande o suficiente
          remove = !(touchesBottom || touchesSideLow || area > n * 0.015);
        }
      } else {
        // Furo minúsculo totalmente cercado pelo assunto
        remove = !touchesTop && area < n * 0.0006;
      }
      if (remove) {
        const v = isFgPass ? 0 : 1;
        for (let i = 0; i < tail; i++) fg[queue[i]] = v;
      }
    }
  };

  process(true);
  process(false);
}

/** Calcula o percentil p (0..1) de um array de valores. */
function percentile(values: number[], p: number): number {
  if (!values.length) return 0.5;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

/* -------------------------------------------------------------------------- */
/* Pipeline principal                                                          */
/* -------------------------------------------------------------------------- */

export function buildDepthMatte(input: MatteInput): MatteResult {
  const W = input.width;
  const H = input.height;
  const N = W * H;
  const Ir = new Float32Array(N);
  const Ig = new Float32Array(N);
  const Ib = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    Ir[i] = input.rgba[i * 4] / 255;
    Ig[i] = input.rgba[i * 4 + 1] / 255;
    Ib[i] = input.rgba[i * 4 + 2] / 255;
  }

  // ---------- Escala média (~640px): decisão semântica + primeira passada ----------
  const midW = Math.min(W, 640);
  const midH = Math.max(1, Math.round((H * midW) / W));
  const n = midW * midH;
  const mR = downsampleArea(Ir, W, H, midW, midH);
  const mG = downsampleArea(Ig, W, H, midW, midH);
  const mB = downsampleArea(Ib, W, H, midW, midH);

  const sky = input.sky ? resizeBilinear(input.sky, midW, midH).data : null;
  const subject = input.subject ? resizeBilinear(input.subject, midW, midH).data : null;
  const depth = input.depth ? normalizeRobust(resizeBilinear(input.depth, midW, midH).data) : null;

  let skyFraction = 0;
  if (sky) {
    let c = 0;
    for (let i = 0; i < n; i++) if (sky[i] > 0.5) c++;
    skyFraction = c / n;
  }

  let mode: MatteMode = "none";
  const fg = new Float32Array(n);

  if (sky && skyFraction >= 0.04) {
    mode = "sky";
    // Profundidade de referência do céu certo vs. do assunto certo
    let dS = 0;
    let cS = 0;
    let dF = 0;
    let cF = 0;
    if (depth) {
      for (let i = 0; i < n; i++) {
        if (sky[i] > 0.92) {
          dS += depth[i];
          cS++;
        } else if (sky[i] < 0.08) {
          dF += depth[i];
          cF++;
        }
      }
    }
    const useDepth = depth && cS > n * 0.01 && cF > n * 0.01 && dF / cF - dS / cS > 0.08;
    const refS = cS ? dS / cS : 0;
    const refF = cF ? dF / cF : 1;
    for (let i = 0; i < n; i++) {
      let f = 1 - sky[i];
      if (useDepth && sky[i] > 0.12 && sky[i] < 0.88) {
        // Zona incerta da SegFormer: a profundidade desempata
        const fd = clamp01((depth![i] - refS) / (refF - refS));
        f = f * 0.45 + fd * 0.55;
      }
      fg[i] = f;
    }
  } else {
    // Sem céu/montanha: cria profundidade a partir dos elementos reais da imagem
    const topBandY = Math.max(2, Math.floor(midH * 0.18));
    const topX0 = Math.floor(midW * 0.18);
    const topX1 = Math.floor(midW * 0.82);

    // Nível 2: Assunto semântico (pessoas, objetos, arquitetura, plantas, veículos) + profundidade
    if (subject) {
      let subCount = 0;
      let topSubCount = 0;
      let topPixels = 0;
      for (let y = 0; y < midH; y++) {
        for (let x = 0; x < midW; x++) {
          const i = y * midW + x;
          const isSub = subject[i] > 0.5;
          if (isSub) subCount++;
          if (y < topBandY && x >= topX0 && x < topX1) {
            topPixels++;
            if (isSub) topSubCount++;
          }
        }
      }
      const subFrac = subCount / n;
      const topFree = 1 - topSubCount / Math.max(1, topPixels);
      if (subFrac >= 0.06 && subFrac <= 0.72 && topFree >= 0.2) {
        mode = "subject";
        if (depth) {
          // Combina a máscara semântica com a proximidade da Depth Anything
          const { threshold } = otsu(depth);
          for (let i = 0; i < n; i++) {
            const s = subject[i];
            const dNear = smoothstep(threshold - 0.14, threshold + 0.14, depth[i]);
            fg[i] = s > 0.7 ? Math.max(s, dNear * 0.85) : s * 0.65 + dNear * s * 0.35;
          }
        } else {
          for (let i = 0; i < n; i++) fg[i] = subject[i];
        }
      }
    }

    // Nível 3: Camada frontal por profundidade (interiores, abstratos, 3D, florestas, macro)
    if (mode === "none" && depth) {
      const { threshold: otsuT, separability } = otsu(depth);
      const topVals: number[] = [];
      for (let y = 0; y < topBandY; y++) {
        for (let x = topX0; x < topX1; x++) topVals.push(depth[y * midW + x]);
      }
      const pTop75 = percentile(topVals, 0.75);
      const sortedAll = Float32Array.from(depth).sort();
      const p90 = sortedAll[Math.floor(n * 0.9)];
      const p10 = sortedAll[Math.floor(n * 0.1)];
      const depthSpread = p90 - p10;

      if (depthSpread > 0.15 && (separability >= 0.18 || p90 - pTop75 > 0.1)) {
        // Escolhe um plano de corte que mantém o topo limpo e destaca os elementos mais próximos
        let cut = Math.max(otsuT, Math.min(0.82, pTop75 + 0.04));
        // Garante cobertura útil (entre 14% e 60%) para o relógio encaixar atrás do plano frontal
        let covEst = 0;
        for (let i = 0; i < n; i++) if (depth[i] >= cut) covEst++;
        covEst /= n;
        if (covEst < 0.14) cut = sortedAll[Math.floor(n * 0.72)]; // top ~28% mais próximos
        else if (covEst > 0.62) cut = sortedAll[Math.floor(n * 0.55)]; // top ~45% mais próximos

        // Verifica se a faixa superior continua com espaço legível para o relógio
        let topBlocked = 0;
        for (let k = 0; k < topVals.length; k++) if (topVals[k] >= cut) topBlocked++;
        if (topBlocked / Math.max(1, topVals.length) < 0.75) {
          mode = "depth";
          for (let i = 0; i < n; i++) fg[i] = smoothstep(cut - 0.06, cut + 0.06, depth[i]);
        }
      }
    }
  }

  if (mode === "none") {
    return { width: W, height: H, alpha: new Uint8Array(N), mode, skyFraction, coverage: 0 };
  }

  cleanupIslands(fg, midW, midH, mode !== "sky");

  const midR = Math.max(2, Math.round(midW / 150));
  const midQ = guidedFilterColor(mR, mG, mB, fg, midW, midH, midR, 1.2e-3);
  for (let i = 0; i < n; i++) midQ[i] = smoothstep(0.3, 0.7, midQ[i]);

  // ---------- Escala cheia: segunda passada para bordas nítidas ----------
  const up = resizeBilinear({ width: midW, height: midH, data: midQ }, W, H).data;
  const fullR = Math.max(3, Math.round(W / 360));
  const q = guidedFilterColor(Ir, Ig, Ib, up, W, H, fullR, 2.5e-4);

  const alpha = new Uint8Array(N);
  let cov = 0;
  for (let i = 0; i < N; i++) {
    const a = smoothstep(0.22, 0.78, q[i]);
    alpha[i] = Math.round(a * 255);
    cov += a;
  }

  return { width: W, height: H, alpha, mode, skyFraction, coverage: cov / N };
}

/* -------------------------------------------------------------------------- */
/* Cores automáticas do relógio (harmonizadas com o céu atrás dele)            */
/* -------------------------------------------------------------------------- */

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
  ];
}

export function deriveClockColors(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  alpha: Uint8Array | null
): ClockColors {
  let skyR = 0;
  let skyG = 0;
  let skyB = 0;
  let skyC = 0;
  let fgR = 0;
  let fgG = 0;
  let fgB = 0;
  let fgW = 0;

  const x0 = Math.floor(w * 0.18);
  const x1 = Math.floor(w * 0.82);
  const ySkyEnd = Math.floor(h * 0.48);
  const yFgStart = Math.floor(h * 0.22);
  const yFgEnd = Math.floor(h * 0.88);
  const step = Math.max(1, Math.floor(w / 280));

  for (let y = Math.floor(h * 0.04); y < yFgEnd; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = y * w + x;
      const r = rgba[i * 4];
      const g = rgba[i * 4 + 1];
      const b = rgba[i * 4 + 2];
      const a = alpha ? alpha[i] : 0;

      if (y < ySkyEnd && a <= 40) {
        skyR += r;
        skyG += g;
        skyB += b;
        skyC++;
      } else if (y >= yFgStart && a >= 180) {
        // Pondera mais os pixels com cor rica do assunto (montanha, duna, rocha)
        const [, sat, lit] = rgbToHsl(r, g, b);
        const weight = 0.25 + sat * 1.4 + (lit > 0.08 && lit < 0.85 ? 0.35 : 0);
        fgR += r * weight;
        fgG += g * weight;
        fgB += b * weight;
        fgW += weight;
      }
    }
  }

  if (!skyC) {
    skyR = 128;
    skyG = 140;
    skyB = 160;
    skyC = 1;
  }
  skyR /= skyC;
  skyG /= skyC;
  skyB /= skyC;

  const hasFg = fgW > 1;
  if (hasFg) {
    fgR /= fgW;
    fgG /= fgW;
    fgB /= fgW;
  } else {
    fgR = skyR;
    fgG = skyG;
    fgB = skyB;
  }

  const skyLum = (0.299 * skyR + 0.587 * skyG + 0.114 * skyB) / 255;
  const [skyH, skyS] = rgbToHsl(skyR, skyG, skyB);
  const [fgH, fgS] = rgbToHsl(fgR, fgG, fgB);

  const rgbaStr = (rgb: [number, number, number], a: number) =>
    `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  // Céu claro / vibrante (ex: Dunas Rosé, Serra Índigo, Âmbar, Crepúsculo, Dolomitas):
  // usa um tom profundo e rico da própria cena (estilo macOS / iOS Lock Screen)
  if (skyLum > 0.62) {
    const useFgHue = hasFg && fgS > 0.14;
    const hBase = useFgHue ? fgH : skyH;
    const sTop = Math.min(0.72, Math.max(0.28, (useFgHue ? fgS : skyS) * 0.9));
    const sBot = Math.min(0.78, sTop + 0.08);
    // Mais escuro quanto mais claro for o céu, garantindo leitura imediata
    const lTop = skyLum > 0.74 ? 0.24 : 0.28;
    const lBot = skyLum > 0.74 ? 0.38 : 0.42;
    const cTop = hslToRgb(hBase, sTop, lTop);
    const cBot = hslToRgb(hBase, sBot, lBot);
    const cSolid = hslToRgb(hBase, sTop, lTop + 0.04);
    return {
      gradient: `linear-gradient(180deg, ${rgbaStr(cTop, 0.94)} 0%, ${rgbaStr(cBot, 0.78)} 100%)`,
      solid: rgbaStr(cSolid, 0.92),
      shadow: "0 10px 28px rgba(255,255,255,0.22)",
      skyLuminance: skyLum
    };
  }

  // Céu médio (ex: Annapurna dia, entardecer suave):
  // tom luminoso tingido pela atmosfera do céu/cena
  if (skyLum > 0.36) {
    const hBase = skyS > 0.12 ? skyH : fgH;
    const sTop = Math.min(0.38, Math.max(0.14, skyS * 0.65));
    const sBot = Math.min(0.55, Math.max(0.24, skyS * 0.95));
    const cTop = hslToRgb(hBase, sTop, 0.94);
    const cBot = hslToRgb(hBase, sBot, 0.78);
    const cSolid = hslToRgb(hBase, sTop, 0.92);
    return {
      gradient: `linear-gradient(180deg, ${rgbaStr(cTop, 0.96)} 0%, ${rgbaStr(cBot, 0.76)} 100%)`,
      solid: rgbaStr(cSolid, 0.94),
      shadow: "0 12px 34px rgba(0,0,0,0.24)",
      skyLuminance: skyLum
    };
  }

  // Céu escuro / noturno (ex: Annapurna Noturno, Alpes ao Luar, Via Láctea, Colinas Estreladas, Horizonte):
  // brilho suave tingido pela paleta real do céu/assunto (nunca branco chapado)
  const useFgAccent = hasFg && fgS > skyS + 0.12 && fgS > 0.2;
  const hBase = useFgAccent ? fgH : skyS > 0.08 ? skyH : fgH;
  const baseSat = useFgAccent ? fgS : Math.max(skyS, fgS * 0.6);
  const sTop = Math.min(0.42, Math.max(0.14, baseSat * 0.65));
  const sBot = Math.min(0.56, Math.max(0.22, baseSat * 0.95));
  const cTop = hslToRgb(hBase, sTop, 0.9);
  const cBot = hslToRgb(hBase, sBot, 0.7);
  const cSolid = hslToRgb(hBase, sTop, 0.88);
  return {
    gradient: `linear-gradient(180deg, ${rgbaStr(cTop, 0.94)} 0%, ${rgbaStr(cBot, 0.72)} 100%)`,
    solid: rgbaStr(cSolid, 0.9),
    shadow: "0 12px 38px rgba(0,0,0,0.34)",
    skyLuminance: skyLum
  };
}

/* -------------------------------------------------------------------------- */
/* Posicionamento do relógio atrás do assunto                                  */
/* -------------------------------------------------------------------------- */

export interface PlacementInput {
  /** Alpha do primeiro plano em baixa resolução (mw × mh), 0..255. */
  mask: Uint8Array | Uint8ClampedArray;
  maskWidth: number;
  maskHeight: number;
  /** Dimensões do container que exibe a imagem em object-fit: cover. */
  viewportWidth: number;
  viewportHeight: number;
  /** Caixa renderizada do relógio (já com scaleY), em px. */
  clockWidth: number;
  clockHeight: number;
  /** Fração da caixa ocupada pelos dígitos (topo/base dos glifos). */
  glyphTopFrac?: number;
  glyphBottomFrac?: number;
  minTopPct?: number;
  maxTopPct?: number;
  /** Fração desejada dos dígitos escondida atrás do assunto. */
  targetOcclusion?: number;
}

export interface PlacementResult {
  topPct: number;
  /** Fator de escala vertical/geral (0.76..1.0) adaptado ao espaço livre da máscara. */
  scaleFactor: number;
  occlusion: number;
  /** true quando existe um assunto real cruzando o relógio. */
  hasOcclusion: boolean;
}

export function computeClockPlacement(p: PlacementInput): PlacementResult {
  const {
    mask,
    maskWidth: mw,
    maskHeight: mh,
    viewportWidth: vw,
    viewportHeight: vh,
    clockWidth: cw,
    clockHeight: ch
  } = p;
  const gTop = p.glyphTopFrac ?? 0.14;
  const gBot = p.glyphBottomFrac ?? 0.86;
  const minTop = p.minTopPct ?? 5;
  const maxTop = p.maxTopPct ?? 34;
  // Regra de UX estilo macOS/iOS: apenas o "pé" dos dígitos (~13-16%) cruza a silhueta
  const target = p.targetOcclusion ?? 0.14;

  // Transformação object-fit: cover (centralizado)
  const s = Math.max(vw / mw, vh / mh);
  const dispW = mw * s;
  const dispH = mh * s;
  const offX = (vw - dispW) / 2;
  const offY = (vh - dispH) / 2;
  const sample = (px: number, py: number): number => {
    const mx = Math.min(mw - 1, Math.max(0, Math.floor((px - offX) / s)));
    const my = Math.min(mh - 1, Math.max(0, Math.floor((py - offY) / s)));
    return mask[my * mw + mx] / 255;
  };

  const cols = 48;
  const rows = 24;
  const scales = [1.0, 0.92, 0.84, 0.76];

  type Candidate = { top: number; scale: number; occ: number; score: number };
  let best: Candidate | null = null;
  let relaxed: Candidate | null = null;
  let fallbackTop = 10;

  for (const scale of scales) {
    const scw = cw * scale;
    const sch = ch * scale;
    const gx0 = (vw - scw) / 2 + scw * 0.03;
    const gx1 = (vw + scw) / 2 - scw * 0.03;

    for (let top = minTop; top <= maxTop; top += 0.5) {
      const y0 = (top / 100) * vh + sch * gTop;
      const y1 = (top / 100) * vh + sch * gBot;
      if (y1 > vh * 0.92) break;

      let occ = 0;
      let occTop = 0;
      let topRows = 0;
      // 4 faixas horizontais (aprox. cada dígito) para nenhum dígito ficar ilegível
      const digitSums = [0, 0, 0, 0];
      const digitCounts = [0, 0, 0, 0];

      for (let ry = 0; ry < rows; ry++) {
        const py = y0 + ((ry + 0.5) / rows) * (y1 - y0);
        let rowSum = 0;
        for (let rx = 0; rx < cols; rx++) {
          const val = sample(gx0 + ((rx + 0.5) / cols) * (gx1 - gx0), py);
          rowSum += val;
          const dIdx = Math.min(3, Math.floor((rx / cols) * 4));
          digitSums[dIdx] += val;
          digitCounts[dIdx]++;
        }
        rowSum /= cols;
        occ += rowSum;
        if (ry < rows * 0.58) {
          occTop += rowSum;
          topRows++;
        }
      }
      occ /= rows;
      occTop /= Math.max(1, topRows);
      const maxDigitOcc = Math.max(
        digitSums[0] / digitCounts[0],
        digitSums[1] / digitCounts[1],
        digitSums[2] / digitCounts[2],
        digitSums[3] / digitCounts[3]
      );

      // Penalidade leve por diminuir escala ou descer demais na tela
      const scalePenalty = (1 - scale) * 0.14;
      const score = Math.abs(occ - target) + top * 0.0012 + scalePenalty + occTop * 0.5;

      // Critério ideal: 58% superiores livres, nenhum dígito engolido, oclusão elegante (7%..24%)
      if (occ >= 0.06 && occ <= 0.24 && occTop <= 0.05 && maxDigitOcc <= 0.38) {
        if (!best || score < best.score) best = { top, scale, occ, score };
      } else if (occ >= 0.05 && occ <= 0.32 && occTop <= 0.2 && maxDigitOcc <= 0.52) {
        // Fallback para torres/objetos verticais estreitos (ex: Golden Gate)
        const rScore = score + occTop * 0.45 + Math.max(0, maxDigitOcc - 0.35) * 0.3;
        if (!relaxed || rScore < relaxed.score) relaxed = { top, scale, occ, score: rScore };
      }
      if (scale === 1.0 && occ < 0.02) fallbackTop = Math.min(fallbackTop, top);
    }
  }

  const chosen = best ?? relaxed;
  if (!chosen) {
    return {
      topPct: Math.min(12, Math.max(minTop, fallbackTop)),
      scaleFactor: 1,
      occlusion: 0,
      hasOcclusion: false
    };
  }
  return {
    topPct: chosen.top,
    scaleFactor: chosen.scale,
    occlusion: chosen.occ,
    hasOcclusion: true
  };
}
