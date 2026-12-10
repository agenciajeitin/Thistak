#!/usr/bin/env node
/**
 * Pré-gera as camadas de profundidade dos wallpapers do thistakOS®.
 *
 *   node scripts/generate-depth-layers.mjs --download   # baixa os modelos (precisa de rede)
 *   node scripts/generate-depth-layers.mjs              # processa tudo offline
 *   node scripts/generate-depth-layers.mjs --only wp-08 --preview ./tmp/previews
 *
 * Para cada public/wallpapers/wp-XX.jpg:
 *  - guarda o original em assets/wallpapers-original/ (só na primeira vez)
 *  - SegFormer-B4 (céu) + Depth Anything V2 (profundidade) + Guided Filter -> máscara alpha
 *  - grava public/wallpapers/depth/wp-XX.png (máscara), wallpaper otimizado (≤3840px) e thumb
 *  - escreve src/lib/wallpaper-depth-manifest.ts com cores automáticas e metadados
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as tf from "@huggingface/transformers";
import { buildDepthMatte, deriveClockColors, computeClockPlacement } from "../src/lib/depth-engine/core.ts";
import { loadDepthModels, predictSemantics, predictDepth, SKY_MODEL_OFFLINE } from "../src/lib/depth-engine/inference.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

tf.env.cacheDir = process.env.HF_CACHE_DIR || path.join(ROOT, "node_modules", ".cache", "thistak-hf");
tf.env.allowRemoteModels = flag("--download");

const WALL_DIR = path.join(ROOT, "public", "wallpapers");
const ORIG_DIR = path.join(ROOT, "assets", "wallpapers-original");
const DEPTH_DIR = path.join(WALL_DIR, "depth");
const THUMB_DIR = path.join(WALL_DIR, "thumbs");
const MANIFEST = path.join(ROOT, "src", "lib", "wallpaper-depth-manifest.ts");
const WORK_W = 2560;
const MAX_WALL_W = 3840;

const models = await loadDepthModels(tf, { skyModel: SKY_MODEL_OFFLINE, device: "cpu", skyDtype: "fp32", depthDtype: "fp32" });
if (!models.sky || !models.depth) {
  console.error("Modelos indisponíveis. Rode antes com --download.");
  process.exit(1);
}
if (flag("--download")) {
  console.log("Modelos prontos em", tf.env.cacheDir);
  process.exit(0);
}

for (const d of [ORIG_DIR, DEPTH_DIR, THUMB_DIR]) fs.mkdirSync(d, { recursive: true });

const only = opt("--only");
const previewDir = opt("--preview");
if (previewDir) fs.mkdirSync(previewDir, { recursive: true });

const ids = fs
  .readdirSync(WALL_DIR)
  .filter((f) => /^wp-\d+\.jpg$/.test(f))
  .map((f) => f.replace(".jpg", ""))
  .filter((id) => !only || only.split(",").includes(id))
  .sort();

const existing = fs.existsSync(MANIFEST) ? fs.readFileSync(MANIFEST, "utf8") : "";
const manifest = {};
const prevMatch = existing.match(/= (\{[\s\S]*\});/);
if (prevMatch) Object.assign(manifest, JSON.parse(prevMatch[1]));

for (const id of ids) {
  const t0 = Date.now();
  const publicFile = path.join(WALL_DIR, `${id}.jpg`);
  const origFile = path.join(ORIG_DIR, `${id}.jpg`);
  if (!fs.existsSync(origFile)) fs.copyFileSync(publicFile, origFile);

  const meta = await sharp(origFile).metadata();
  const { data, info } = await sharp(origFile)
    .resize({ width: Math.min(WORK_W, meta.width), withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const rgba = new Uint8Array(data.buffer, data.byteOffset, data.length);

  const sem = await predictSemantics(tf, models, rgba, W, H, 640);
  const depth = await predictDepth(tf, models, rgba, W, H, 518);
  const matte = buildDepthMatte({ width: W, height: H, rgba, sky: sem?.sky ?? null, subject: sem?.subject ?? null, depth });
  const colors = deriveClockColors(rgba, W, H, matte.alpha);

  // Máscara: branco + alpha (usada como CSS mask-image)
  const ga = Buffer.alloc(W * H * 2);
  for (let i = 0; i < W * H; i++) {
    ga[i * 2] = 255;
    ga[i * 2 + 1] = matte.alpha[i];
  }
  await sharp(ga, { raw: { width: W, height: H, channels: 2 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(path.join(DEPTH_DIR, `${id}.png`));

  // Wallpaper otimizado + thumb (sem .rotate() para não aplicar tag EXIF quebrada em wp-02)
  await sharp(origFile)
    .resize({ width: Math.min(MAX_WALL_W, meta.width), withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toFile(publicFile + ".tmp");
  fs.renameSync(publicFile + ".tmp", publicFile);
  await sharp(origFile)
    .resize(640, 400, { fit: "cover" })
    .jpeg({ quality: 78, mozjpeg: true })
    .toFile(path.join(THUMB_DIR, `${id}.jpg`));

  manifest[id] = {
    maskSrc: `/wallpapers/depth/${id}.png`,
    thumbSrc: `/wallpapers/thumbs/${id}.jpg`,
    width: W,
    height: H,
    mode: matte.mode,
    coverage: Math.round(matte.coverage * 1000) / 1000,
    skyFraction: Math.round(matte.skyFraction * 1000) / 1000,
    clockGradient: colors.gradient,
    clockSolid: colors.solid,
    clockShadow: colors.shadow
  };

  if (previewDir) await writePreview(id, rgba, W, H, matte.alpha, colors, previewDir);
  console.log(
    `${id}: ${matte.mode} sky=${(matte.skyFraction * 100).toFixed(1)}% fg=${(matte.coverage * 100).toFixed(1)}% ` +
      `(${((Date.now() - t0) / 1000).toFixed(1)}s)`
  );
}

const header = `// Gerado por scripts/generate-depth-layers.mjs — não editar à mão.\n`;
const body =
  `export interface WallpaperDepthEntry {\n  maskSrc: string;\n  thumbSrc: string;\n  width: number;\n  height: number;\n  mode: "sky" | "subject" | "depth" | "none";\n  coverage: number;\n  skyFraction: number;\n  clockGradient: string;\n  clockSolid: string;\n  clockShadow: string;\n}\n\n` +
  `export const WALLPAPER_DEPTH_MANIFEST: Record<string, WallpaperDepthEntry> = ${JSON.stringify(manifest, null, 2)};\n`;
fs.writeFileSync(MANIFEST, header + body);
console.log("Manifesto atualizado:", path.relative(ROOT, MANIFEST));

/* ------------------------------------------------------------------------ */

