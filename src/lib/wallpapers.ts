import { WALLPAPER_DEPTH_MANIFEST } from "./wallpaper-depth-manifest";

export type ClockFontStyle =
  | "tall"
  | "modern"
  | "bold"
  | "serif"
  | "mono"
  | "minimal"
  | "oswald"
  | "space"
  | "outfit"
  | "syne"
  | "fraunces"
  | "unbounded"
  | "custom-google";
export type ClockMaterial = "glass" | "solid" | "outline";
export type ClockColorPreset =
  | "auto"
  | "glass"
  | "navy"
  | "ice"
  | "silver"
  | "warm"
  | "rose"
  | "emerald"
  | "custom";

export interface ClockFontOption {
  id: ClockFontStyle;
  label: string;
  sample: string;
  fontFamily: string;
  /** Nome da família no Google Fonts quando carregada sob demanda. */
  googleFamily?: string;
  minWeight: number;
  maxWeight: number;
  defaultWeight: number;
  letterSpacing: string;
  scaleY: number;
  baseScale: number;
}

export const CLOCK_FONT_OPTIONS: ClockFontOption[] = [
  {
    id: "tall",
    label: "Alto",
    sample: "10:57",
    fontFamily: "var(--font-clock-condensed), var(--font-poppins), sans-serif",
    minWeight: 300,
    maxWeight: 800,
    defaultWeight: 600,
    letterSpacing: "-0.02em",
    scaleY: 1.16,
    baseScale: 1
  },
  {
    id: "modern",
    label: "Clássico",
    sample: "10:57",
    fontFamily: "var(--font-jakarta), -apple-system, BlinkMacSystemFont, sans-serif",
    minWeight: 300,
    maxWeight: 800,
    defaultWeight: 700,
    letterSpacing: "-0.04em",
    scaleY: 1.02,
    baseScale: 0.88
  },
  {
    id: "bold",
    label: "Bold",
    sample: "10:57",
    fontFamily: "var(--font-poppins), sans-serif",
    minWeight: 300,
    maxWeight: 800,
    defaultWeight: 800,
    letterSpacing: "-0.05em",
    scaleY: 1.03,
    baseScale: 0.85
  },
  {
    id: "serif",
    label: "Playfair",
    sample: "10:57",
    fontFamily: "var(--font-playfair), Georgia, serif",
    minWeight: 400,
    maxWeight: 800,
    defaultWeight: 600,
    letterSpacing: "-0.03em",
    scaleY: 1.02,
    baseScale: 0.88
  },
  {
    id: "mono",
    label: "Mono",
    sample: "10:57",
    fontFamily: "var(--font-mono), ui-monospace, monospace",
    minWeight: 300,
    maxWeight: 700,
    defaultWeight: 600,
    letterSpacing: "-0.04em",
    scaleY: 1.02,
    baseScale: 0.78
  },
  {
    id: "minimal",
    label: "Minimal",
    sample: "10:57",
    fontFamily: "var(--font-montserrat), sans-serif",
    minWeight: 200,
    maxWeight: 800,
    defaultWeight: 300,
    letterSpacing: "0.02em",
    scaleY: 1.02,
    baseScale: 0.86
  },
  {
    id: "oswald",
    label: "Oswald",
    sample: "10:57",
    fontFamily: '"Oswald", var(--font-clock-condensed), sans-serif',
    googleFamily: "Oswald",
    minWeight: 300,
    maxWeight: 700,
    defaultWeight: 600,
    letterSpacing: "-0.02em",
    scaleY: 1.06,
    baseScale: 0.96
  },
  {
    id: "space",
    label: "Space",
    sample: "10:57",
    fontFamily: '"Space Grotesk", var(--font-jakarta), sans-serif',
    googleFamily: "Space Grotesk",
    minWeight: 300,
    maxWeight: 700,
    defaultWeight: 700,
    letterSpacing: "-0.04em",
    scaleY: 1.02,
    baseScale: 0.88
  },
  {
    id: "outfit",
    label: "Outfit",
    sample: "10:57",
    fontFamily: '"Outfit", var(--font-poppins), sans-serif',
    googleFamily: "Outfit",
    minWeight: 200,
    maxWeight: 800,
    defaultWeight: 700,
    letterSpacing: "-0.03em",
    scaleY: 1.02,
    baseScale: 0.9
  },
  {
    id: "syne",
    label: "Syne",
    sample: "10:57",
    fontFamily: '"Syne", var(--font-poppins), sans-serif',
    googleFamily: "Syne",
    minWeight: 400,
    maxWeight: 800,
    defaultWeight: 700,
    letterSpacing: "-0.04em",
    scaleY: 1.02,
    baseScale: 0.82
  },
  {
    id: "fraunces",
    label: "Fraunces",
    sample: "10:57",
    fontFamily: '"Fraunces", var(--font-playfair), serif',
    googleFamily: "Fraunces",
    minWeight: 300,
    maxWeight: 800,
    defaultWeight: 700,
    letterSpacing: "-0.03em",
    scaleY: 1.02,
    baseScale: 0.88
  },
  {
    id: "unbounded",
    label: "Unbounded",
    sample: "10:57",
    fontFamily: '"Unbounded", var(--font-poppins), sans-serif',
    googleFamily: "Unbounded",
    minWeight: 300,
    maxWeight: 800,
    defaultWeight: 600,
    letterSpacing: "-0.04em",
    scaleY: 1.0,
    baseScale: 0.72
  }
];

