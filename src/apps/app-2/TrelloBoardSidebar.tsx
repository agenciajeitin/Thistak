"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Home, Plus, Star, Trello, X } from "lucide-react";
import type { ThemeMode } from "@/lib/types";
import { resolveTrelloBackground, type TrelloBoard } from "./trello-types";
import { TrelloBackgroundPicker } from "./TrelloBoardHome";

interface TrelloBoardSidebarProps {
  open: boolean;
  theme: ThemeMode;
  boards: TrelloBoard[];
  activeBoardId: string;
  onGoHome: () => void;
  onToggleOpen: () => void;
  onSelectBoard: (boardId: string) => void;
  onToggleStar: (boardId: string) => void;
  onCreateBoard: (title: string, backgroundId: string) => void;
}

export function TrelloBoardSidebar({
  open,
  theme,
  boards,
  activeBoardId,
  onGoHome,
  onToggleOpen,
  onSelectBoard,
  onToggleStar,
  onCreateBoard
}: TrelloBoardSidebarProps) {
  const isDark = theme === "dark";
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBgId, setNewBgId] = useState("trello-ocean");

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onCreateBoard(title, newBgId);
    setNewTitle("");
    setCreating(false);
  };

  if (!open) {
    return (
      <div
        className={`relative z-20 flex h-full w-4 shrink-0 flex-col items-center border-r ${
          isDark ? "border-white/10 bg-[#14171e]" : "border-black/10 bg-white"
        }`}
      >
        <button
          type="button"
          onClick={onToggleOpen}
          title="Abrir barra lateral de quadros"
          className={`mt-3 flex h-6 w-6 translate-x-2 items-center justify-center rounded-full border shadow-md transition-transform hover:scale-105 ${
            isDark
              ? "border-white/20 bg-[#14171e] text-white/90 hover:bg-[#1e232d]"
              : "border-black/10 bg-white text-[#172b4d] hover:bg-[#f4f5f7]"
          }`}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside
      className={`relative z-20 flex h-full w-[252px] shrink-0 flex-col border-r ${
        isDark
          ? "border-white/[0.08] bg-[#14171e] text-white/90"
          : "border-black/[0.08] bg-white text-[#172b4d]"
      }`}
    >
      {/* Cabeçalho do Workspace (sólido, sem glass) */}
      <div
        className={`flex items-center justify-between border-b px-3 py-2.5 ${
          isDark ? "border-white/[0.08]" : "border-black/[0.07]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#0079bf] to-[#026aa7] text-white shadow-sm">
            <Trello className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold leading-tight">thistakOS</div>
            <div className="text-[10.5px] opacity-60">Área de trabalho</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          title="Recolher barra lateral"
          className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
            isDark ? "text-white/70 hover:bg-white/10 hover:text-white" : "text-black/60 hover:bg-black/5 hover:text-black"
          }`}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Botão Voltar para Página Inicial */}
      <div className="px-2 pt-2.5">
        <button
          type="button"
          onClick={onGoHome}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold transition-colors ${
            isDark
              ? "bg-white/[0.06] text-white hover:bg-white/[0.12]"
              : "bg-[#f4f5f7] text-[#172b4d] hover:bg-[#e8eaef]"
          }`}
        >
          <Home className="h-3.5 w-3.5 text-[#0c66e4]" />
          <span>Página Inicial</span>
        </button>
      </div>

      {/* Lista de quadros */}
      <div className="flex-1 overflow-y-auto px-2 py-3">
        <div className="mb-1.5 flex items-center justify-between px-1.5">
          <span className="text-[11.5px] font-semibold tracking-wide opacity-70">
            Seus quadros
          </span>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            title="Criar novo quadro"
            className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
              isDark ? "text-white/75 hover:bg-white/10 hover:text-white" : "text-black/65 hover:bg-black/5 hover:text-black"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {creating && (
          <form
            onSubmit={handleCreate}
            className={`mb-2.5 rounded-xl border p-2.5 shadow-lg ${
              isDark ? "border-white/15 bg-[#1b1f29]" : "border-black/10 bg-[#f4f5f7]"
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold opacity-85">Criar quadro</span>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded p-0.5 opacity-60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Título do quadro..."
              className={`mb-2.5 w-full rounded-md border px-2.5 py-1.5 text-[12px] focus:border-[#0c66e4] focus:outline-none ${
                isDark
                  ? "border-white/15 bg-[#0e1016] text-white placeholder:text-white/40"
                  : "border-black/10 bg-white text-[#172b4d] placeholder:text-black/40"
              }`}
            />
            <div className="mb-2.5">
              <TrelloBackgroundPicker
                value={newBgId}
                onChange={setNewBgId}
                isDark={isDark}
                compact
              />
            </div>
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="w-full rounded-md bg-[#0c66e4] py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0055cc] disabled:opacity-40"
            >
              Criar
            </button>
          </form>
        )}

        <div className="space-y-0.5">
          {boards.map((board) => {
            const active = board.id === activeBoardId;
            const bg = resolveTrelloBackground(board.backgroundId, isDark);
            return (
              <div
                key={board.id}
                onClick={() => onSelectBoard(board.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelectBoard(board.id);
                }}
                className={`group flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[12.5px] transition-colors ${
                  active
                    ? isDark
                      ? "bg-white/15 font-semibold text-white"
                      : "bg-[#0c66e4]/10 font-semibold text-[#0c66e4]"
                    : isDark
                      ? "text-white/80 hover:bg-white/10"
                      : "text-[#172b4d]/85 hover:bg-black/[0.05]"
                }`}
              >
                <span
                  style={{ background: bg.preview }}
                  className="h-5 w-6 shrink-0 rounded-[4px] border border-black/15"
                />
                <span className="flex-1 truncate">{board.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStar(board.id);
                  }}
                  title={board.starred ? "Remover favorito" : "Favoritar quadro"}
                  className={`rounded p-0.5 transition-opacity ${
                    board.starred
                      ? "text-[#f5cd47] opacity-100"
                      : "opacity-0 group-hover:opacity-70 hover:text-[#f5cd47]"
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${board.starred ? "fill-current" : ""}`} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
