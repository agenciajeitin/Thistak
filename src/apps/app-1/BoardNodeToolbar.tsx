"use client";

import React from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowBigRight,
  Bold,
  CheckSquare,
  Circle,
  Copy,
  Diamond,
  Frame,
  Hexagon,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  MessageSquare,
  PanelBottom,
  PanelBottomClose,
  RectangleHorizontal,
  Square,
  Star,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Underline
} from "lucide-react";
import {
  COLOR_ORDER,
  FONT_OPTIONS,
  NODE_COLORS,
  type BoardNode,
  type FontFamilyId,
  type FontSizeId,
  type ImageRadiusId,
  type ListStyle,
  type ShapeKind,
  type StickyVariant,
  type TextAlignId
} from "./board-types";

interface BoardNodeToolbarProps {
  node: BoardNode;
  isDark: boolean;
  dockMode?: "bottom" | "floating";
  onToggleDockMode?: () => void;
  onUpdate: (patch: Partial<BoardNode>) => void;
  onConvertToList: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const SHAPE_ICONS: Record<ShapeKind, React.ReactNode> = {
  square: <Square className="h-3.5 w-3.5" />,
  rect: <Square className="h-3.5 w-3.5 rounded" />,
  pill: <RectangleHorizontal className="h-3.5 w-3.5" />,
  circle: <Circle className="h-3.5 w-3.5" />,
  diamond: <Diamond className="h-3.5 w-3.5" />,
  star: <Star className="h-3.5 w-3.5" />,
  triangle: <Triangle className="h-3.5 w-3.5" />,
  speech: <MessageSquare className="h-3.5 w-3.5" />,
  arrowRight: <ArrowBigRight className="h-3.5 w-3.5" />,
  hexagon: <Hexagon className="h-3.5 w-3.5" />
};

function getNodeTypeMeta(type: BoardNode["type"]): { label: string; icon: React.ReactNode } {
  switch (type) {
    case "image":
      return { label: "Imagem", icon: <ImageIcon className="h-3 w-3" /> };
    case "list":
      return { label: "Lista", icon: <CheckSquare className="h-3 w-3" /> };
    case "text":
      return { label: "Texto", icon: <Type className="h-3 w-3" /> };
    case "sticky":
      return { label: "Nota", icon: <StickyNote className="h-3 w-3" /> };
    case "frame":
      return { label: "Frame", icon: <Frame className="h-3 w-3" /> };
    default:
      return { label: "Forma", icon: <Square className="h-3 w-3" /> };
  }
}

export function BoardNodeToolbar({
  node,
  isDark,
  dockMode = "floating",
  onToggleDockMode,
  onUpdate,
  onConvertToList,
  onDuplicate,
  onDelete
}: BoardNodeToolbarProps) {
  const isImage = node.type === "image";
  const isList = node.type === "list";
  const isShape = node.type === "shape" || node.type === "box";
  const isSticky = node.type === "sticky";
  const isText = node.type === "text";
  const isFrame = node.type === "frame";
  const meta = getNodeTypeMeta(node.type);

  const btnCls = (active: boolean) =>
    `flex h-6 items-center justify-center rounded-md px-1.5 text-[11px] font-medium transition-colors ${
      active
        ? "bg-sky-500 text-white"
        : isDark
          ? "text-white/75 hover:bg-white/10 hover:text-white"
          : "text-neutral-700 hover:bg-black/[0.06] hover:text-neutral-950"
    }`;

  const sep = <span className={`mx-0.5 h-4 w-px shrink-0 ${isDark ? "bg-white/14" : "bg-black/10"}`} />;

  const isBottomBar = dockMode === "bottom";

  return (
    <div
      data-board-ui="true"
      onPointerDown={(e) => e.stopPropagation()}
      className={
        isBottomBar
          ? `absolute bottom-5 left-1/2 z-40 flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-1 overflow-x-auto whitespace-nowrap rounded-2xl border px-3 py-2 shadow-[0_14px_38px_rgba(0,0,0,0.22)] ${
              isDark
                ? "border-white/14 bg-[#14171e] text-white"
                : "border-black/10 bg-white text-[#172b4d]"
            }`
          : `absolute -top-12 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-2xl border px-2 py-1.5 shadow-2xl ${
              isDark
                ? "border-white/14 bg-[#14171e] text-white"
                : "border-black/10 bg-white text-[#172b4d]"
            }`
      }
    >
      {/* Badge de reconhecimento automático do tipo */}
      <span
        className={`flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
          isDark ? "bg-white/[0.08] text-white/70" : "bg-black/[0.05] text-neutral-600"
        }`}
      >
        {meta.icon}
        <span>{meta.label}</span>
      </span>

      {sep}

      {/* Controles específicos de IMAGEM */}
      {isImage && (
        <>
          {(
            [
              { id: "none", label: "Reto" },
              { id: "md", label: "Suave" },
              { id: "full", label: "Redondo" }
            ] as Array<{ id: ImageRadiusId; label: string }>
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onUpdate({ imageRadius: r.id })}
              className={btnCls((node.imageRadius || "md") === r.id)}
            >
              {r.label}
            </button>
          ))}
          {sep}
          <button
            type="button"
            onClick={() => onUpdate({ imageBorder: !(node.imageBorder ?? true) })}
            className={btnCls(node.imageBorder ?? true)}
          >
            Borda
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ showCaption: !node.showCaption })}
            className={btnCls(Boolean(node.showCaption))}
          >
            Legenda
          </button>
        </>
      )}

      {/* Controles específicos de FORMA */}
      {isShape && (
        <>
          <div className="flex items-center gap-0.5">
            {(["square", "rect", "circle", "diamond", "star", "triangle", "speech", "arrowRight"] as ShapeKind[]).map(
              (sk) => (
                <button
                  key={sk}
                  type="button"
                  title={`Forma: ${sk}`}
                  onClick={() => onUpdate({ type: "shape", shapeKind: sk })}
                  className={btnCls((node.shapeKind || "rect") === sk)}
                >
                  {SHAPE_ICONS[sk]}
                </button>
              )
            )}
          </div>
          {sep}
          <button
            type="button"
            onClick={() =>
              onUpdate({ shapeStyle: node.shapeStyle === "outline" ? "solid" : "outline" })
            }
            className={btnCls(node.shapeStyle === "outline")}
            title="Alternar preenchido / contorno"
          >
            {node.shapeStyle === "outline" ? "Contorno" : "Sólido"}
          </button>
          {sep}
        </>
      )}

      {/* Controles específicos de NOTA / POST-IT */}
      {isSticky && (
        <>
          {(
            [
              { id: "classic", label: "Clássico" },
              { id: "wide", label: "Largo" },
              { id: "minimal", label: "Minimal" }
            ] as Array<{ id: StickyVariant; label: string }>
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() =>
                onUpdate({
                  stickyVariant: v.id,
                  width: v.id === "wide" ? Math.max(node.width, 280) : node.width
                })
              }
              className={btnCls((node.stickyVariant || "classic") === v.id)}
            >
              {v.label}
            </button>
          ))}
          {sep}
        </>
      )}

      {/* Controles específicos de LISTA */}
      {isList && (
        <>
          {(
            [
              { id: "check", title: "Checklist", icon: <CheckSquare className="h-3.5 w-3.5" /> },
              { id: "bullet", title: "Tópicos", icon: <List className="h-3.5 w-3.5" /> },
              { id: "number", title: "Numerada", icon: <ListOrdered className="h-3.5 w-3.5" /> }
            ] as Array<{ id: ListStyle; title: string; icon: React.ReactNode }>
          ).map((ls) => (
            <button
              key={ls.id}
              type="button"
              title={ls.title}
              onClick={() => onUpdate({ listStyle: ls.id })}
              className={btnCls((node.listStyle || "check") === ls.id)}
            >
              {ls.icon}
            </button>
          ))}
          {sep}
        </>
      )}

      {/* Tipografia (Fonte, Tamanho, Bold, Italic, Underline, Alinhamento) para todos exceto Imagem */}
      {!isImage && (
        <>
          <select
            value={node.fontFamily || "poppins"}
            onChange={(e) => onUpdate({ fontFamily: e.target.value as FontFamilyId })}
            title="Tipo de fonte"
            className={`h-6 rounded-md border px-1.5 text-[11px] font-medium outline-none ${
              isDark
                ? "border-white/15 bg-[#1d2230] text-white"
                : "border-black/10 bg-neutral-100 text-neutral-800"
            }`}
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>

          {!isFrame && (
            <div className="flex items-center gap-0.5">
              {(["sm", "md", "lg", "xl"] as FontSizeId[]).map((fs) => (
                <button
                  key={fs}
                  type="button"
                  onClick={() => onUpdate({ fontSize: fs })}
                  className={btnCls((node.fontSize || "sm") === fs)}
                >
                  {fs === "sm" ? "P" : fs === "md" ? "M" : fs === "lg" ? "G" : "XL"}
                </button>
              ))}
            </div>
          )}

          {sep}

          <button
            type="button"
            title="Negrito"
            onClick={() => onUpdate({ bold: !node.bold })}
            className={btnCls(Boolean(node.bold))}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>

          {!isFrame && (
            <>
              <button
                type="button"
                title="Itálico"
                onClick={() => onUpdate({ italic: !node.italic })}
                className={btnCls(Boolean(node.italic))}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Sublinhado"
                onClick={() => onUpdate({ underline: !node.underline })}
                className={btnCls(Boolean(node.underline))}
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {(isText || isShape || isSticky) && (
            <>
              {sep}
              {(
                [
                  { id: "left", icon: <AlignLeft className="h-3.5 w-3.5" /> },
                  { id: "center", icon: <AlignCenter className="h-3.5 w-3.5" /> },
                  { id: "right", icon: <AlignRight className="h-3.5 w-3.5" /> }
                ] as Array<{ id: TextAlignId; icon: React.ReactNode }>
              ).map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => onUpdate({ textAlign: al.id })}
                  className={btnCls((node.textAlign || (isShape ? "center" : "left")) === al.id)}
                >
                  {al.icon}
                </button>
              ))}
            </>
          )}

          {isText && (
            <>
              {sep}
              <button
                type="button"
                title="Transformar texto em lista"
                onClick={onConvertToList}
                className={btnCls(false)}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {sep}

          {/* Paleta de 8 cores */}
          <div className="flex items-center gap-1">
            {COLOR_ORDER.map((cid) => (
              <button
                key={cid}
                type="button"
                title={NODE_COLORS[cid].label}
                onClick={() => onUpdate({ color: cid })}
                className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
                  node.color === cid
                    ? "scale-110 border-white ring-2 ring-sky-400"
                    : "border-black/15"
                }`}
                style={{ backgroundColor: NODE_COLORS[cid].swatch }}
              />
            ))}
          </div>
        </>
      )}

      {sep}

      <button
        type="button"
        title="Duplicar (Ctrl+D)"
        onClick={onDuplicate}
        className={btnCls(false)}
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title="Apagar (Del)"
        onClick={onDelete}
        className="flex h-6 items-center justify-center rounded-md px-1.5 text-rose-500 transition-colors hover:bg-rose-500/15"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>

      {onToggleDockMode && (
        <>
          {sep}
          <button
            type="button"
            onClick={onToggleDockMode}
            title={
              isBottomBar
                ? "Desativar barra inferior (voltar a flutuar perto do objeto)"
                : "Fixar barra contextual embaixo (estilo Photoshop)"
            }
            className={btnCls(false)}
          >
            {isBottomBar ? (
              <PanelBottomClose className="h-3.5 w-3.5" />
            ) : (
              <PanelBottom className="h-3.5 w-3.5" />
            )}
          </button>
        </>
      )}
    </div>
  );
}
