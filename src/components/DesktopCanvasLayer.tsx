"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  Bold,
  Box,
  CheckSquare,
  Italic,
  List,
  ListOrdered,
  Minus,
  Palette,
  Plus,
  Search,
  SmilePlus,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  X
} from "lucide-react";
import type { WorkspaceAppDefinition } from "@/lib/types";
import { loadGoogleFont } from "@/lib/google-fonts";

export interface DesktopShortcutItem {
  appId: string;
  x: number;
  y: number;
}

export type StickyBgStyle = "solid" | "lined" | "grid" | "dots" | "gradient" | "glass";
export type StickyFontSize = "sm" | "md" | "lg";

export interface StickyNoteSticker {
  id: string;
  url: string;
  x: number;
  y: number;
  size: number;
}

export interface DesktopStickyNote {
  id: string;
  title: string;
  content: string;
  /** HTML rico do editor estilo macOS (listas, negrito, checklist) */
  richHtml?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  bgStyle: StickyBgStyle;
  fontFamily: string;
  fontSize: StickyFontSize;
  /** Opacidade do papel do Post-it (0.25 a 1) */
  opacity?: number;
  /** Efeito 3D com dobrinha realista no canto inferior direito */
  is3D?: boolean;
  /** Stickers GIF transparentes colados no Post-it */
  stickers?: StickyNoteSticker[];
}

export const STICKY_COLORS = [
  { id: "yellow", label: "Amarelo", hex: "#fef08a" },
  { id: "pink", label: "Rosa", hex: "#fbcfe8" },
  { id: "sky", label: "Azul", hex: "#bae6fd" },
  { id: "mint", label: "Menta", hex: "#bbf7d0" },
  { id: "lavender", label: "Lavanda", hex: "#ddd6fe" },
  { id: "peach", label: "Pêssego", hex: "#fed7aa" },
  { id: "cream", label: "Creme", hex: "#f5f0e6" },
  { id: "slate", label: "Grafite", hex: "#1e212b" }
];

export const STICKY_BG_STYLES: Array<{ id: StickyBgStyle; label: string }> = [
  { id: "solid", label: "Liso" },
  { id: "lined", label: "Pautado" },
  { id: "grid", label: "Quadriculado" },
  { id: "dots", label: "Pontilhado" },
  { id: "gradient", label: "Degradê" },
  { id: "glass", label: "Vidro" }
];

export const STICKY_FONTS = [
  { family: "Caveat", label: "Manuscrita" },
  { family: "Kalam", label: "Caderno" },
  { family: "Poppins", label: "Moderna" },
  { family: "Playfair Display", label: "Editorial" },
  { family: "JetBrains Mono", label: "Mono" },
  { family: "Fredoka", label: "Divertida" }
];

const GIF_QUICK_TAGS = ["", "fofo", "gato", "coração", "café", "fogo", "estrela", "festa"];

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [254, 240, 138];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [254, 240, 138];
  return [r, g, b];
}

function isDarkHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 145;
}

