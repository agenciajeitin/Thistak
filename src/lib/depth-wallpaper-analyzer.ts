"use client";

export interface DepthAnalysisResult {
  /** Recorte PNG com canal alpha contendo apenas o primeiro plano (montanhas, prédios, pontes, árvores) */
  foregroundDataUrl: string | null;
  /** Se um primeiro plano claro foi detectado para criar o efeito de camada */
  hasDepthSubject: boolean;
  /** Percentual da área ocupada pelo primeiro plano */
  foregroundCoveragePct: number;
  /** Posição vertical recomendada (%) para o relógio encaixar atrás do pico/horizonte */
  clockTopPct: number;
  /** Gradiente CSS harmonizado automaticamente com o céu/cena da imagem */
  autoClockGradient: string;
  /** Cor sólida harmonizada para modos de cor limpa */
  autoClockSolid: string;
  /** Cor da sombra/brilho sutil */
  autoClockShadow: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function rgbDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Analisa automaticamente qualquer foto enviada pelo usuário (montanhas, prédios,
 * pontes, árvores, horizontes) no estilo macOS / iPadOS Depth Effect:
 * 1. Segmenta o céu/fundo superior via flood-fill sensível a bordas (Sobel) + limpeza morfológica.
 * 2. Gera uma camada PNG transparente de primeiro plano com borda suavizada (anti-aliased).
 * 3. Detecta o pico/skyline central para posicionar o relógio exatamente atrás do assunto.
 * 4. Extrai a luminosidade e matiz do céu para harmonizar a cor do relógio automaticamente.
 */
export async function analyzeWallpaperDepth(imageSrc: string): Promise<DepthAnalysisResult> {
  const img = await loadImage(imageSrc);

  // Trabalha em resolução otimizada para o recorte (máx 1280px de largura -> rápido e nítido)
  const maxW = 1280;
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
  const w = Math.max(64, Math.round(img.naturalWidth * scale));
  const h = Math.max(64, Math.round(img.naturalHeight * scale));

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
  if (!srcCtx) {
    return {
      foregroundDataUrl: null,
      hasDepthSubject: false,
      foregroundCoveragePct: 0,
      clockTopPct: 12,
      autoClockGradient: "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(226,236,248,0.52) 100%)",
      autoClockSolid: "rgba(255,255,255,0.90)",
      autoClockShadow: "0 10px 34px rgba(0,0,0,0.18)"
    };
  }
  srcCtx.drawImage(img, 0, 0, w, h);
  const imgData = srcCtx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 1. Cria versão suavizada em baixa resolução (máx 420px) para segmentação ultra-rápida e sem ruído de compressão
  const segMaxW = 420;
  const segScale = w > segMaxW ? segMaxW / w : 1;
  const sw = Math.max(48, Math.round(w * segScale));
  const sh = Math.max(48, Math.round(h * segScale));

  const segCanvas = document.createElement("canvas");
  segCanvas.width = sw;
  segCanvas.height = sh;
  const segCtx = segCanvas.getContext("2d", { willReadFrequently: true })!;
  segCtx.filter = "blur(1px)";
  segCtx.drawImage(srcCanvas, 0, 0, sw, sh);
  const segPixels = segCtx.getImageData(0, 0, sw, sh).data;

  // Mapa de gradiente local (detecção de silhueta de montanhas, prédios, pontes, folhas)
  const grad = new Float32Array(sw * sh);
  for (let y = 1; y < sh - 1; y++) {
    for (let x = 1; x < sw - 1; x++) {
      const idxL = (y * sw + (x - 1)) * 4;
      const idxR = (y * sw + (x + 1)) * 4;
      const idxU = ((y - 1) * sw + x) * 4;
      const idxD = ((y + 1) * sw + x) * 4;

      const gx =
        (Math.abs(segPixels[idxR] - segPixels[idxL]) +
          Math.abs(segPixels[idxR + 1] - segPixels[idxL + 1]) +
          Math.abs(segPixels[idxR + 2] - segPixels[idxL + 2])) /
        3;
      const gy =
        (Math.abs(segPixels[idxD] - segPixels[idxU]) +
          Math.abs(segPixels[idxD + 1] - segPixels[idxU + 1]) +
          Math.abs(segPixels[idxD + 2] - segPixels[idxU + 2])) /
        3;
      grad[y * sw + x] = Math.hypot(gx, gy);
    }
  }

  // Referência de cor do céu no topo (primeiras 8% de altura)
  const topRows = Math.max(4, Math.floor(sh * 0.08));
  let skyR = 0;
  let skyG = 0;
  let skyB = 0;
  let skyCount = 0;
  for (let y = 0; y < topRows; y++) {
    for (let x = 0; x < sw; x++) {
      const p = (y * sw + x) * 4;
      skyR += segPixels[p];
      skyG += segPixels[p + 1];
      skyB += segPixels[p + 2];
      skyCount++;
    }
  }
  skyR /= Math.max(1, skyCount);
  skyG /= Math.max(1, skyCount);
  skyB /= Math.max(1, skyCount);

  // 2. Flood-fill BFS a partir da borda superior (y = 0) para separar céu conectado do primeiro plano
  const isSky = new Uint8Array(sw * sh);
  const queue = new Int32Array(sw * sh);
  let qHead = 0;
  let qTail = 0;

  const maxSkyY = Math.floor(sh * 0.78);
  const stepColorThresh = 21;
  const edgeBarrierThresh = 19;
  const globalSkyDriftMax = 118;

  for (let x = 0; x < sw; x++) {
    isSky[x] = 1;
    queue[qTail++] = x;
  }

  while (qHead < qTail) {
    const pos = queue[qHead++];
    const y = (pos / sw) | 0;
    const x = pos - y * sw;
    const p = pos * 4;
    const r = segPixels[p];
    const g = segPixels[p + 1];
    const b = segPixels[p + 2];

    const neighbors = [
      y + 1 < maxSkyY ? pos + sw : -1,
      x > 0 ? pos - 1 : -1,
      x + 1 < sw ? pos + 1 : -1,
      y > 0 ? pos - sw : -1
    ];

    for (let i = 0; i < 4; i++) {
      const npos = neighbors[i];
      if (npos < 0 || isSky[npos]) continue;

      const np = npos * 4;
      const nr = segPixels[np];
      const ng = segPixels[np + 1];
      const nb = segPixels[np + 2];

      const stepDiff = rgbDist(r, g, b, nr, ng, nb);
      const topDiff = rgbDist(skyR, skyG, skyB, nr, ng, nb);

      if (stepDiff < stepColorThresh && grad[npos] < edgeBarrierThresh && topDiff < globalSkyDriftMax) {
        isSky[npos] = 1;
        queue[qTail++] = npos;
      }
    }
  }

  // 3. Limpeza morfológica 3x3 (remove pontinhos isolados no céu e suaviza micro-falhas)
  const fgMask = new Uint8Array(sw * sh);
  for (let y = 1; y < sh - 1; y++) {
    for (let x = 1; x < sw - 1; x++) {
      let fgNeighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!isSky[(y + dy) * sw + (x + dx)]) fgNeighbors++;
        }
      }
      fgMask[y * sw + x] = fgNeighbors >= 5 ? 255 : 0;
    }
  }
  // Bordas inferiores sempre pertencem ao primeiro plano se a linha acima for foreground
  for (let x = 0; x < sw; x++) {
    fgMask[(sh - 1) * sw + x] = fgMask[(sh - 2) * sw + x];
  }

  // 4. Estatísticas do primeiro plano + detecção do pico/skyline na faixa central (x = 22%..78%)
  let fgPixels = 0;
  for (let i = 0; i < sw * sh; i++) {
    if (fgMask[i] > 128) fgPixels++;
  }
  const fgCoverage = (fgPixels / (sw * sh)) * 100;

  const cxStart = Math.floor(sw * 0.22);
  const cxEnd = Math.floor(sw * 0.78);
  let highestPeakY = sh;
  let medianPeakSum = 0;
  let medianPeakCols = 0;

  for (let x = cxStart; x < cxEnd; x++) {
    for (let y = Math.floor(sh * 0.14); y < sh; y++) {
      if (fgMask[y * sw + x] > 128) {
        if (y < highestPeakY) highestPeakY = y;
        medianPeakSum += y;
        medianPeakCols++;
        break;
      }
    }
  }

  const peakFrac = highestPeakY / sh;
  const avgSkylineFrac = medianPeakCols > 0 ? medianPeakSum / medianPeakCols / sh : 0.62;
  // Posiciona o relógio de modo que a base (~25-32%) fique elegantemente atrás do pico/prédio detectado
  const targetOverlapFrac = peakFrac * 0.65 + avgSkylineFrac * 0.35;
  const clockTopPct = Math.round(Math.max(6, Math.min(25, (targetOverlapFrac - 0.34) * 100)));

  // 5. Extrai a luminosidade do céu atrás do relógio para escolher a cor mais harmoniosa (estilo macOS)
  const skyLum = (0.299 * skyR + 0.587 * skyG + 0.114 * skyB) / 255;
  let autoClockGradient: string;
  let autoClockSolid: string;
  let autoClockShadow: string;

  if (skyLum > 0.72) {
    // Céu muito claro (ex: manhã clara / névoa) -> vidro branco nítido ou azul-gelo suave com sombra delicada
    autoClockGradient =
      "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(228,240,252,0.72) 100%)";
    autoClockSolid = "rgba(255,255,255,0.94)";
    autoClockShadow = "0 10px 30px rgba(15,23,42,0.16)";
  } else if (skyLum > 0.44) {
    // Céu azul/dourado médio (Prints 2 e 3) -> branco luminoso / azul-gelo translúcido
    const tintR = Math.min(255, Math.round(skyR * 0.32 + 185));
    const tintG = Math.min(255, Math.round(skyG * 0.32 + 185));
    const tintB = Math.min(255, Math.round(skyB * 0.32 + 190));
    autoClockGradient = `linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(${tintR},${tintG},${tintB},0.62) 100%)`;
    autoClockSolid = `rgba(${tintR},${tintG},${tintB},0.92)`;
    autoClockShadow = "0 12px 36px rgba(0,0,0,0.18)";
  } else {
    // Céu crepuscular/noturno (Print 4) -> vidro prateado/azulado translúcido elegante
    autoClockGradient =
      "linear-gradient(180deg, rgba(240,245,255,0.88) 0%, rgba(196,214,240,0.48) 100%)";
    autoClockSolid = "rgba(230,238,252,0.84)";
    autoClockShadow = "0 12px 38px rgba(0,0,0,0.28)";
  }

  // Se o primeiro plano for muito pequeno (< 6%) ou cobrir tudo (> 88%), não força recorte artificial
  const hasDepthSubject = fgCoverage >= 6 && fgCoverage <= 88 && peakFrac < 0.85;
  if (!hasDepthSubject) {
    return {
      foregroundDataUrl: null,
      hasDepthSubject: false,
      foregroundCoveragePct: Math.round(fgCoverage),
      clockTopPct: 14,
      autoClockGradient,
      autoClockSolid,
      autoClockShadow
    };
  }

  // 6. Upscale suave da máscara alpha para a resolução final (borda anti-aliased)
  const smallMaskCanvas = document.createElement("canvas");
  smallMaskCanvas.width = sw;
  smallMaskCanvas.height = sh;
  const smallMaskCtx = smallMaskCanvas.getContext("2d")!;
  const smallMaskImg = smallMaskCtx.createImageData(sw, sh);
  for (let i = 0; i < sw * sh; i++) {
    const a = fgMask[i];
    smallMaskImg.data[i * 4] = 255;
    smallMaskImg.data[i * 4 + 1] = 255;
    smallMaskImg.data[i * 4 + 2] = 255;
    smallMaskImg.data[i * 4 + 3] = a;
  }
  smallMaskCtx.putImageData(smallMaskImg, 0, 0);

  const fullMaskCanvas = document.createElement("canvas");
  fullMaskCanvas.width = w;
  fullMaskCanvas.height = h;
  const fullMaskCtx = fullMaskCanvas.getContext("2d", { willReadFrequently: true })!;
  fullMaskCtx.imageSmoothingEnabled = true;
  fullMaskCtx.imageSmoothingQuality = "high";
  fullMaskCtx.filter = "blur(1.2px)";
  fullMaskCtx.drawImage(smallMaskCanvas, 0, 0, w, h);
  const fullMaskData = fullMaskCtx.getImageData(0, 0, w, h).data;

  // Aplica a máscara alpha suavizada na imagem original para gerar a camada de primeiro plano
  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    outImg.data[p] = data[p];
    outImg.data[p + 1] = data[p + 1];
    outImg.data[p + 2] = data[p + 2];
    outImg.data[p + 3] = fullMaskData[p + 3];
  }
  outCtx.putImageData(outImg, 0, 0);

  return {
    foregroundDataUrl: outCanvas.toDataURL("image/png"),
    hasDepthSubject: true,
    foregroundCoveragePct: Math.round(fgCoverage),
    clockTopPct,
    autoClockGradient,
    autoClockSolid,
    autoClockShadow
  };
}
