"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  FolderKanban,
  Layers,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Users,
  X
} from "lucide-react";
import type { ThemeMode } from "@/lib/types";
import {
  TRELLO_BACKGROUNDS,
  TRELLO_BOARD_TEMPLATES,
  resolveTrelloBackground,
  type TrelloBoard,
  type TrelloBoardTemplate,
  type TrelloMember
} from "./trello-types";

interface TrelloBackgroundPickerProps {
  value: string;
  onChange: (nextBgId: string) => void;
  isDark: boolean;
  compact?: boolean;
}

export function TrelloBackgroundPicker({
  value,
  onChange,
  isDark,
  compact = false
}: TrelloBackgroundPickerProps) {
  const [tab, setTab] = useState<"gradients" | "solids" | "custom" | "photos">("gradients");
  const [customSolid, setCustomSolid] = useState("#2563eb");
  const [customGradA, setCustomGradA] = useState("#0ea5e9");
  const [customGradB, setCustomGradB] = useState("#8b5cf6");

  const gradients = useMemo(
    () => TRELLO_BACKGROUNDS.filter((b) => b.type === "gradient"),
    []
  );
  const solids = useMemo(
    () => TRELLO_BACKGROUNDS.filter((b) => b.type === "solid"),
    []
  );
  const photos = useMemo(
    () => TRELLO_BACKGROUNDS.filter((b) => b.type === "photo"),
    []
  );

  const tabClass = (active: boolean) =>
    `rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
      active
        ? "bg-[#0c66e4] text-white"
        : isDark
          ? "text-white/70 hover:bg-white/10 hover:text-white"
          : "text-[#172b4d]/75 hover:bg-black/5 hover:text-[#172b4d]"
    }`;

  return (
    <div className="space-y-2.5">
      <div
        className={`flex items-center gap-1 rounded-lg p-1 ${
          isDark ? "bg-[#0e1016]" : "bg-[#ebecf0]"
        }`}
      >
        <button type="button" onClick={() => setTab("gradients")} className={tabClass(tab === "gradients")}>
          Degradês
        </button>
        <button type="button" onClick={() => setTab("solids")} className={tabClass(tab === "solids")}>
          Cores
        </button>
        <button type="button" onClick={() => setTab("custom")} className={tabClass(tab === "custom")}>
          Livre
        </button>
        <button type="button" onClick={() => setTab("photos")} className={tabClass(tab === "photos")}>
          Fotos
        </button>
      </div>

      {tab === "gradients" && (
        <div className={`grid gap-1.5 ${compact ? "grid-cols-4" : "grid-cols-4 sm:grid-cols-6"}`}>
          {gradients.map((bg) => {
            const active = value === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                title={bg.label}
                onClick={() => onChange(bg.id)}
                style={{ background: bg.preview }}
                className={`relative flex h-9 items-center justify-center rounded-lg border transition-transform ${
                  active
                    ? "scale-[1.04] border-[#388bff] ring-2 ring-[#388bff]"
                    : "border-black/10 opacity-95 hover:opacity-100"
                }`}
              >
                {active && (
                  <Check
                    className={`h-4 w-4 ${bg.tone === "light" ? "text-[#172b4d]" : "text-white drop-shadow"}`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {tab === "solids" && (
        <div className={`grid gap-1.5 ${compact ? "grid-cols-4" : "grid-cols-5 sm:grid-cols-7"}`}>
          {solids.map((bg) => {
            const active = value === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                title={bg.label}
                onClick={() => onChange(bg.id)}
                style={{ background: bg.preview }}
                className={`relative flex h-9 items-center justify-center rounded-lg border transition-transform ${
                  active
                    ? "scale-[1.04] border-[#388bff] ring-2 ring-[#388bff]"
                    : isDark
                      ? "border-white/15 opacity-95 hover:opacity-100"
                      : "border-black/15 opacity-95 hover:opacity-100"
                }`}
              >
                {active && (
                  <Check
                    className={`h-4 w-4 ${
                      bg.tone === "light"
                        ? "text-[#172b4d]"
                        : bg.tone === "system"
                          ? "text-[#0c66e4]"
                          : "text-white drop-shadow"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {tab === "custom" && (
        <div className="space-y-2.5">
          {/* Cor sólida livre */}
          <div
            className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
              isDark ? "border-white/10 bg-[#0e1016]" : "border-black/10 bg-[#f4f5f7]"
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={customSolid}
                onChange={(e) => {
                  setCustomSolid(e.target.value);
                  onChange(`custom:${e.target.value}`);
                }}
                className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <div>
                <div className="text-[11.5px] font-semibold">Cor sólida livre</div>
                <div className="text-[10px] opacity-60">{customSolid.toUpperCase()}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChange(`custom:${customSolid}`)}
              className="rounded-md bg-[#0c66e4] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0055cc]"
            >
              Usar
            </button>
          </div>

          {/* Degradê livre com 2 cores */}
          <div
            className={`rounded-lg border p-2.5 ${
              isDark ? "border-white/10 bg-[#0e1016]" : "border-black/10 bg-[#f4f5f7]"
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11.5px] font-semibold">Degradê personalizado</span>
              <button
                type="button"
                onClick={() => onChange(`custom-grad:${customGradA},${customGradB}`)}
                className="rounded-md bg-[#0c66e4] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0055cc]"
              >
                Aplicar
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={customGradA}
                onChange={(e) => {
                  setCustomGradA(e.target.value);
                  onChange(`custom-grad:${e.target.value},${customGradB}`);
                }}
                className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                title="Cor inicial"
              />
              <div
                className="h-7 flex-1 rounded-md border border-black/15"
                style={{
                  background: `linear-gradient(135deg, ${customGradA} 0%, ${customGradB} 100%)`
                }}
              />
              <input
                type="color"
                value={customGradB}
                onChange={(e) => {
                  setCustomGradB(e.target.value);
                  onChange(`custom-grad:${customGradA},${e.target.value}`);
                }}
                className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                title="Cor final"
              />
            </div>
          </div>
        </div>
      )}

      {tab === "photos" && (
        <div className="grid grid-cols-4 gap-1.5">
          {photos.map((bg) => {
            const active = value === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                title={bg.label}
                onClick={() => onChange(bg.id)}
                style={{ background: bg.preview }}
                className={`relative flex h-11 items-center justify-center rounded-lg border transition-transform ${
                  active
                    ? "scale-[1.03] border-[#388bff] ring-2 ring-[#388bff]"
                    : "border-black/15 opacity-95 hover:opacity-100"
                }`}
              >
                {active && <Check className="h-4 w-4 text-white drop-shadow" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface TrelloBoardHomeProps {
  theme: ThemeMode;
  myUserId: string;
  boards: TrelloBoard[];
  resolveBoardMembers: (board: TrelloBoard) => TrelloMember[];
  availablePeopleToInvite: TrelloMember[];
  onOpenBoard: (boardId: string) => void;
  onToggleStar: (boardId: string) => void;
  onDeleteBoard: (boardId: string) => void;
  onCreateBoard: (opts: {
    title: string;
    backgroundId: string;
    listTitles?: string[];
    initialMemberIds?: string[];
  }) => void;
}

export function TrelloBoardHome({
  theme,
  myUserId,
  boards,
  resolveBoardMembers,
  availablePeopleToInvite,
  onOpenBoard,
  onToggleStar,
  onDeleteBoard,
  onCreateBoard
}: TrelloBoardHomeProps) {
  const isDark = theme === "dark";
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBgId, setNewBgId] = useState("trello-ocean");
  const [selectedTemplate, setSelectedTemplate] = useState<TrelloBoardTemplate | null>(null);
  const [inviteIds, setInviteIds] = useState<string[]>([]);

  const openCreateModal = (tpl?: TrelloBoardTemplate) => {
    setSelectedTemplate(tpl || null);
    setNewTitle(tpl ? tpl.title : "");
    setNewBgId(tpl ? tpl.backgroundId : "trello-ocean");
    setInviteIds([]);
    setCreateOpen(true);
  };

  const handleConfirmCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || "Novo Quadro";
    onCreateBoard({
      title,
      backgroundId: newBgId,
      listTitles: selectedTemplate?.lists,
      initialMemberIds: inviteIds
    });
    setCreateOpen(false);
  };

  const filteredBoards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...boards]
      .filter((b) => (!q ? true : b.title.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.starred) - Number(a.starred) || b.updatedAt - a.updatedAt);
  }, [boards, query]);

  // Quadros que criamos: ESTRITAMENTE os criados por mim (nunca vaza quadros de outra pessoa)
  const createdByMe = useMemo(
    () => filteredBoards.filter((b) => b.createdById === myUserId),
    [filteredBoards, myUserId]
  );

  // Quadros que fazemos parte: criados por outra pessoa, onde fui explicitamente adicionado
  const partOfBoards = useMemo(
    () =>
      filteredBoards.filter(
        (b) =>
          Boolean(b.createdById) &&
          b.createdById !== myUserId &&
          Array.isArray(b.memberIds) &&
          b.memberIds.includes(myUserId)
      ),
    [filteredBoards, myUserId]
  );

  const previewResolved = resolveTrelloBackground(newBgId, isDark);

  const renderBoardCard = (board: TrelloBoard, canDelete: boolean) => {
    const bg = resolveTrelloBackground(board.backgroundId, isDark);
    const boardMembers = resolveBoardMembers(board);
    const totalCards = board.lists.reduce((acc, l) => acc + l.cards.length, 0);

    return (
      <div
        key={board.id}
        onClick={() => onOpenBoard(board.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onOpenBoard(board.id);
        }}
        className={`group flex cursor-pointer flex-col overflow-hidden rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-lg ${
          isDark
            ? "border-white/[0.08] bg-[#161922] hover:border-white/20"
            : "border-black/[0.08] bg-white hover:border-black/20"
        }`}
      >
        {/* Capa do quadro com contraste automático */}
        <div
          style={bg.style}
          className={`relative flex h-24 flex-col justify-between p-3 ${
            bg.isSystem ? (isDark ? "bg-[#1e232d]" : "bg-[#e5e7eb]") : ""
          }`}
        >
          {bg.isPhoto && <div className="pointer-events-none absolute inset-0 bg-black/25" />}

          <div className="relative z-10 flex items-start justify-between gap-2">
            <h3
              className={`line-clamp-2 text-[14px] font-bold leading-snug tracking-tight ${
                bg.isLightBg ? "text-[#172b4d]" : "text-white drop-shadow-xs"
              }`}
            >
              {board.title}
            </h3>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleStar(board.id);
              }}
              title={board.starred ? "Remover favorito" : "Favoritar"}
              className={`shrink-0 rounded-md p-1 transition-opacity ${
                board.starred
                  ? "text-[#f5cd47] opacity-100"
                  : bg.isLightBg
                    ? "text-[#172b4d]/55 opacity-0 group-hover:opacity-100 hover:bg-black/10"
                    : "text-white/80 opacity-0 group-hover:opacity-100 hover:bg-black/20"
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${board.starred ? "fill-current" : ""}`} />
            </button>
          </div>

          <div
            className={`relative z-10 flex items-center gap-2 text-[10.5px] font-medium ${
              bg.isLightBg ? "text-[#172b4d]/75" : "text-white/85"
            }`}
          >
            <span>
              {board.lists.length} {board.lists.length === 1 ? "lista" : "listas"}
            </span>
            <span>·</span>
            <span>
              {totalCards} {totalCards === 1 ? "cartão" : "cartões"}
            </span>
          </div>
        </div>

        {/* Rodapé sólido com membros do quadro */}
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center -space-x-1.5">
            {boardMembers.map((m) => (
              <span
                key={m.id}
                title={`${m.name} · ${m.isOnline ? "Online" : "Offline"}`}
                style={{ backgroundColor: m.color }}
                className={`relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 text-[9px] font-bold text-white ${
                  m.isOnline
                    ? "border-emerald-400"
                    : isDark
                      ? "border-[#161922] opacity-65"
                      : "border-white opacity-70"
                }`}
              >
                {m.avatarDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.avatarDataUrl} alt={m.name} className="h-full w-full object-cover" />
                ) : (
                  m.initials
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {board.createdByName && board.createdById && board.createdById !== myUserId && (
              <span className={`truncate text-[10.5px] ${isDark ? "text-white/45" : "text-black/50"}`}>
                por {board.createdByName}
              </span>
            )}
            {canDelete && boards.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteBoard(board.id);
                }}
                title="Excluir quadro"
                className={`rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 ${
                  isDark
                    ? "text-white/50 hover:bg-red-500/20 hover:text-red-400"
                    : "text-black/45 hover:bg-red-500/10 hover:text-red-600"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden select-none ${
        isDark ? "bg-[#0e1016] text-white" : "bg-[#f4f5f7] text-[#172b4d]"
      }`}
    >
      {/* Topo sólido do Hub Trello */}
      <header
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4 ${
          isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.08] bg-white"
        }`}
      >
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/trello-app.png"
            alt="Trello"
            className="h-8 w-8 rounded-xl shadow-sm"
          />
          <div>
            <h1 className="text-[16px] font-bold tracking-tight">Página Inicial · Quadros</h1>
            <p className={`text-[11.5px] ${isDark ? "text-white/50" : "text-[#172b4d]/60"}`}>
              {createdByMe.length} {createdByMe.length === 1 ? "criado por você" : "criados por você"} ·{" "}
              {partOfBoards.length} {partOfBoards.length === 1 ? "que você faz parte" : "que você faz parte"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 ${
              isDark
                ? "border-white/10 bg-[#0e1016] text-white"
                : "border-black/10 bg-[#f4f5f7] text-[#172b4d]"
            }`}
          >
            <Search className="h-3.5 w-3.5 opacity-55" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar quadros..."
              className="w-36 bg-transparent text-[12px] outline-none sm:w-48"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="opacity-60 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => openCreateModal()}
            style={{ backgroundColor: "var(--user-accent, #0c66e4)" }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" strokeWidth={2.4} />
            <span>Novo quadro</span>
          </button>
        </div>
      </header>

      {/* Conteúdo rolável com as 3 seções */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-6xl space-y-7">
          {/* 1. Quadros que criamos */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-[#0c66e4]" />
              <h2 className="text-[13.5px] font-bold tracking-tight">Quadros que criamos</h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  isDark ? "bg-white/10 text-white/70" : "bg-black/[0.06] text-[#172b4d]/70"
                }`}
              >
                {createdByMe.length}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {createdByMe.map((board) => renderBoardCard(board, true))}

              {/* Card de criação rápida */}
              <button
                type="button"
                onClick={() => openCreateModal()}
                className={`flex min-h-[138px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                  isDark
                    ? "border-white/15 bg-[#14171e]/60 text-white/70 hover:border-[#388bff] hover:bg-[#14171e] hover:text-white"
                    : "border-black/15 bg-white/70 text-[#172b4d]/70 hover:border-[#0c66e4] hover:bg-white hover:text-[#172b4d]"
                }`}
              >
                <span
                  style={{
                    backgroundColor: "var(--user-accent-soft, rgba(12, 102, 228, 0.15))",
                    color: "var(--user-accent, #0c66e4)"
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <Plus className="h-5 w-5" />
                </span>
                <span className="text-[12.5px] font-semibold">Criar novo quadro</span>
              </button>
            </div>
          </section>

          {/* 2. Quadros que fazemos parte */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-500" />
              <h2 className="text-[13.5px] font-bold tracking-tight">Quadros que fazemos parte</h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  isDark ? "bg-white/10 text-white/70" : "bg-black/[0.06] text-[#172b4d]/70"
                }`}
              >
                {partOfBoards.length}
              </span>
            </div>

            {partOfBoards.length > 0 ? (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {partOfBoards.map((board) => renderBoardCard(board, false))}
              </div>
            ) : (
              <div
                className={`flex items-center gap-3 rounded-xl border px-4 py-4 text-[12px] ${
                  isDark
                    ? "border-white/[0.08] bg-[#14171e] text-white/55"
                    : "border-black/[0.07] bg-white text-[#172b4d]/60"
                }`}
              >
                <Users className="h-4 w-4 shrink-0 opacity-60" />
                <span>
                  Nenhum quadro compartilhado com você ainda. Quando alguém te adicionar a um quadro, ele aparecerá aqui automaticamente.
                </span>
              </div>
            )}
          </section>

          {/* 3. Quadros novos (Modelos prontos) */}
          <section className="pb-4">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h2 className="text-[13.5px] font-bold tracking-tight">Quadros novos · Começar rápido</h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {TRELLO_BOARD_TEMPLATES.map((tpl) => {
                const bg = resolveTrelloBackground(tpl.backgroundId, isDark);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => openCreateModal(tpl)}
                    className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${
                      isDark
                        ? "border-white/[0.08] bg-[#161922] hover:border-white/20"
                        : "border-black/[0.08] bg-white hover:border-black/20"
                    }`}
                  >
                    <div
                      style={bg.style}
                      className="flex h-16 items-end justify-between p-3"
                    >
                      <span
                        className={`text-[13px] font-bold leading-tight ${
                          bg.isLightBg ? "text-[#172b4d]" : "text-white drop-shadow-xs"
                        }`}
                      >
                        {tpl.title}
                      </span>
                      <Layers
                        className={`h-4 w-4 shrink-0 opacity-75 ${
                          bg.isLightBg ? "text-[#172b4d]" : "text-white"
                        }`}
                      />
                    </div>
                    <div className="px-3 py-2.5">
                      <p className={`text-[11px] leading-snug ${isDark ? "text-white/60" : "text-[#172b4d]/65"}`}>
                        {tpl.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Modal Criar Novo Quadro (sólido, com cores + degradês + convite opcional) */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleConfirmCreate}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[460px] overflow-hidden rounded-2xl border shadow-2xl ${
              isDark
                ? "border-white/15 bg-[#161922] text-white"
                : "border-black/10 bg-white text-[#172b4d]"
            }`}
          >
            {/* Preview ao vivo da capa do quadro */}
            <div
              style={previewResolved.style}
              className={`relative flex h-28 flex-col justify-between p-4 ${
                previewResolved.isSystem ? (isDark ? "bg-[#1e232d]" : "bg-[#e5e7eb]") : ""
              }`}
            >
              {previewResolved.isPhoto && (
                <div className="pointer-events-none absolute inset-0 bg-black/25" />
              )}
              <div className="relative z-10 flex items-center justify-between">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    previewResolved.isLightBg
                      ? "bg-black/10 text-[#172b4d]"
                      : "bg-black/30 text-white"
                  }`}
                >
                  Prévia · {previewResolved.isLightBg ? "Texto escuro" : "Texto claro"}
                </span>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className={`rounded-full p-1 transition-colors ${
                    previewResolved.isLightBg
                      ? "bg-black/10 text-[#172b4d] hover:bg-black/20"
                      : "bg-black/30 text-white hover:bg-black/45"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div
                className={`relative z-10 truncate text-[17px] font-bold tracking-tight ${
                  previewResolved.isLightBg ? "text-[#172b4d]" : "text-white drop-shadow-xs"
                }`}
              >
                {newTitle.trim() || "Novo Quadro"}
              </div>
            </div>

            <div className="space-y-4 p-4">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-semibold opacity-80">
                  Título do quadro
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Lançamento, Estudos, Viagem..."
                  className={`w-full rounded-xl border px-3 py-2 text-[13px] outline-none focus:border-[#0c66e4] ${
                    isDark
                      ? "border-white/15 bg-[#0e1016] text-white placeholder:text-white/40"
                      : "border-black/15 bg-[#f4f5f7] text-[#172b4d] placeholder:text-black/40"
                  }`}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold opacity-80">
                  <Palette className="h-3.5 w-3.5" />
                  <span>Cor ou degradê do quadro</span>
                </div>
                <TrelloBackgroundPicker
                  value={newBgId}
                  onChange={setNewBgId}
                  isDark={isDark}
                />
              </div>

              {availablePeopleToInvite.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11.5px] font-semibold opacity-80">
                    Adicionar pessoas ao quadro (opcional)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {availablePeopleToInvite.map((p) => {
                      const checked = inviteIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setInviteIds((prev) =>
                              checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            )
                          }
                          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                            checked
                              ? "border-[#0c66e4] bg-[#0c66e4]/15 text-[#0c66e4]"
                              : isDark
                                ? "border-white/15 bg-[#0e1016] text-white/80 hover:border-white/30"
                                : "border-black/15 bg-[#f4f5f7] text-[#172b4d] hover:border-black/30"
                          }`}
                        >
                          <span
                            style={{ backgroundColor: p.color }}
                            className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full text-[9px] font-bold text-white"
                          >
                            {p.avatarDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.avatarDataUrl} alt={p.name} className="h-full w-full object-cover" />
                            ) : (
                              p.initials
                            )}
                          </span>
                          <span>{p.name}</span>
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className={`rounded-xl px-3.5 py-2 text-[12px] font-semibold ${
                    isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                  }`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0c66e4] px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#0055cc]"
                >
                  Criar quadro
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