function getStickySurfaceStyle(note: DesktopStickyNote): React.CSSProperties {
  const [r, g, b] = parseHexRgb(note.color);
  const dark = isDarkHex(note.color);
  const alpha = typeof note.opacity === "number" ? Math.max(0.25, Math.min(1, note.opacity)) : 1;
  const baseBg = `rgba(${r}, ${g}, ${b}, ${note.bgStyle === "glass" ? Math.min(alpha, 0.62) : alpha})`;
  const lineCol = dark ? "rgba(255,255,255,0.13)" : "rgba(15,23,42,0.11)";
  const dotCol = dark ? "rgba(255,255,255,0.2)" : "rgba(15,23,42,0.17)";
  const blurProp: React.CSSProperties =
    note.bgStyle === "glass" || alpha < 0.96
      ? {
          backdropFilter: "blur(16px) saturate(155%)",
          WebkitBackdropFilter: "blur(16px) saturate(155%)"
        }
      : {};

  switch (note.bgStyle) {
    case "lined":
      return {
        ...blurProp,
        backgroundColor: baseBg,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 25px, ${lineCol} 25px, ${lineCol} 26px)`,
        backgroundPosition: "0 8px"
      };
    case "grid":
      return {
        ...blurProp,
        backgroundColor: baseBg,
        backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px)`,
        backgroundSize: "20px 20px"
      };
    case "dots":
      return {
        ...blurProp,
        backgroundColor: baseBg,
        backgroundImage: `radial-gradient(${dotCol} 1.25px, transparent 1.25px)`,
        backgroundSize: "16px 16px"
      };
    case "gradient": {
      const r2 = Math.min(255, r + (dark ? 28 : 18));
      const g2 = Math.max(0, Math.min(255, g + (dark ? 16 : -14)));
      const b2 = Math.min(255, b + (dark ? 42 : 24));
      return {
        ...blurProp,
        background: `linear-gradient(145deg, rgba(${r}, ${g}, ${b}, ${alpha}) 0%, rgba(${r2}, ${g2}, ${b2}, ${alpha}) 100%)`
      };
    }
    case "glass":
      return {
        ...blurProp,
        backgroundColor: baseBg
      };
    case "solid":
    default:
      return {
        ...blurProp,
        backgroundColor: baseBg
      };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

/** Editor rico estilo macOS Notes com barra que só aparece durante a edição e checklist circular */
function StickyRichEditor({
  note,
  darkText,
  isEditing,
  onFocusEdit,
  onChange
}: {
  note: DesktopStickyNote;
  darkText: boolean;
  isEditing: boolean;
  onFocusEdit: () => void;
  onChange: (html: string, plain: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const initializedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (initializedIdRef.current !== note.id) {
      initializedIdRef.current = note.id;
      el.innerHTML = note.richHtml !== undefined ? note.richHtml : escapeHtml(note.content || "");
    }
  }, [note.id, note.richHtml, note.content]);

  const sizeClass =
    note.fontSize === "sm"
      ? "text-[13px] leading-relaxed"
      : note.fontSize === "lg"
        ? "text-[20px] leading-snug"
        : "text-[15.5px] leading-snug";

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    onChange(el.innerHTML, el.innerText || "");
  };

  const execFmt = (cmd: string) => {
    editorRef.current?.focus();
    try {
      document.execCommand(cmd, false);
      emitChange();
    } catch {
      // ignora
    }
  };

  const insertChecklistItem = () => {
    editorRef.current?.focus();
    const html = `<div class="sticky-check-row" data-check-row="1"><button type="button" contenteditable="false" class="sticky-check-dot" data-check-dot="1" data-checked="false" aria-label="Marcar item"></button><span>Item</span></div>`;
    try {
      document.execCommand("insertHTML", false, html);
      emitChange();
    } catch {
      if (editorRef.current) {
        editorRef.current.innerHTML += html;
        emitChange();
      }
    }
  };

  const btnCls = `flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
    darkText ? "text-[#172033]/75 hover:bg-black/10 hover:text-[#172033]" : "text-white/75 hover:bg-white/15 hover:text-white"
  }`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Barra de formatação estilo macOS — aparece APENAS enquanto o usuário está editando */}
      {isEditing && (
        <div
          className={`flex shrink-0 flex-wrap items-center gap-0.5 border-b px-2 py-1 ${
            darkText ? "border-black/[0.07] bg-black/[0.03]" : "border-white/10 bg-white/[0.04]"
          }`}
        >
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("bold")} title="Negrito (Ctrl+B)" className={btnCls}>
            <Bold className="h-3 w-3" />
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("italic")} title="Itálico (Ctrl+I)" className={btnCls}>
            <Italic className="h-3 w-3" />
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("underline")} title="Sublinhado (Ctrl+U)" className={btnCls}>
            <Underline className="h-3 w-3" />
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("strikeThrough")} title="Tachado" className={btnCls}>
            <Strikethrough className="h-3 w-3" />
          </button>
          <span className={`mx-0.5 h-3.5 w-px ${darkText ? "bg-black/15" : "bg-white/15"}`} />
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("insertUnorderedList")} title="Lista com marcadores" className={btnCls}>
            <List className="h-3.5 w-3.5" />
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("insertOrderedList")} title="Lista numerada" className={btnCls}>
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={insertChecklistItem} title="Adicionar checklist circular" className={btnCls}>
            <CheckSquare className="h-3.5 w-3.5" />
          </button>
          <span className={`mx-0.5 h-3.5 w-px ${darkText ? "bg-black/15" : "bg-white/15"}`} />
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("justifyLeft")} title="Alinhar à esquerda" className={btnCls}>
            <AlignLeft className="h-3 w-3" />
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt("justifyCenter")} title="Centralizar" className={btnCls}>
            <AlignCenter className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Área editável rica */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder="Escreva sua nota..."
        onFocus={onFocusEdit}
        onInput={emitChange}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          const dot = target?.closest("[data-check-dot]") as HTMLElement | null;
          if (dot) {
            e.preventDefault();
            e.stopPropagation();
            const nextChecked = dot.getAttribute("data-checked") !== "true";
            dot.setAttribute("data-checked", nextChecked ? "true" : "false");
            emitChange();
            return;
          }
          if (target && target.tagName === "INPUT" && (target as HTMLInputElement).type === "checkbox") {
            const cb = target as HTMLInputElement;
            if (cb.checked) cb.setAttribute("checked", "checked");
            else cb.removeAttribute("checked");
            emitChange();
          }
        }}
        style={{ fontFamily: `"${note.fontFamily}", sans-serif` }}
        className={`sticky-rich-body min-h-0 flex-1 overflow-y-auto px-3 py-2.5 outline-none select-text [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 ${sizeClass}`}
      />
    </div>
  );
}

