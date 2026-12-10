"use client";

const loadedFamilies = new Set<string>();

/**
 * Carrega dinamicamente qualquer fonte do Google Fonts sob demanda (sem pesar no carregamento inicial).
 */
export function loadGoogleFont(family: string): void {
  if (typeof document === "undefined") return;
  const clean = family.trim();
  if (!clean) return;
  const key = clean.toLowerCase();
  if (loadedFamilies.has(key)) return;
  loadedFamilies.add(key);

  const encoded = encodeURIComponent(clean).replace(/%20/g, "+");
  const id = `gfont-${key.replace(/[^a-z0-9]+/g, "-")}`;
  if (document.getElementById(id)) return;

  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encoded}:wght@200;300;400;500;600;700;800;900&display=swap`;
  document.head.appendChild(link);
}

export interface SystemFontOption {
  id: string;
  label: string;
  family: string;
  /** true se já é carregada pelo next/font no layout.tsx */
  builtin?: boolean;
  cssVar?: string;
}

export const SYSTEM_FONT_OPTIONS: SystemFontOption[] = [
  { id: "poppins", label: "Poppins", family: "Poppins", builtin: true, cssVar: "var(--font-poppins)" },
  { id: "jakarta", label: "Plus Jakarta", family: "Plus Jakarta Sans", builtin: true, cssVar: "var(--font-jakarta)" },
  { id: "inter", label: "Inter", family: "Inter" },
  { id: "outfit", label: "Outfit", family: "Outfit" },
  { id: "dm-sans", label: "DM Sans", family: "DM Sans" },
  { id: "manrope", label: "Manrope", family: "Manrope" },
  { id: "space-grotesk", label: "Space Grotesk", family: "Space Grotesk" },
  { id: "sora", label: "Sora", family: "Sora" },
  { id: "nunito", label: "Nunito", family: "Nunito" },
  { id: "montserrat", label: "Montserrat", family: "Montserrat", builtin: true, cssVar: "var(--font-montserrat)" },
  { id: "rubik", label: "Rubik", family: "Rubik" },
  { id: "jetbrains", label: "JetBrains Mono", family: "JetBrains Mono", builtin: true, cssVar: "var(--font-mono)" }
];

export const SYSTEM_FONT_STORAGE_KEY = "thistak_system_font_v1";

export function loadSavedSystemFont(): string {
  if (typeof window === "undefined") return "Poppins";
  try {
    return window.localStorage.getItem(SYSTEM_FONT_STORAGE_KEY) || "Poppins";
  } catch {
    return "Poppins";
  }
}

export function applySystemFont(family: string): void {
  if (typeof document === "undefined") return;
  const clean = family.trim() || "Poppins";
  const preset = SYSTEM_FONT_OPTIONS.find(
    (f) => f.family.toLowerCase() === clean.toLowerCase() || f.id === clean.toLowerCase()
  );
  if (preset?.builtin && preset.cssVar) {
    document.documentElement.style.setProperty("--font-system", preset.cssVar);
  } else {
    loadGoogleFont(clean);
    document.documentElement.style.setProperty("--font-system", `"${clean}"`);
  }
  try {
    window.localStorage.setItem(SYSTEM_FONT_STORAGE_KEY, preset ? preset.family : clean);
  } catch {
    // ignora
  }
}