export function findClockFontOption(style: ClockFontStyle, customGoogleFont?: string): ClockFontOption {
  if (style === "custom-google" && customGoogleFont?.trim()) {
    const clean = customGoogleFont.trim();
    return {
      id: "custom-google",
      label: clean,
      sample: "10:57",
      fontFamily: `"${clean}", var(--font-poppins), sans-serif`,
      googleFamily: clean,
      minWeight: 200,
      maxWeight: 800,
      defaultWeight: 700,
      letterSpacing: "-0.02em",
      scaleY: 1.02,
      baseScale: 0.88
    };
  }
  return CLOCK_FONT_OPTIONS.find((f) => f.id === style) || CLOCK_FONT_OPTIONS[0];
}

export interface WallpaperPreset {
  id: string;
  name: string;
  src: string;
  /** Miniatura leve usada na grade do seletor. */
  thumbSrc: string;
  /**
   * Máscara alpha do primeiro plano pré-gerada pela Depth Engine
   * (scripts/generate-depth-layers.mjs). Quando ausente, a engine analisa no navegador.
   */
  maskSrc: string | null;
  /** Gradiente de cor do vidro do relógio harmonizado com o céu da imagem */
  clockGradient: string;
  /** Cor sólida harmonizada */
  clockSolid: string;
  clockShadow: string;
}

const PRESET_NAMES: Array<[string, string]> = [
  ["wp-01", "Annapurna Noturno"],
  ["wp-02", "Dolomitas"],
  ["wp-03", "Alpes ao Luar"],
  ["wp-04", "Via Láctea"],
  ["wp-05", "Colinas Estreladas"],
  ["wp-06", "Horizonte"],
  ["wp-07", "Annapurna"],
  ["wp-09", "Dunas Rosé"],
  ["wp-10", "Serra Índigo"],
  ["wp-11", "Âmbar"],
  ["wp-12", "Crepúsculo"]
];

const FALLBACK_GRADIENT = "linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(220,235,250,0.58) 100%)";

export const WALLPAPER_PRESETS: WallpaperPreset[] = PRESET_NAMES.map(([id, name]) => {
  const depth = WALLPAPER_DEPTH_MANIFEST[id];
  return {
    id,
    name,
    src: `/wallpapers/${id}.jpg`,
    thumbSrc: depth?.thumbSrc ?? `/wallpapers/${id}.jpg`,
    maskSrc: depth && depth.mode !== "none" ? depth.maskSrc : null,
    clockGradient: depth?.clockGradient ?? FALLBACK_GRADIENT,
    clockSolid: depth?.clockSolid ?? "rgba(255,255,255,0.92)",
    clockShadow: depth?.clockShadow ?? "0 10px 32px rgba(0,0,0,0.16)"
  };
});