interface DesktopCanvasLayerProps {
  hidden: boolean;
  shortcuts: DesktopShortcutItem[];
  notes: DesktopStickyNote[];
  appsById: Map<string, WorkspaceAppDefinition>;
  onOpenApp: (appId: string) => void;
  onMoveShortcut: (appId: string, x: number, y: number) => void;
  onRemoveShortcut: (appId: string) => void;
  onCreateNote: (x?: number, y?: number) => void;
  onUpdateNote: (id: string, patch: Partial<DesktopStickyNote>) => void;
  onDeleteNote: (id: string) => void;
}

export function DesktopCanvasLayer({
  hidden,
  shortcuts,
  notes,
  appsById,
  onOpenApp,
  onMoveShortcut,
  onRemoveShortcut,
  onCreateNote,
  onUpdateNote,
  onDeleteNote
}: DesktopCanvasLayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [openPopover, setOpenPopover] = useState<{ noteId: string; tab: "style" | "gif" } | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [topNoteId, setTopNoteId] = useState<string | null>(null);

  // Fecha o modo edição / popovers ao clicar fora de qualquer Post-it
  useEffect(() => {
    const onGlobalPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-desktop-note-id]")) {
        setEditingNoteId(null);
        setOpenPopover(null);
      }
    };
    window.addEventListener("pointerdown", onGlobalPointerDown);
    return () => window.removeEventListener("pointerdown", onGlobalPointerDown);
  }, []);

  // Estado de busca de GIF Stickers da internet
  const [gifQuery, setGifQuery] = useState("");
  const [gifLoading, setGifLoading] = useState(false);
  const [gifResults, setGifResults] = useState<
    Array<{ id: string; title: string; url: string; previewUrl: string }>
  >([]);

  useEffect(() => {
    for (const note of notes) {
      if (note.fontFamily) loadGoogleFont(note.fontFamily);
    }
  }, [notes]);

  useEffect(() => {
    if (openPopover?.tab !== "gif") return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      try {
        const res = await fetch(`/api/gif-stickers?q=${encodeURIComponent(gifQuery.trim())}`, {
          cache: "no-store"
        });
        if (!cancelled && res.ok) {
          const data = (await res.json()) as {
            stickers?: Array<{ id: string; title: string; url: string; previewUrl: string }>;
          };
          setGifResults(Array.isArray(data.stickers) ? data.stickers : []);
        }
      } catch {
        if (!cancelled) setGifResults([]);
      } finally {
        if (!cancelled) setGifLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [gifQuery, openPopover?.tab]);

  const startDragShortcut = (item: DesktopShortcutItem) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = item.x;
    const origY = item.y;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (!moved) return;
      const rect = containerRef.current?.getBoundingClientRect();
      const maxX = rect ? Math.max(20, rect.width - 96) : 1200;
      const maxY = rect ? Math.max(20, rect.height - 120) : 700;
      onMoveShortcut(
        item.appId,
        Math.max(14, Math.min(maxX, Math.round(origX + dx))),
        Math.max(14, Math.min(maxY, Math.round(origY + dy)))
      );
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (!moved) onOpenApp(item.appId);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startDragNote = (note: DesktopStickyNote) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button") || target?.closest("input")) return;
    e.stopPropagation();
    setTopNoteId(note.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = note.x;
    const origY = note.y;

    const onMove = (ev: PointerEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const maxX = rect ? Math.max(20, rect.width - 120) : 1200;
      const maxY = rect ? Math.max(20, rect.height - 100) : 700;
      onUpdateNote(note.id, {
        x: Math.max(12, Math.min(maxX, Math.round(origX + (ev.clientX - startX)))),
        y: Math.max(12, Math.min(maxY, Math.round(origY + (ev.clientY - startY))))
      });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startResizeNote = (note: DesktopStickyNote) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setTopNoteId(note.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = note.width;
    const origH = note.height;

    const onMove = (ev: PointerEvent) => {
      onUpdateNote(note.id, {
        width: Math.max(230, Math.min(480, Math.round(origW + (ev.clientX - startX)))),
        height: Math.max(190, Math.min(520, Math.round(origH + (ev.clientY - startY))))
      });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startDragSticker =
    (note: DesktopStickyNote, sticker: StickyNoteSticker) => (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = sticker.x;
      const origY = sticker.y;

      const onMove = (ev: PointerEvent) => {
        const nextStickers = (note.stickers || []).map((s) =>
          s.id === sticker.id
            ? {
                ...s,
                x: Math.max(-24, Math.min(note.width - 24, Math.round(origX + (ev.clientX - startX)))),
                y: Math.max(-24, Math.min(note.height - 24, Math.round(origY + (ev.clientY - startY))))
              }
            : s
        );
        onUpdateNote(note.id, { stickers: nextStickers });
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    };

  const addStickerToNote = (note: DesktopStickyNote, url: string) => {
    const existing = note.stickers || [];
    const next: StickyNoteSticker = {
      id: `stk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      url,
      x: Math.max(12, note.width - 82 - (existing.length % 3) * 18),
      y: Math.max(44, note.height - 92 - (existing.length % 3) * 14),
      size: 64
    };
    onUpdateNote(note.id, { stickers: [...existing, next] });
  };

  const containerW = containerRef.current?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1280);
  const containerH = containerRef.current?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 720);

  return (
    <div
      ref={containerRef}
      aria-hidden={hidden}
      className={`pointer-events-none absolute inset-0 z-[5] overflow-hidden transition-opacity duration-300 ${
        hidden ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Atalhos de Apps na Área de Trabalho */}
      {shortcuts.map((item) => {
        const app = appsById.get(item.appId);
        if (!app) return null;
        return (
          <div
            key={item.appId}
            data-desktop-shortcut-id={item.appId}
            onPointerDown={startDragShortcut(item)}
            style={{ left: `${item.x}px`, top: `${item.y}px` }}
            className={`group absolute flex w-[84px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1.5 transition-transform hover:scale-[1.04] active:scale-[0.98] ${
              hidden ? "pointer-events-none" : "pointer-events-auto"
            }`}
          >
            <div className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-[15px] bg-transparent shadow-[0_10px_24px_rgba(0,0,0,0.35)]">
              {app.icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={app.icon} alt={app.name} draggable={false} className="block h-full w-full scale-[1.03] object-cover" />
              ) : (
                <span className="h-5 w-5 rounded bg-white/30" />
              )}
            </div>
            <span className="max-w-full truncate rounded-md bg-black/35 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm">
              {app.name}
            </span>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onRemoveShortcut(item.appId);
              }}
              title="Remover da área de trabalho"
              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 shadow transition-opacity group-hover:opacity-100 hover:bg-red-500"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}

      {/* Notas estilo Post-it macOS (Editor rico, 3D com dobra, opacidade e GIF Stickers) */}
      {notes.map((note) => {
        const darkText = !isDarkHex(note.color);
        const surfaceStyle = getStickySurfaceStyle(note);
        const is3D = note.is3D !== false;
        const opacityVal = typeof note.opacity === "number" ? note.opacity : 1;
        const isPopOpen = openPopover?.noteId === note.id;
        const isEditing = editingNoteId === note.id || isPopOpen;

        // Detecção inteligente do lado da tela para abrir opções para o LADO OPOSTO
        const openToRight = note.x + note.width / 2 < containerW / 2;
        const anchorBottom = note.y + 410 > containerH && note.y > 220;

        const [r, g, b] = parseHexRgb(note.color);
        const foldFlapColor = darkText
          ? `rgba(${Math.max(0, r - 28)}, ${Math.max(0, g - 28)}, ${Math.max(0, b - 28)}, ${Math.min(1, opacityVal + 0.08)})`
          : `rgba(${Math.min(255, r + 32)}, ${Math.min(255, g + 32)}, ${Math.min(255, b + 32)}, ${Math.min(1, opacityVal + 0.08)})`;

        return (
          <div
            key={note.id}
            data-desktop-note-id={note.id}
            onPointerDown={() => {
              setTopNoteId(note.id);
              if (editingNoteId !== note.id) setEditingNoteId(note.id);
            }}
            style={{
              left: `${note.x}px`,
              top: `${note.y}px`,
              width: `${note.width}px`,
              height: `${note.height}px`,
              zIndex: topNoteId === note.id || isPopOpen ? 10 : 6
            }}
            className={`group/note absolute ${hidden ? "pointer-events-none" : "pointer-events-auto"}`}
          >
            {/* Sombra 3D realista projetada sob o Post-it levantado */}
            {is3D && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 bottom-0 h-8 rounded-full bg-black/35 blur-md"
                style={{ transform: "translateY(5px) rotate(-1.2deg)" }}
              />
            )}

            {/* Corpo do papel (com recorte no canto inferior direito quando 3D está ativo) */}
            <div
              style={{
                ...surfaceStyle,
                clipPath: is3D
                  ? "polygon(0 0, 100% 0, 100% calc(100% - 26px), calc(100% - 26px) 100%, 0 100%)"
                  : undefined
              }}
              className={`relative flex h-full w-full flex-col rounded-2xl border ${
                is3D ? "shadow-[0_14px_30px_rgba(0,0,0,0.22)]" : "shadow-[0_12px_28px_rgba(0,0,0,0.24)]"
              } ${darkText ? "border-black/10 text-[#172033]" : "border-white/15 text-white"}`}
            >
              {/* Barra superior arrastável */}
              <div
                onPointerDown={startDragNote(note)}
                className={`flex h-9 shrink-0 cursor-grab items-center justify-between gap-1 rounded-t-2xl border-b px-2.5 active:cursor-grabbing ${
                  darkText ? "border-black/[0.08] bg-black/[0.04]" : "border-white/10 bg-white/[0.06]"
                }`}
              >
                <input
                  type="text"
                  value={note.title}
                  onChange={(e) => onUpdateNote(note.id, { title: e.target.value })}
                  placeholder="Nota..."
                  style={{ fontFamily: `"${note.fontFamily}", sans-serif` }}
                  className={`min-w-0 flex-1 bg-transparent text-[13px] font-bold outline-none ${
                    darkText ? "placeholder:text-black/35" : "placeholder:text-white/40"
                  }`}
                />
                <div
                  className={`flex items-center gap-0.5 transition-opacity duration-150 ${
                    isEditing ? "opacity-100" : "opacity-0 group-hover/note:opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onCreateNote(note.x + 28, note.y + 28)}
                    title="Nova nota"
                    className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                      darkText ? "hover:bg-black/10" : "hover:bg-white/15"
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenPopover((prev) =>
                        prev?.noteId === note.id && prev.tab === "gif"
                          ? null
                          : { noteId: note.id, tab: "gif" }
                      )
                    }
                    title="Adicionar Sticker GIF"
                    className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                      isPopOpen && openPopover?.tab === "gif"
                        ? "bg-[var(--user-accent,#0a84ff)] text-white"
                        : darkText
                          ? "hover:bg-black/10"
                          : "hover:bg-white/15"
                    }`}
                  >
                    <SmilePlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenPopover((prev) =>
                        prev?.noteId === note.id && prev.tab === "style"
                          ? null
                          : { noteId: note.id, tab: "style" }
                      )
                    }
                    title="Personalizar estilo, cor, opacidade e 3D"
                    className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                      isPopOpen && openPopover?.tab === "style"
                        ? "bg-[var(--user-accent,#0a84ff)] text-white"
                        : darkText
                          ? "hover:bg-black/10"
                          : "hover:bg-white/15"
                    }`}
                  >
                    <Palette className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (openPopover?.noteId === note.id) setOpenPopover(null);
                      onDeleteNote(note.id);
                    }}
                    title="Excluir nota"
                    className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                      darkText
                        ? "hover:bg-red-500/15 hover:text-red-700"
                        : "hover:bg-red-500/20 hover:text-red-300"
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Editor de texto rico estilo macOS */}
              <StickyRichEditor
                note={note}
                darkText={darkText}
                isEditing={isEditing}
                onFocusEdit={() => setEditingNoteId(note.id)}
                onChange={(richHtml, plain) =>
                  onUpdateNote(note.id, { richHtml, content: plain })
                }
              />
            </div>

            {/* Dobrinha 3D realista no canto inferior direito + alça de redimensionar */}
            {is3D ? (
              <div
                onPointerDown={startResizeNote(note)}
                title="Arraste a dobrinha para redimensionar"
                className="absolute bottom-0 right-0 z-10 h-[26px] w-[26px] cursor-nwse-resize"
              >
                <div
                  className="h-full w-full"
                  style={{
                    background: `linear-gradient(135deg, ${foldFlapColor} 0%, ${foldFlapColor} 48%, transparent 50%)`,
                    borderTopLeftRadius: "6px",
                    boxShadow: "-3px -3px 7px rgba(0,0,0,0.18)"
                  }}
                />
              </div>
            ) : (
              <div
                onPointerDown={startResizeNote(note)}
                title="Arraste para redimensionar"
                className={`absolute bottom-1 right-1 z-10 h-4 w-4 cursor-nwse-resize opacity-45 hover:opacity-90 ${
                  darkText ? "text-[#172033]" : "text-white"
                }`}
              >
                <svg viewBox="0 0 12 12" className="h-full w-full">
                  <path
                    d="M3 11 L11 3 M7 11 L11 7"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            )}

            {/* Stickers GIF transparentes colados no Post-it (arrastáveis e redimensionáveis) */}
            {(note.stickers || []).map((stk) => (
              <div
                key={stk.id}
                onPointerDown={startDragSticker(note, stk)}
                style={{
                  left: `${stk.x}px`,
                  top: `${stk.y}px`,
                  width: `${stk.size}px`,
                  height: `${stk.size}px`
                }}
                className="group/stk absolute z-20 cursor-grab select-none active:cursor-grabbing"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={stk.url}
                  alt="Sticker"
                  draggable={false}
                  className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.28)]"
                />
                <div className="absolute -top-2.5 right-0 flex items-center gap-0.5 rounded-full bg-black/75 px-1 py-0.5 text-white opacity-0 shadow transition-opacity group-hover/stk:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateNote(note.id, {
                        stickers: (note.stickers || []).map((s) =>
                          s.id === stk.id ? { ...s, size: Math.max(36, s.size - 12) } : s
                        )
                      });
                    }}
                    className="rounded p-0.5 hover:bg-white/20"
                    title="Diminuir"
                  >
                    <Minus className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateNote(note.id, {
                        stickers: (note.stickers || []).map((s) =>
                          s.id === stk.id ? { ...s, size: Math.min(140, s.size + 12) } : s
                        )
                      });
                    }}
                    className="rounded p-0.5 hover:bg-white/20"
                    title="Aumentar"
                  >
                    <Plus className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateNote(note.id, {
                        stickers: (note.stickers || []).filter((s) => s.id !== stk.id)
                      });
                    }}
                    className="rounded p-0.5 hover:bg-red-500"
                    title="Remover sticker"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              </div>
            ))}

            {/* Popover inteligente: abre para o LADO OPOSTO do Post-it na tela */}
            {isPopOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  ...(openToRight
                    ? { left: "calc(100% + 12px)" }
                    : { right: "calc(100% + 12px)" }),
                  ...(anchorBottom ? { bottom: 0 } : { top: 0 })
                }}
                className="absolute z-40 w-[280px] rounded-2xl border border-white/15 bg-[#14171e]/96 p-3.5 text-white shadow-2xl backdrop-blur-xl"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1 rounded-lg bg-white/[0.06] p-0.5">
                    <button
                      type="button"
                      onClick={() => setOpenPopover({ noteId: note.id, tab: "style" })}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        openPopover.tab === "style"
                          ? "bg-[var(--user-accent,#0a84ff)] text-white"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      Estilo
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenPopover({ noteId: note.id, tab: "gif" })}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        openPopover.tab === "gif"
                          ? "bg-[var(--user-accent,#0a84ff)] text-white"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      GIPHY
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenPopover(null)}
                    className="rounded p-1 text-white/55 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {openPopover.tab === "style" ? (
                  <div className="space-y-3">
                    {/* Cores */}
                    <div>
                      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/55">
                        Cor do papel
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {STICKY_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            title={c.label}
                            onClick={() => onUpdateNote(note.id, { color: c.hex })}
                            style={{ backgroundColor: c.hex }}
                            className={`h-6 w-6 rounded-full border transition-transform ${
                              note.color.toLowerCase() === c.hex.toLowerCase()
                                ? "scale-110 border-white ring-2 ring-[var(--user-accent,#0a84ff)]"
                                : "border-white/25 hover:scale-105"
                            }`}
                          />
                        ))}
                        <label
                          title="Cor livre"
                          className="flex h-6 cursor-pointer items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 text-[10px] font-medium hover:bg-white/15"
                        >
                          <input
                            type="color"
                            value={note.color}
                            onChange={(e) => onUpdateNote(note.id, { color: e.target.value })}
                            className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
                          />
                          <span>Livre</span>
                        </label>
                      </div>
                    </div>

                    {/* Tipos de fundo */}
                    <div>
                      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/55">
                        Tipo de fundo
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {STICKY_BG_STYLES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => onUpdateNote(note.id, { bgStyle: st.id })}
                            className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                              note.bgStyle === st.id
                                ? "bg-[var(--user-accent,#0a84ff)] text-white"
                                : "bg-white/[0.07] text-white/75 hover:bg-white/15 hover:text-white"
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Opacidade + Efeito 3D com dobra */}
                    <div className="space-y-2 rounded-xl bg-white/[0.05] p-2.5">
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[10.5px]">
                          <span className="font-semibold text-white/75">Opacidade</span>
                          <span className="tabular-nums text-white/60">
                            {Math.round(opacityVal * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={25}
                          max={100}
                          value={Math.round(opacityVal * 100)}
                          onChange={(e) =>
                            onUpdateNote(note.id, { opacity: Number(e.target.value) / 100 })
                          }
                          className="h-1.5 w-full cursor-pointer accent-[var(--user-accent,#0a84ff)]"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => onUpdateNote(note.id, { is3D: !is3D })}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          is3D
                            ? "bg-[var(--user-accent,#0a84ff)] text-white"
                            : "bg-white/[0.07] text-white/75 hover:bg-white/12"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Box className="h-3.5 w-3.5" />
                          <span>Post-it 3D com dobra</span>
                        </span>
                        <span>{is3D ? "Ativo" : "Off"}</span>
                      </button>
                    </div>

                    {/* Fontes */}
                    <div>
                      <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-white/55">
                        <Type className="h-3 w-3" />
                        <span>Fonte</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {STICKY_FONTS.map((f) => (
                          <button
                            key={f.family}
                            type="button"
                            onClick={() => {
                              loadGoogleFont(f.family);
                              onUpdateNote(note.id, { fontFamily: f.family });
                            }}
                            style={{ fontFamily: `"${f.family}", sans-serif` }}
                            className={`rounded-lg px-2 py-1 text-[12px] font-medium transition-colors ${
                              note.fontFamily === f.family
                                ? "bg-[var(--user-accent,#0a84ff)] text-white"
                                : "bg-white/[0.07] text-white/80 hover:bg-white/15 hover:text-white"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Tamanho */}
                    <div className="flex items-center justify-between border-t border-white/10 pt-2">
                      <span className="text-[10.5px] font-semibold text-white/60">Tamanho</span>
                      <div className="flex gap-1">
                        {(["sm", "md", "lg"] as StickyFontSize[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => onUpdateNote(note.id, { fontSize: sz })}
                            className={`h-6 w-7 rounded-md text-[10.5px] font-bold uppercase transition-colors ${
                              note.fontSize === sz
                                ? "bg-[var(--user-accent,#0a84ff)] text-white"
                                : "bg-white/[0.08] text-white/70 hover:bg-white/15"
                            }`}
                          >
                            {sz === "sm" ? "P" : sz === "md" ? "M" : "G"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Aba Stickers GIF da internet */
                  <div className="space-y-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
                      <input
                        type="text"
                        autoFocus
                        value={gifQuery}
                        onChange={(e) => setGifQuery(e.target.value)}
                        placeholder="Buscar stickers no GIPHY..."
                        className="w-full rounded-xl border border-white/15 bg-white/[0.07] py-1.5 pl-8 pr-3 text-[12px] text-white placeholder:text-white/40 outline-none focus:border-white/35"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {GIF_QUICK_TAGS.map((tag) => (
                        <button
                          key={tag || "trending"}
                          type="button"
                          onClick={() => setGifQuery(tag)}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            gifQuery.toLowerCase() === tag
                              ? "bg-[var(--user-accent,#0a84ff)] text-white"
                              : "bg-white/[0.07] text-white/70 hover:bg-white/15 hover:text-white"
                          }`}
                        >
                          {tag || "Em alta"}
                        </button>
                      ))}
                    </div>

                    <div className="grid max-h-[210px] grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                      {gifLoading ? (
                        <div className="col-span-3 py-8 text-center text-[11px] text-white/50">
                          Buscando stickers...
                        </div>
                      ) : gifResults.length === 0 ? (
                        <div className="col-span-3 py-8 text-center text-[11px] text-white/50">
                          Nenhum sticker encontrado.
                        </div>
                      ) : (
                        gifResults.map((stk) => (
                          <button
                            key={stk.id}
                            type="button"
                            title={stk.title}
                            onClick={() => addStickerToNote(note, stk.url)}
                            className="flex h-16 items-center justify-center rounded-xl bg-white/[0.05] p-1.5 transition-transform hover:scale-105 hover:bg-white/[0.12]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={stk.previewUrl}
                              alt={stk.title}
                              loading="lazy"
                              className="max-h-full max-w-full object-contain"
                            />
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
