"use client";

import React, { useMemo, useState } from "react";
import { Clock, Copy, Plus, Search, Tag, Trash2, X } from "lucide-react";
import {
  BOARD_TAG_PRESETS,
  NODE_COLORS,
  type BoardTag,
  type SavedBoard
} from "./board-types";

interface BoardHomeViewProps {
  boards: SavedBoard[];
  isDark: boolean;
  onOpenBoard: (boardId: string) => void;
  onCreateBoard: (name: string, tag: BoardTag | null) => void;
  onDuplicateBoard: (boardId: string) => void;
  onDeleteBoard: (boardId: string) => void;
}

function formatUpdatedAt(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "Agora mesmo";
  if (diffMin < 60) return `Há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Há ${diffH}h`;
  try {
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(new Date(ts));
  } catch {
    return "Recente";
  }
}

function BoardThumbnail({ board, isDark }: { board: SavedBoard; isDark: boolean }) {
  const nodes = board.nodes || [];
  if (nodes.length === 0) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center text-[11px] font-medium ${
          isDark ? "text-white/25" : "text-neutral-400"
        }`}
      >
        Quadro em branco
      </div>
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  const pad = 48;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const vw = 220;
  const vh = 120;
  const scale = Math.min(vw / w, vh / h);
  const ox = (vw - w * scale) / 2;
  const oy = (vh - h * scale) / 2;

  return (
    <svg viewBox={`0 0 ${vw} ${vh}`} className="h-full w-full">
      {nodes.slice(0, 40).map((n) => {
        const fill =
          n.stickyBg || NODE_COLORS[n.color]?.swatch || (isDark ? "#475569" : "#94a3b8");
        return (
          <rect
            key={n.id}
            x={ox + (n.x - minX) * scale}
            y={oy + (n.y - minY) * scale}
            width={Math.max(6, n.width * scale)}
            height={Math.max(4, n.height * scale)}
            rx={n.type === "frame" ? 3 : 2}
            fill={n.type === "frame" ? "transparent" : fill}
            stroke={n.type === "frame" ? fill : "none"}
            strokeWidth={n.type === "frame" ? 1.2 : 0}
            opacity={n.type === "frame" ? 0.5 : 0.85}
          />
        );
      })}
    </svg>
  );
}

export function BoardHomeView({
  boards,
  isDark,
  onOpenBoard,
  onCreateBoard,
  onDuplicateBoard,
  onDeleteBoard
}: BoardHomeViewProps) {
  const [query, setQuery] = useState("");
  const [filterColor, setFilterColor] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Estado do modal "Novo quadro em branco"
  const [newName, setNewName] = useState("");
  const [selectedTagColor, setSelectedTagColor] = useState<string | null>(null);
  const [tagLabel, setTagLabel] = useState("");

  const openCreateModal = () => {
    setNewName("");
    setSelectedTagColor(null);
    setTagLabel("");
    setCreateOpen(true);
  };

  const handleConfirmCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = newName.trim() || `Quadro ${boards.length + 1}`;
    const tag: BoardTag | null = selectedTagColor
      ? {
          color: selectedTagColor,
          label:
            tagLabel.trim() ||
            BOARD_TAG_PRESETS.find((p) => p.color === selectedTagColor)?.defaultLabel ||
            "Etiqueta"
        }
      : null;
    setCreateOpen(false);
    onCreateBoard(finalName, tag);
  };

  const usedTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of boards) {
      if (b.tag?.color && !map.has(b.tag.color)) {
        map.set(b.tag.color, b.tag.label);
      }
    }
    return Array.from(map.entries()).map(([color, label]) => ({ color, label }));
  }, [boards]);

  const sortedBoards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...boards]
      .filter((b) => {
        if (filterColor && b.tag?.color !== filterColor) return false;
        if (!q) return true;
        return (
          b.name.toLowerCase().includes(q) ||
          (b.tag?.label || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [boards, filterColor, query]);

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden ${
        isDark ? "bg-[#0e1016] text-white" : "bg-[#f7f7f5] text-neutral-900"
      }`}
    >
      {/* Topo do Hub Miro */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4 ${
          isDark ? "border-white/[0.08] bg-[#12151e]" : "border-black/[0.07] bg-white"
        }`}
      >
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/board-app.png"
            alt="Miro"
            className="h-8 w-8 rounded-xl shadow-sm"
          />
          <div>
            <h1 className="text-base font-semibold tracking-tight">Meus Quadros</h1>
            <p className={`text-[11px] ${isDark ? "text-white/45" : "text-neutral-500"}`}>
              Salvamento automático contínuo · {boards.length}{" "}
              {boards.length === 1 ? "quadro salvo" : "quadros salvos"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 ${
              isDark
                ? "border-white/10 bg-white/[0.05] text-white"
                : "border-black/10 bg-black/[0.03] text-neutral-800"
            }`}
          >
            <Search className="h-3.5 w-3.5 opacity-50" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar quadros..."
              className="w-36 bg-transparent text-xs outline-none sm:w-48"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffd02f] px-3.5 py-2 text-xs font-semibold text-[#141414] shadow-sm transition-transform hover:scale-[1.02] hover:bg-[#f6c51c]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.4} />
            <span>Novo quadro</span>
          </button>
        </div>
      </div>

      {/* Filtros por etiqueta (se houver etiquetas criadas) */}
      {usedTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-6 pt-4">
          <button
            type="button"
            onClick={() => setFilterColor(null)}
            className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
              filterColor === null
                ? isDark
                  ? "bg-white text-neutral-950"
                  : "bg-neutral-900 text-white"
                : isDark
                  ? "bg-white/[0.07] text-white/70 hover:bg-white/12"
                  : "bg-black/[0.05] text-neutral-600 hover:bg-black/10"
            }`}
          >
            Todos
          </button>
          {usedTags.map((t) => (
            <button
              key={t.color}
              type="button"
              onClick={() => setFilterColor((prev) => (prev === t.color ? null : t.color))}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                filterColor === t.color
                  ? "bg-sky-500 text-white"
                  : isDark
                    ? "bg-white/[0.07] text-white/80 hover:bg-white/12"
                    : "bg-black/[0.05] text-neutral-700 hover:bg-black/10"
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Grade de quadros: Card "Quadro em branco" + Recentes */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider opacity-50">
          Recentes e salvos
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {/* Card fixo: Começar um quadro em branco novo */}
          <button
            type="button"
            onClick={openCreateModal}
            className={`group flex h-[212px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-5 text-center transition-all hover:scale-[1.01] ${
              isDark
                ? "border-white/15 bg-white/[0.025] hover:border-[#ffd02f]/70 hover:bg-[#ffd02f]/[0.06]"
                : "border-black/15 bg-white/70 hover:border-[#eab308] hover:bg-[#ffd02f]/10"
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ffd02f] text-[#141414] shadow-md transition-transform group-hover:scale-110">
              <Plus className="h-6 w-6" strokeWidth={2.4} />
            </span>
            <div>
              <div className="text-sm font-semibold">Quadro em branco</div>
              <div className={`mt-0.5 text-[11px] ${isDark ? "text-white/50" : "text-neutral-500"}`}>
                Definir nome e etiqueta colorida
              </div>
            </div>
          </button>

          {/* Cards dos quadros salvos */}
          {sortedBoards.map((board) => (
            <div
              key={board.id}
              onClick={() => onOpenBoard(board.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onOpenBoard(board.id);
              }}
              className={`group relative flex h-[212px] cursor-pointer flex-col overflow-hidden rounded-2xl border transition-all hover:-translate-y-0.5 hover:shadow-xl ${
                isDark
                  ? "border-white/10 bg-[#151923] hover:border-white/25"
                  : "border-black/[0.08] bg-white hover:border-black/20"
              }`}
            >
              {/* Preview miniatura do quadro */}
              <div
                className={`relative h-[126px] w-full overflow-hidden border-b ${
                  isDark
                    ? "border-white/[0.07] bg-[#0d1017]"
                    : "border-black/[0.06] bg-[#f4f5f7]"
                }`}
                style={{
                  backgroundImage: `radial-gradient(circle, ${
                    isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.1)"
                  } 1px, transparent 1px)`,
                  backgroundSize: "14px 14px"
                }}
              >
                <BoardThumbnail board={board} isDark={isDark} />

                {/* Botões de ação no hover */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <button
                    type="button"
                    title="Duplicar quadro"
                    onClick={() => onDuplicateBoard(board.id)}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-md ${
                      isDark
                        ? "border-white/15 bg-[#141720]/90 text-white/80 hover:text-white"
                        : "border-black/10 bg-white/90 text-neutral-700 hover:text-neutral-950"
                    }`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Excluir quadro"
                    onClick={() => onDeleteBoard(board.id)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/90 text-white shadow hover:bg-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Rodapé do card: Nome + Etiqueta colorida + data */}
              <div className="flex flex-1 flex-col justify-between p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="truncate text-[13px] font-semibold tracking-tight">
                    {board.name}
                  </h3>
                  {board.tag && (
                    <span
                      style={{
                        backgroundColor: `${board.tag.color}24`,
                        color: board.tag.color,
                        borderColor: `${board.tag.color}55`
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: board.tag.color }}
                      />
                      <span>{board.tag.label}</span>
                    </span>
                  )}
                </div>

                <div
                  className={`flex items-center justify-between text-[11px] ${
                    isDark ? "text-white/45" : "text-neutral-500"
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    <span>{formatUpdatedAt(board.updatedAt)}</span>
                  </span>
                  <span>{board.nodes.length} itens</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Criar Novo Quadro em Branco (Nome + Etiqueta Colorida Opcional) */}
      {createOpen && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleConfirmCreate}
            className={`w-full max-w-[400px] rounded-3xl border p-6 shadow-2xl ${
              isDark
                ? "border-white/12 bg-[#141822] text-white"
                : "border-black/10 bg-white text-neutral-900"
            }`}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight">Novo quadro em branco</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-full p-1 opacity-60 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold opacity-75">
                  Nome do quadro
                </span>
                <input
                  type="text"
                  autoFocus
                  value={newName}
                  maxLength={48}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Planejamento, Ideias do Projeto..."
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-medium outline-none focus:border-sky-400 ${
                    isDark
                      ? "border-white/12 bg-white/[0.06] text-white placeholder:text-white/35"
                      : "border-black/12 bg-black/[0.03] text-neutral-900 placeholder:text-neutral-400"
                  }`}
                />
              </label>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold opacity-75">
                  <Tag className="h-3.5 w-3.5" />
                  <span>Etiqueta colorida (opcional)</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTagColor(null);
                      setTagLabel("");
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedTagColor === null
                        ? "border-sky-400 bg-sky-500/15 text-sky-400"
                        : isDark
                          ? "border-white/12 text-white/60 hover:bg-white/10"
                          : "border-black/12 text-neutral-600 hover:bg-black/5"
                    }`}
                  >
                    Sem etiqueta
                  </button>

                  {BOARD_TAG_PRESETS.map((preset) => {
                    const active = selectedTagColor === preset.color;
                    return (
                      <button
                        key={preset.color}
                        type="button"
                        title={preset.defaultLabel}
                        onClick={() => {
                          setSelectedTagColor(preset.color);
                          if (!tagLabel.trim()) setTagLabel(preset.defaultLabel);
                        }}
                        style={{ backgroundColor: preset.color }}
                        className={`h-6 w-6 rounded-full transition-transform hover:scale-110 ${
                          active
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#141822]"
                            : ""
                        }`}
                      />
                    );
                  })}
                </div>

                {selectedTagColor && (
                  <input
                    type="text"
                    value={tagLabel}
                    maxLength={20}
                    onChange={(e) => setTagLabel(e.target.value)}
                    placeholder="Nome da etiqueta (ex: Trabalho, Design...)"
                    className={`mt-2.5 w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none focus:border-sky-400 ${
                      isDark
                        ? "border-white/12 bg-white/[0.06] text-white"
                        : "border-black/12 bg-black/[0.03] text-neutral-900"
                    }`}
                  />
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className={`rounded-xl px-4 py-2 text-xs font-medium ${
                  isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#ffd02f] px-4 py-2 text-xs font-semibold text-[#141414] shadow-sm hover:bg-[#f6c51c]"
              >
                Criar quadro
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
