"use client";

import React, { useEffect, useState } from "react";
import {
  AlignLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckSquare,
  Copy,
  CreditCard,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Tag,
  Trash2,
  User,
  X
} from "lucide-react";
import type { ThemeMode } from "@/lib/types";
import {
  TRELLO_COVER_COLORS,
  formatShortDueDate,
  getDueStatus,
  uid,
  type TrelloCard,
  type TrelloLabel,
  type TrelloList,
  type TrelloMember
} from "./trello-types";

interface TrelloCardModalProps {
  theme: ThemeMode;
  card: TrelloCard;
  list: TrelloList;
  allLists: TrelloList[];
  labels: TrelloLabel[];
  members: TrelloMember[];
  currentUser: { name: string; color: string; avatarDataUrl?: string };
  onClose: () => void;
  onUpdateCard: (updater: (card: TrelloCard) => TrelloCard) => void;
  onUpdateLabel: (labelId: string, name: string) => void;
  onMoveCard: (targetListId: string, targetIndex: number) => void;
  onCopyCard: (targetListId: string) => void;
  onDeleteCard: () => void;
}

type PopoverKind = "members" | "labels" | "checklist" | "dates" | "cover" | "move" | null;

export function TrelloCardModal({
  theme,
  card,
  list,
  allLists,
  labels,
  members,
  currentUser,
  onClose,
  onUpdateCard,
  onUpdateLabel,
  onMoveCard,
  onCopyCard,
  onDeleteCard
}: TrelloCardModalProps) {
  const isDark = theme === "dark";
  const [title, setTitle] = useState(card.title);
  const [desc, setDesc] = useState(card.description);
  const [editingDesc, setEditingDesc] = useState(false);
  const [popover, setPopover] = useState<PopoverKind>(null);
  const [newChecklistTitle, setNewChecklistTitle] = useState("Checklist");
  const [addingItemFor, setAddingItemFor] = useState<string | null>(null);
  const [newItemText, setNewItemText] = useState("");
  const [commentText, setCommentText] = useState("");
  const [moveListId, setMoveListId] = useState(list.id);
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [editingLabelName, setEditingLabelName] = useState("");

  useEffect(() => {
    setTitle(card.title);
    setDesc(card.description);
  }, [card.id, card.title, card.description]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (popover) setPopover(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, popover]);

  const commitTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== card.title) {
      onUpdateCard((c) => ({ ...c, title: trimmed }));
    } else {
      setTitle(card.title);
    }
  };

  const commitDesc = () => {
    onUpdateCard((c) => ({ ...c, description: desc.trim() }));
    setEditingDesc(false);
  };

  const toggleLabel = (labelId: string) => {
    onUpdateCard((c) => ({
      ...c,
      labelIds: c.labelIds.includes(labelId)
        ? c.labelIds.filter((id) => id !== labelId)
        : [...c.labelIds, labelId]
    }));
  };

  const toggleMember = (memberId: string) => {
    onUpdateCard((c) => ({
      ...c,
      memberIds: c.memberIds.includes(memberId)
        ? c.memberIds.filter((id) => id !== memberId)
        : [...c.memberIds, memberId]
    }));
  };

  const addChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    const t = newChecklistTitle.trim() || "Checklist";
    onUpdateCard((c) => ({
      ...c,
      checklists: [...c.checklists, { id: uid("chk"), title: t, items: [] }]
    }));
    setNewChecklistTitle("Checklist");
    setPopover(null);
  };

  const addChecklistItem = (checklistId: string) => {
    const t = newItemText.trim();
    if (!t) return;
    onUpdateCard((c) => ({
      ...c,
      checklists: c.checklists.map((cl) =>
        cl.id === checklistId
          ? { ...cl, items: [...cl.items, { id: uid("ci"), text: t, done: false }] }
          : cl
      )
    }));
    setNewItemText("");
  };

  const addComment = (e: React.FormEvent) => {
    e.preventDefault();
    const t = commentText.trim();
    if (!t) return;
    onUpdateCard((c) => ({
      ...c,
      comments: [
        {
          id: uid("cmt"),
          authorName: currentUser.name,
          authorColor: currentUser.color,
          text: t,
          createdAt: Date.now()
        },
        ...c.comments
      ]
    }));
    setCommentText("");
  };

  const cardLabels = labels.filter((l) => card.labelIds.includes(l.id));
  const cardMembers = members.filter((m) => card.memberIds.includes(m.id));
  const dueStatus = getDueStatus(card.dueDate, card.dueComplete);

  const surface = isDark ? "bg-[#14171e] text-white" : "bg-[#f4f4f1] text-[#0f1115]";
  const subtleBtn = isDark
    ? "bg-white/[0.08] text-white/85 hover:bg-white/[0.14]"
    : "bg-black/[0.06] text-[#0f1115] hover:bg-black/[0.11]";
  const inputCls = isDark
    ? "border-white/15 bg-[#0b0c0e] text-white placeholder:text-white/40"
    : "border-black/15 bg-white text-[#0f1115] placeholder:text-black/40";

  return (
    <div
      className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-black/60 p-4 pt-10 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={card.title}
        className={`relative my-auto w-full max-w-[768px] overflow-hidden rounded-xl shadow-2xl ${surface}`}
      >
        {/* Capa colorida no topo do modal estilo Trello */}
        {card.coverColor && (
          <div
            style={{ backgroundColor: card.coverColor }}
            className="relative h-28 w-full transition-colors"
          >
            <button
              type="button"
              onClick={() => setPopover(popover === "cover" ? null : "cover")}
              className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md bg-black/25 px-2.5 py-1 text-[12px] font-medium text-white backdrop-blur-xs hover:bg-black/40"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Capa</span>
            </button>
          </div>
        )}

        {/* Botão fechar */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            card.coverColor
              ? "bg-black/25 text-white hover:bg-black/40"
              : isDark
              ? "text-[#9fadbc] hover:bg-white/10"
              : "text-[#44546f] hover:bg-black/10"
          }`}
        >
          <X className="h-4 w-4" />
        </button>

        {/* Cabeçalho do cartão */}
        <div className="px-5 pt-5 pb-2 pr-12">
          <div className="flex items-start gap-3">
            <CreditCard className="mt-1.5 h-5 w-5 shrink-0 opacity-75" />
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
                className={`w-full rounded-md bg-transparent px-1.5 py-0.5 text-[19px] font-semibold leading-snug focus:outline-none ${
                  isDark
                    ? "text-[#dfe6ee] focus:bg-[#22272b] focus:ring-2 focus:ring-[#579dff]"
                    : "text-[#172b4d] focus:bg-white focus:ring-2 focus:ring-[#388bff]"
                }`}
              />
              <p className="mt-0.5 px-1.5 text-[12.5px] opacity-75">
                na lista{" "}
                <button
                  type="button"
                  onClick={() => setPopover(popover === "move" ? null : "move")}
                  className="underline decoration-current/50 underline-offset-2 hover:opacity-100"
                >
                  {list.title}
                </button>
              </p>
            </div>
          </div>
        </div>

        {/* Corpo em 2 colunas (Principal + Ações estilo Trello) */}
        <div className="grid gap-5 px-5 pt-2 pb-6 sm:grid-cols-[1fr_180px]">
          {/* Coluna principal */}
          <div className="min-w-0 space-y-5">
            {/* Linha de metadados: Membros, Etiquetas e Data */}
            {(cardMembers.length > 0 || cardLabels.length > 0 || card.dueDate) && (
              <div className="flex flex-wrap gap-4 pl-8">
                {cardMembers.length > 0 && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold opacity-75">Membros</div>
                    <div className="flex items-center gap-1">
                      {cardMembers.map((m) => (
                        <span
                          key={m.id}
                          title={`${m.name}${m.isOnline ? " (Online)" : ""}`}
                          style={{ backgroundColor: m.color }}
                          className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold text-white"
                        >
                          {m.avatarDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.avatarDataUrl} alt={m.name} className="h-full w-full object-cover" />
                          ) : (
                            m.initials
                          )}
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPopover("members")}
                        className={`flex h-8 w-8 items-center justify-center rounded-full ${subtleBtn}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {cardLabels.length > 0 && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold opacity-75">Etiquetas</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cardLabels.map((lbl) => (
                        <button
                          key={lbl.id}
                          type="button"
                          onClick={() => setPopover("labels")}
                          style={{ backgroundColor: lbl.color, color: lbl.textColor }}
                          className="h-8 min-w-[48px] rounded-[4px] px-3 text-[12px] font-semibold transition-opacity hover:opacity-85"
                        >
                          {lbl.name || "\u00A0"}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPopover("labels")}
                        className={`flex h-8 w-8 items-center justify-center rounded-[4px] ${subtleBtn}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {card.dueDate && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold opacity-75">Data de entrega</div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={card.dueComplete}
                        onChange={() =>
                          onUpdateCard((c) => ({ ...c, dueComplete: !c.dueComplete }))
                        }
                        className="h-4 w-4 cursor-pointer rounded accent-[#0c66e4]"
                      />
                      <button
                        type="button"
                        onClick={() => setPopover("dates")}
                        className={`inline-flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                      >
                        <span>{formatShortDueDate(card.dueDate)}</span>
                        {dueStatus === "complete" && (
                          <span className="rounded bg-[#1f845a] px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                            Concluído
                          </span>
                        )}
                        {dueStatus === "overdue" && (
                          <span className="rounded bg-[#c9372c] px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                            Em atraso
                          </span>
                        )}
                        {dueStatus === "soon" && (
                          <span className="rounded bg-[#e2b203] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#172b4d]">
                            Em breve
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Descrição */}
            <div>
              <div className="mb-2 flex items-center gap-3">
                <AlignLeft className="h-5 w-5 shrink-0 opacity-75" />
                <h3 className="text-[15px] font-semibold">Descrição</h3>
              </div>
              <div className="pl-8">
                {editingDesc ? (
                  <div className="space-y-2">
                    <textarea
                      autoFocus
                      rows={4}
                      value={desc}
                      onChange={(e) => setDesc(e.target.value)}
                      placeholder="Adicione uma descrição mais detalhada..."
                      className={`w-full rounded-lg border p-2.5 text-[13px] focus:border-[#388bff] focus:outline-none ${inputCls}`}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={commitDesc}
                        className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#0055cc]"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDesc(card.description);
                          setEditingDesc(false);
                        }}
                        className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setEditingDesc(true)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setEditingDesc(true);
                    }}
                    className={`min-h-[56px] cursor-pointer whitespace-pre-wrap rounded-lg p-3 text-[13px] transition-colors ${
                      card.description
                        ? isDark
                          ? "hover:bg-white/5"
                          : "hover:bg-black/5"
                        : subtleBtn
                    }`}
                  >
                    {card.description || "Adicione uma descrição mais detalhada..."}
                  </div>
                )}
              </div>
            </div>

            {/* Checklists */}
            {card.checklists.map((cl) => {
              const total = cl.items.length;
              const done = cl.items.filter((i) => i.done).length;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              return (
                <div key={cl.id}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <CheckSquare className="h-5 w-5 shrink-0 opacity-75" />
                      <h3 className="text-[15px] font-semibold">{cl.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCard((c) => ({
                          ...c,
                          checklists: c.checklists.filter((x) => x.id !== cl.id)
                        }))
                      }
                      className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${subtleBtn}`}
                    >
                      Excluir
                    </button>
                  </div>

                  {/* Barra de progresso estilo Trello */}
                  <div className="mb-2.5 flex items-center gap-2.5">
                    <span className="w-8 text-right text-[11px] font-medium tabular-nums opacity-75">
                      {pct}%
                    </span>
                    <div
                      className={`h-2 flex-1 overflow-hidden rounded-full ${
                        isDark ? "bg-white/10" : "bg-[#091e42]/10"
                      }`}
                    >
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct === 100 ? "bg-[#1f845a]" : "bg-[#579dff]"
                        }`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1 pl-8">
                    {cl.items.map((item) => (
                      <div
                        key={item.id}
                        className={`group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] ${
                          isDark ? "hover:bg-white/5" : "hover:bg-black/5"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() =>
                            onUpdateCard((c) => ({
                              ...c,
                              checklists: c.checklists.map((x) =>
                                x.id === cl.id
                                  ? {
                                      ...x,
                                      items: x.items.map((it) =>
                                        it.id === item.id ? { ...it, done: !it.done } : it
                                      )
                                    }
                                  : x
                              )
                            }))
                          }
                          className="h-4 w-4 cursor-pointer rounded accent-[#0c66e4]"
                        />
                        <span className={`flex-1 ${item.done ? "line-through opacity-55" : ""}`}>
                          {item.text}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCard((c) => ({
                              ...c,
                              checklists: c.checklists.map((x) =>
                                x.id === cl.id
                                  ? { ...x, items: x.items.filter((it) => it.id !== item.id) }
                                  : x
                              )
                            }))
                          }
                          className="rounded p-1 opacity-0 transition-opacity hover:bg-black/10 group-hover:opacity-70"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    {addingItemFor === cl.id ? (
                      <div className="mt-2 space-y-2">
                        <input
                          type="text"
                          autoFocus
                          value={newItemText}
                          onChange={(e) => setNewItemText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addChecklistItem(cl.id);
                            }
                            if (e.key === "Escape") {
                              setAddingItemFor(null);
                              setNewItemText("");
                            }
                          }}
                          placeholder="Adicionar um item..."
                          className={`w-full rounded-md border px-2.5 py-1.5 text-[13px] focus:border-[#388bff] focus:outline-none ${inputCls}`}
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => addChecklistItem(cl.id)}
                            className="rounded-md bg-[#0c66e4] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#0055cc]"
                          >
                            Adicionar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAddingItemFor(null);
                              setNewItemText("");
                            }}
                            className={`rounded-md px-2.5 py-1 text-[12px] ${subtleBtn}`}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingItemFor(cl.id);
                          setNewItemText("");
                        }}
                        className={`mt-1 rounded-md px-3 py-1.5 text-[12px] font-medium ${subtleBtn}`}
                      >
                        Adicionar um item
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Atividade / Comentários */}
            <div>
              <div className="mb-2.5 flex items-center gap-3">
                <MessageSquare className="h-5 w-5 shrink-0 opacity-75" />
                <h3 className="text-[15px] font-semibold">Atividade</h3>
              </div>
              <form onSubmit={addComment} className="mb-3 flex items-start gap-2.5">
                <span
                  style={{ backgroundColor: currentUser.color }}
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10.5px] font-bold text-white"
                >
                  {currentUser.avatarDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={currentUser.avatarDataUrl} alt={currentUser.name} className="h-full w-full object-cover" />
                  ) : (
                    currentUser.name.slice(0, 1).toUpperCase()
                  )}
                </span>
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Escrever um comentário..."
                    className={`w-full rounded-lg border px-3 py-2 text-[13px] focus:border-[#388bff] focus:outline-none ${inputCls}`}
                  />
                  {commentText.trim() && (
                    <button
                      type="submit"
                      className="rounded-md bg-[#0c66e4] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#0055cc]"
                    >
                      Salvar
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-2.5 pl-9">
                {card.comments.map((cmt) => (
                  <div key={cmt.id} className="group flex items-start gap-2">
                    <span
                      style={{ backgroundColor: cmt.authorColor }}
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
                    >
                      {cmt.authorName.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <span className="font-semibold">{cmt.authorName}</span>
                        <span className="opacity-60">
                          {new Intl.DateTimeFormat("pt-BR", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit"
                          }).format(new Date(cmt.createdAt))}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCard((c) => ({
                              ...c,
                              comments: c.comments.filter((x) => x.id !== cmt.id)
                            }))
                          }
                          className="ml-auto opacity-0 transition-opacity hover:underline group-hover:opacity-70"
                        >
                          Excluir
                        </button>
                      </div>
                      <div
                        className={`mt-1 rounded-lg px-3 py-2 text-[13px] shadow-xs ${
                          isDark ? "bg-[#22272b]" : "bg-white"
                        }`}
                      >
                        {cmt.text}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar direita estilo Trello */}
          <div className="relative space-y-4">
            <div>
              <div className="mb-1.5 text-[11px] font-semibold opacity-75">Adicionar ao cartão</div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setPopover(popover === "members" ? null : "members")}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <User className="h-3.5 w-3.5" />
                  <span>Membros</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPopover(popover === "labels" ? null : "labels")}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <Tag className="h-3.5 w-3.5" />
                  <span>Etiquetas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPopover(popover === "checklist" ? null : "checklist")}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Checklist</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPopover(popover === "dates" ? null : "dates")}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Datas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPopover(popover === "cover" ? null : "cover")}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Capa</span>
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold opacity-75">Ações</div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMoveListId(list.id);
                    setPopover(popover === "move" ? null : "move");
                  }}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>Mover</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCopyCard(list.id)}
                  className={`flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium ${subtleBtn}`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar</span>
                </button>
                <button
                  type="button"
                  onClick={onDeleteCard}
                  className="flex w-full items-center gap-2 rounded-[4px] bg-[#c9372c]/15 px-2.5 py-1.5 text-[12.5px] font-medium text-[#c9372c] hover:bg-[#c9372c] hover:text-white transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Excluir cartão</span>
                </button>
              </div>
            </div>

            {/* Popovers contextuais estilo Trello */}
            {popover && (
              <div
                className={`absolute right-0 top-0 z-30 w-[264px] rounded-xl border p-3 shadow-2xl ${
                  isDark
                    ? "border-white/15 bg-[#282e33] text-[#b6c2cf]"
                    : "border-black/10 bg-white text-[#172b4d]"
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between border-b border-current/10 pb-2">
                  <span className="text-[12.5px] font-semibold">
                    {popover === "members" && "Membros"}
                    {popover === "labels" && "Etiquetas"}
                    {popover === "checklist" && "Adicionar checklist"}
                    {popover === "dates" && "Data de entrega"}
                    {popover === "cover" && "Capa"}
                    {popover === "move" && "Mover cartão"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPopover(null)}
                    className="rounded p-0.5 opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {popover === "members" && (
                  <div className="space-y-1">
                    {members.map((m) => {
                      const active = card.memberIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMember(m.id)}
                          className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-[12.5px] ${
                            isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                          }`}
                        >
                          <span
                            style={{ backgroundColor: m.color }}
                            className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full text-[10px] font-bold text-white"
                          >
                            {m.avatarDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.avatarDataUrl} alt={m.name} className="h-full w-full object-cover" />
                            ) : (
                              m.initials
                            )}
                          </span>
                          <span className="flex-1 truncate text-left">{m.name}</span>
                          {m.isOnline && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                          {active && <Check className="h-4 w-4 text-[#579dff]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {popover === "labels" && (
                  <div className="space-y-1.5">
                    {labels.map((lbl) => {
                      const active = card.labelIds.includes(lbl.id);
                      if (editingLabelId === lbl.id) {
                        return (
                          <div key={lbl.id} className="flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={editingLabelName}
                              onChange={(e) => setEditingLabelName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  onUpdateLabel(lbl.id, editingLabelName.trim());
                                  setEditingLabelId(null);
                                }
                              }}
                              className={`flex-1 rounded border px-2 py-1 text-[12px] ${inputCls}`}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateLabel(lbl.id, editingLabelName.trim());
                                setEditingLabelId(null);
                              }}
                              className="rounded bg-[#0c66e4] px-2 py-1 text-[11px] font-semibold text-white"
                            >
                              OK
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div key={lbl.id} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleLabel(lbl.id)}
                            className="h-4 w-4 cursor-pointer accent-[#0c66e4]"
                          />
                          <button
                            type="button"
                            onClick={() => toggleLabel(lbl.id)}
                            style={{ backgroundColor: lbl.color, color: lbl.textColor }}
                            className="h-7 flex-1 truncate rounded-[4px] px-2.5 text-left text-[12px] font-semibold"
                          >
                            {lbl.name || "\u00A0"}
                          </button>
                          <button
                            type="button"
                            title="Renomear etiqueta"
                            onClick={() => {
                              setEditingLabelId(lbl.id);
                              setEditingLabelName(lbl.name);
                            }}
                            className="rounded px-1.5 py-1 text-[11px] opacity-60 hover:bg-black/10 hover:opacity-100"
                          >
                            Editar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {popover === "checklist" && (
                  <form onSubmit={addChecklist} className="space-y-2.5">
                    <input
                      type="text"
                      autoFocus
                      value={newChecklistTitle}
                      onChange={(e) => setNewChecklistTitle(e.target.value)}
                      placeholder="Título da checklist"
                      className={`w-full rounded-md border px-2.5 py-1.5 text-[12.5px] ${inputCls}`}
                    />
                    <button
                      type="submit"
                      className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0055cc]"
                    >
                      Adicionar
                    </button>
                  </form>
                )}

                {popover === "dates" && (
                  <div className="space-y-2.5">
                    <input
                      type="date"
                      value={card.dueDate || ""}
                      onChange={(e) =>
                        onUpdateCard((c) => ({
                          ...c,
                          dueDate: e.target.value || null,
                          dueComplete: e.target.value ? c.dueComplete : false
                        }))
                      }
                      className={`w-full rounded-md border px-2.5 py-1.5 text-[12.5px] ${inputCls}`}
                    />
                    {card.dueDate && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateCard((c) => ({ ...c, dueDate: null, dueComplete: false }));
                          setPopover(null);
                        }}
                        className={`w-full rounded-md py-1.5 text-[12px] font-medium ${subtleBtn}`}
                      >
                        Remover data
                      </button>
                    )}
                  </div>
                )}

                {popover === "cover" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-5 gap-1.5">
                      {TRELLO_COVER_COLORS.map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => onUpdateCard((c) => ({ ...c, coverColor: col }))}
                          style={{ backgroundColor: col }}
                          className={`h-7 rounded-[4px] transition-transform ${
                            card.coverColor === col ? "ring-2 ring-[#388bff] scale-105" : "hover:opacity-90"
                          }`}
                        />
                      ))}
                    </div>
                    {card.coverColor && (
                      <>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateCard((c) => ({ ...c, coverSize: "normal" }))}
                            className={`flex-1 rounded-md py-1 text-[11.5px] font-medium ${
                              card.coverSize === "normal"
                                ? "bg-[#0c66e4] text-white"
                                : subtleBtn
                            }`}
                          >
                            Topo
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateCard((c) => ({ ...c, coverSize: "full" }))}
                            className={`flex-1 rounded-md py-1 text-[11.5px] font-medium ${
                              card.coverSize === "full"
                                ? "bg-[#0c66e4] text-white"
                                : subtleBtn
                            }`}
                          >
                            Cartão inteiro
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCard((c) => ({ ...c, coverColor: null, coverSize: "normal" }));
                            setPopover(null);
                          }}
                          className={`w-full rounded-md py-1.5 text-[12px] font-medium ${subtleBtn}`}
                        >
                          Remover capa
                        </button>
                      </>
                    )}
                  </div>
                )}

                {popover === "move" && (
                  <div className="space-y-2.5">
                    <label className="block text-[11px] font-semibold opacity-75">Lista</label>
                    <select
                      value={moveListId}
                      onChange={(e) => setMoveListId(e.target.value)}
                      className={`w-full rounded-md border px-2.5 py-1.5 text-[12.5px] ${inputCls}`}
                    >
                      {allLists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const target = allLists.find((l) => l.id === moveListId);
                        onMoveCard(moveListId, target ? target.cards.length : 0);
                        setPopover(null);
                      }}
                      className="w-full rounded-md bg-[#0c66e4] py-1.5 text-[12px] font-semibold text-white hover:bg-[#0055cc]"
                    >
                      Mover
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