export function findWallpaperPreset(id: string): WallpaperPreset {
  return WALLPAPER_PRESETS.find((w) => w.id === id) || WALLPAPER_PRESETS[0];
}

export const CLOCK_COLOR_PRESETS: Array<{
  id: Exclude<ClockColorPreset, "custom">;
  label: string;
  swatch: string;
  gradient: string;
  solid: string;
  shadow: string;
}> = [
  {
    id: "auto",
    label: "Auto",
    swatch: "linear-gradient(135deg, #ffffff 0%, #93c5fd 50%, #1e3a8a 100%)",
    gradient: "",
    solid: "",
    shadow: "0 10px 32px rgba(0,0,0,0.16)"
  },
  {
    id: "glass",
    label: "Branco",
    swatch: "#ffffff",
    gradient: "linear-gradient(180deg, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.58) 100%)",
    solid: "rgba(255,255,255,0.96)",
    shadow: "0 10px 32px rgba(0,0,0,0.18)"
  },
  {
    id: "navy",
    label: "Marinho",
    swatch: "#0c1e4a",
    gradient: "linear-gradient(180deg, rgba(12,30,74,0.96) 0%, rgba(18,40,94,0.78) 100%)",
    solid: "rgba(12,30,74,0.95)",
    shadow: "0 8px 26px rgba(0,0,0,0.16)"
  },
  {
    id: "ice",
    label: "Gelo",
    swatch: "#bae6fd",
    gradient: "linear-gradient(180deg, rgba(235,250,255,0.96) 0%, rgba(168,228,255,0.64) 100%)",
    solid: "rgba(198,238,255,0.94)",
    shadow: "0 10px 30px rgba(0,0,0,0.16)"
  },
  {
    id: "silver",
    label: "Prata",
    swatch: "#cbd5e1",
    gradient: "linear-gradient(180deg, rgba(226,232,240,0.88) 0%, rgba(176,190,210,0.54) 100%)",
    solid: "rgba(216,224,235,0.92)",
    shadow: "0 12px 34px rgba(0,0,0,0.22)"
  },
  {
    id: "warm",
    label: "Âmbar",
    swatch: "#fed7aa",
    gradient: "linear-gradient(180deg, rgba(255,247,237,0.96) 0%, rgba(253,186,116,0.62) 100%)",
    solid: "rgba(254,215,170,0.94)",
    shadow: "0 10px 30px rgba(0,0,0,0.18)"
  },
  {
    id: "rose",
    label: "Rosé",
    swatch: "#fecdd3",
    gradient: "linear-gradient(180deg, rgba(255,241,242,0.96) 0%, rgba(253,164,175,0.62) 100%)",
    solid: "rgba(254,205,211,0.94)",
    shadow: "0 10px 30px rgba(0,0,0,0.18)"
  },
  {
    id: "emerald",
    label: "Menta",
    swatch: "#a7f3d0",
    gradient: "linear-gradient(180deg, rgba(236,253,245,0.96) 0%, rgba(110,231,183,0.62) 100%)",
    solid: "rgba(167,243,208,0.94)",
    shadow: "0 10px 30px rgba(0,0,0,0.18)"
  }
];

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export interface WallpaperPrefs {
  wallpaperId: string;
  showDepthClock: boolean;
  /** Ativa/desativa a camada de recorte na frente do relógio (Efeito Profundidade) */
  depthEffect: boolean;
  clockStyle: ClockFontStyle;
  /** Nome livre de Google Font quando clockStyle === "custom-google" */
  clockCustomFont?: string;
  /** Peso tipográfico do relógio (200..800, estilo slider de espessura do macOS) */
  clockWeight: number;
  /** Escala do relógio em % (75..130) */
  clockSize: number;
  /** Acabamento visual: Vidro, Sólido ou Contorno */
  clockMaterial: ClockMaterial;
  clockColor: ClockColorPreset;
  /** Cor livre em hex quando clockColor === "custom" */
  clockCustomHex: string;
  /** Opacidade do relógio em % (35..100) */
  clockOpacity: number;
  /** Exibe a data formatada acima do relógio (estilo Lock Screen do macOS) */
  showClockDate: boolean;
  /** Ajuste fino de posição vertical em % (-14 a +14) */
  clockOffsetY: number;
}

