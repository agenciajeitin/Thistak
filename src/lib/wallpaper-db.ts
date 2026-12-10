"use client";

export interface StoredCustomWallpaper {
  id: string;
  imageDataUrl: string;
  /**
   * PNG com canal alpha do primeiro plano. Usado como CSS mask-image sobre a própria foto
   * (entradas antigas guardavam o recorte colorido — o alpha é o mesmo, então continua válido).
   */
  foregroundDataUrl: string | null;
  /** Legado: hoje a posição é calculada em tempo real pela tela e fonte reais. */
  clockTopPct?: number;
  /** Dimensões originais, usadas para manter o recorte alinhado ao object-fit cover. */
  sourceWidth?: number;
  sourceHeight?: number;
  autoClockGradient: string;
  autoClockSolid: string;
  autoClockShadow: string;
  hasDepthSubject: boolean;
  depthMode?: "sky" | "subject" | "depth" | "none";
  engine?: "ai" | "heuristic";
  /** Versão da engine que gerou a máscara (para reprocessar quando melhorar). */
  engineVersion?: number;
}

export const DEPTH_ENGINE_VERSION = 3;

const DB_NAME = "thistak_wallpapers_db";
const STORE_NAME = "custom_wallpapers";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomWallpaperToDb(entry: StoredCustomWallpaper): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignora falha de storage privado
  }
}

export async function loadCustomWallpaperFromDb(id = "custom-main"): Promise<StoredCustomWallpaper | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await openDb();
    const result = await new Promise<StoredCustomWallpaper | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredCustomWallpaper) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}