async function writePreview(id, rgba, W, H, alpha, colors, dir) {
  const VW = 1600;
  const VH = 1000; // 16:10 (MacBook)
  const fs_ = Math.min(310, Math.max(132, VW * 0.24));
  const clockH = fs_ * 1.16;
  const clockW = fs_ * 2.05;

  const mw = 320;
  const mh = Math.round((H * mw) / W);
  const maskPath = path.join(DEPTH_DIR, `${id}.png`);
  const { data: smallRgba, info: smallInfo } = await sharp(maskPath)
    .resize(mw, mh, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const small = new Uint8Array(smallInfo.width * smallInfo.height);
  for (let i = 0; i < small.length; i++) small[i] = smallRgba[i * 4 + 3];
  const place = computeClockPlacement({
    mask: small,
    maskWidth: smallInfo.width,
    maskHeight: smallInfo.height,
    viewportWidth: VW,
    viewportHeight: VH,
    clockWidth: clockW,
    clockHeight: clockH
  });

  const base = await sharp(Buffer.from(rgba), { raw: { width: W, height: H, channels: 4 } })
    .resize(VW, VH, { fit: "cover" })
    .removeAlpha()
    .png()
    .toBuffer();
  const resizedRgb = await sharp(Buffer.from(rgba), { raw: { width: W, height: H, channels: 4 } })
    .resize(VW, VH, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer();
  const resizedMaskRgba = await sharp(maskPath)
    .resize(VW, VH, { fit: "cover" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const fgRgba = Buffer.alloc(VW * VH * 4);
  for (let i = 0; i < VW * VH; i++) {
    fgRgba[i * 4] = resizedRgb[i * 3];
    fgRgba[i * 4 + 1] = resizedRgb[i * 3 + 1];
    fgRgba[i * 4 + 2] = resizedRgb[i * 3 + 2];
    fgRgba[i * 4 + 3] = resizedMaskRgba[i * 4 + 3];
  }
  const fgLayer = await sharp(fgRgba, { raw: { width: VW, height: VH, channels: 4 } })
    .png()
    .toBuffer();
  const top = (place.topPct / 100) * VH;
  const m = colors.gradient.match(/rgba?\([^)]+\)/g) || ["#fff", "#ddd"];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${VW}" height="${VH}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset="1" stop-color="${m[1]}"/></linearGradient></defs>
    <g transform="translate(0 ${top}) scale(1 1.16)">
      <text x="${VW / 2}" y="${fs_ * 0.86}" font-family="Bahnschrift, Arial Narrow, sans-serif" font-weight="700" font-stretch="condensed"
        font-size="${fs_}" text-anchor="middle" fill="url(#g)">10:57</text>
    </g></svg>`;
  const maskVis = await sharp(Buffer.from(alpha), { raw: { width: W, height: H, channels: 1 } })
    .resize(VW / 4, VH / 4, { fit: "cover" })
    .png()
    .toBuffer();
  await sharp(base)
    .composite([
      { input: Buffer.from(svg) },
      { input: fgLayer },
      { input: maskVis, left: VW - VW / 4 - 12, top: VH - VH / 4 - 12 }
    ])
    .jpeg({ quality: 82 })
    .toFile(path.join(dir, `${id}.jpg`));
  console.log(`   preview top=${place.topPct}% occ=${(place.occlusion * 100).toFixed(0)}% ok=${place.hasOcclusion}`);
}