export const DEFAULT_WALLPAPER_PREFS: WallpaperPrefs = {
  wallpaperId: "wp-01",
  showDepthClock: true,
  depthEffect: true,
  clockStyle: "tall",
  clockWeight: 600,
  clockSize: 100,
  clockMaterial: "glass",
  clockColor: "auto",
  clockCustomHex: "#ffffff",
  clockOpacity: 100,
  showClockDate: true,
  clockOffsetY: 0
};

export const WALLPAPER_STORAGE_KEY = "thistak_wallpaper_prefs_v2";

const VALID_STYLES = new Set<ClockFontStyle>([
  "tall",
  "modern",
  "bold",
  "serif",
  "mono",
  "minimal",
  "oswald",
  "space",
  "outfit",
  "syne",
  "fraunces",
  "unbounded",
  "custom-google"
]);
const VALID_MATERIALS = new Set<ClockMaterial>(["glass", "solid", "outline"]);

export function loadWallpaperPrefs(): WallpaperPrefs {
  if (typeof window === "undefined") return DEFAULT_WALLPAPER_PREFS;
  try {
    const raw = window.localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_WALLPAPER_PREFS;
    const parsed = JSON.parse(raw) as Partial<WallpaperPrefs>;
    const clockStyle: ClockFontStyle =
      parsed.clockStyle && VALID_STYLES.has(parsed.clockStyle) ? parsed.clockStyle : "tall";
    const clockCustomFont =
      typeof parsed.clockCustomFont === "string" ? parsed.clockCustomFont.trim().slice(0, 48) : undefined;
    const fontOpt = findClockFontOption(clockStyle, clockCustomFont);
    return {
      wallpaperId:
        typeof parsed.wallpaperId === "string" &&
        (parsed.wallpaperId === "custom" || WALLPAPER_PRESETS.some((w) => w.id === parsed.wallpaperId))
          ? parsed.wallpaperId
          : DEFAULT_WALLPAPER_PREFS.wallpaperId,
      showDepthClock:
        typeof parsed.showDepthClock === "boolean" ? parsed.showDepthClock : true,
      depthEffect: typeof parsed.depthEffect === "boolean" ? parsed.depthEffect : true,
      clockStyle,
      clockCustomFont,
      clockWeight:
        typeof parsed.clockWeight === "number"
          ? Math.max(fontOpt.minWeight, Math.min(fontOpt.maxWeight, Math.round(parsed.clockWeight / 100) * 100))
          : fontOpt.defaultWeight,
      clockSize:
        typeof parsed.clockSize === "number" ? Math.max(75, Math.min(130, Math.round(parsed.clockSize))) : 100,
      clockMaterial:
        parsed.clockMaterial && VALID_MATERIALS.has(parsed.clockMaterial) ? parsed.clockMaterial : "glass",
      clockColor:
        parsed.clockColor === "custom" ||
        (parsed.clockColor && CLOCK_COLOR_PRESETS.some((c) => c.id === parsed.clockColor))
          ? parsed.clockColor
          : "auto",
      clockCustomHex:
        typeof parsed.clockCustomHex === "string" && /^#[0-9a-fA-F]{6}$/.test(parsed.clockCustomHex)
          ? parsed.clockCustomHex
          : "#ffffff",
      clockOpacity:
        typeof parsed.clockOpacity === "number"
          ? Math.max(35, Math.min(100, Math.round(parsed.clockOpacity)))
          : 100,
      showClockDate:
        typeof parsed.showClockDate === "boolean" ? parsed.showClockDate : true,
      clockOffsetY:
        typeof parsed.clockOffsetY === "number"
          ? Math.max(-14, Math.min(14, parsed.clockOffsetY))
          : 0
    };
  } catch {
    return DEFAULT_WALLPAPER_PREFS;
  }
}

export function saveWallpaperPrefs(prefs: WallpaperPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignora
  }
}
