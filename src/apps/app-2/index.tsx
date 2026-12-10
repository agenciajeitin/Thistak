"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckSquare,
  ClipboardPaste,
  Clock,
  Copy,
  Filter,
  MessageSquare,
  MoreHorizontal,
  Palette,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X
} from "lucide-react";
import type { AppRuntimeContext } from "@/lib/types";
import {
  TRELLO_LIST_COLORS,
  createDefaultBoard,
  createInitialTrelloState,
  formatShortDueDate,
  getDueStatus,
  getInitials,
  resolveTrelloBackground,
  uid,
  type TrelloAppState,
  type TrelloBoard,
  type TrelloCard,
  type TrelloList,
  type TrelloMember,
  type TrelloMemberSnapshot
} from "./trello-types";
import { TrelloBoardSidebar } from "./TrelloBoardSidebar";
import { TrelloBoardHome, TrelloBackgroundPicker } from "./TrelloBoardHome";
import { TrelloCardModal } from "./TrelloCardModal";

interface DragCardPayload {
  kind: "card";
  cardId: string;
  sourceListId: string;
}

interface DragListPayload {
  kind: "list";
  listId: string;
}

type DragPayload = DragCardPayload | DragListPayload;

function normalizeTrelloState(raw: Record<string, unknown> | undefined): TrelloAppState {
  if (raw && Array.isArray(raw.boards) && raw.boards.length > 0) {
    const boards = raw.boards as TrelloBoard[];
    const activeBoardId =
      typeof raw.activeBoardId === "string" && boards.some((b) => b.id === raw.activeBoardId)
        ? raw.activeBoardId
        : boards[0].id;
    return {
      boards,
      activeBoardId,
      expandLabels: Boolean(raw.expandLabels),
      sidebarOpen: typeof raw.sidebarOpen === "boolean" ? raw.sidebarOpen : true
    };
  }
  return createInitialTrelloState();
}

export function App2({
  theme = "light",
  userProfile,
  state,
  setState,
  openContextMenu,
  onlinePeers = [],
  onInvitePeerToApp
}: AppRuntimeContext) {
  const isDark = theme === "dark";
  const trello = useMemo(() => normalizeTrelloState(state), [state]);
  const myUserId = userProfile?.userId || "me";

  // Navegação local por usuário: começa na Página Inicial de quadros
  const [viewMode, setViewMode] = useState<"home" | "board">("home");
  const [localBoardId, setLocalBoardId] = useState<string>(trello.activeBoardId);
  const [membersPopoverOpen, setMembersPopoverOpen] = useState(false);

  // Ao aceitar um convite para um quadro específico do Trello, abre direto nele
  useEffect(() => {
    const onOpenInvite = (e: Event) => {
      const boardId = (e as CustomEvent<{ boardId?: string }>).detail?.boardId;
      if (!boardId) return;
      setLocalBoardId(boardId);
      setViewMode("board");
      setOpenCardRef(null);
      setBoardMenuOpen(false);
      setMembersPopoverOpen(false);
    };
    window.addEventListener("thistak:open-trello-board", onOpenInvite);
    return () => window.removeEventListener("thistak:open-trello-board", onOpenInvite);
  }, []);

  const activeBoard = useMemo(
    () =>
      trello.boards.find((b) => b.id === localBoardId) ||
      trello.boards.find((b) => b.id === trello.activeBoardId) ||
      trello.boards[0],
    [trello.boards, localBoardId, trello.activeBoardId]
  );

  const [invitedMemberId, setInvitedMemberId] = useState<string | null>(null);

  // Catálogo de todas as pessoas conhecidas (você + peers online + última pessoa vista)
  const knownPeople: TrelloMember[] = useMemo(() => {
    const meName = userProfile?.name || "Você";
    const meColor = userProfile?.color || "#38bdf8";
    const list: TrelloMember[] = [
      {
        id: myUserId,
        name: meName,
        initials: getInitials(meName),
        color: meColor,
        avatarDataUrl: userProfile?.avatarDataUrl,
        isOnline: true
      }
    ];
    const seenIds = new Set<string>([myUserId]);

    for (const peer of onlinePeers) {
      const pid = peer.userId || `peer-${peer.name.trim().toLowerCase()}`;
      if (seenIds.has(pid)) continue;
      seenIds.add(pid);
      list.push({
        id: pid,
        name: peer.name,
        initials: getInitials(peer.name),
        color: peer.color,
        avatarDataUrl: peer.avatarDataUrl,
        isOnline: true,
        clientId: peer.clientId
      });
    }

    if (onlinePeers.length === 0 && typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("thistak_last_companion_v1");
        if (raw) {
          const last = JSON.parse(raw) as {
            userId?: string;
            name?: string;
            color?: string;
            avatarDataUrl?: string;
          };
          if (last.name) {
            const pid = last.userId || `peer-${last.name.trim().toLowerCase()}`;
            if (!seenIds.has(pid)) {
              seenIds.add(pid);
              list.push({
                id: pid,
                name: last.name,
                initials: getInitials(last.name),
                color: last.color || "#8b5cf6",
                avatarDataUrl: last.avatarDataUrl,
                isOnline: false
              });
            }
          }
        }
      } catch {
        // ignora
      }
    }
    return list;
  }, [myUserId, onlinePeers, userProfile?.avatarDataUrl, userProfile?.color, userProfile?.name]);

  // Resolve APENAS os membros que fazem parte de um quadro específico (sempre com perfil ao vivo atualizado)
  const resolveBoardMembers = (board: TrelloBoard): TrelloMember[] => {
    const rawIds =
      Array.isArray(board.memberIds) && board.memberIds.length > 0
        ? board.memberIds
        : [board.createdById || myUserId];

    const uniqueIds = Array.from(new Set(rawIds));
    const result: TrelloMember[] = [];

    for (const id of uniqueIds) {
      if (id === myUserId || id === "me") {
        const me = knownPeople[0];
        if (me && !result.some((m) => m.id === me.id)) {
          result.push(me);
        }
        continue;
      }

      const snap = board.memberSnapshots?.[id];
      const liveMatch =
        knownPeople.find((p) => p.id === id) ||
        (snap?.name
          ? knownPeople.find(
              (p) => p.name.trim().toLowerCase() === snap.name.trim().toLowerCase()
            )
          : undefined);

      if (liveMatch) {
        if (!result.some((m) => m.id === liveMatch.id)) {
          result.push(liveMatch);
        }
      } else if (snap) {
        result.push({
          id,
          name: snap.name,
          initials: getInitials(snap.name),
          color: snap.color || "#8b5cf6",
          avatarDataUrl: snap.avatarDataUrl,
          isOnline: false
        });
      }
    }

    return result.length > 0 ? result : [knownPeople[0]];
  };

  const members: TrelloMember[] = useMemo(
    () => resolveBoardMembers(activeBoard),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeBoard, knownPeople]
  );

  // Pessoas conhecidas que AINDA NÃO fazem parte do quadro ativo
  const peopleNotInActiveBoard: TrelloMember[] = useMemo(() => {
    const currentIds = new Set(members.map((m) => m.id));
    return knownPeople.filter((p) => !currentIds.has(p.id));
  }, [knownPeople, members]);

  // Quadros visíveis para mim na sidebar (APENAS os que eu criei ou em que fui adicionado)
  const myVisibleBoards = useMemo(
    () =>
      trello.boards.filter(
        (b) =>
          b.createdById === myUserId ||
          (Array.isArray(b.memberIds) && b.memberIds.includes(myUserId))
      ),
    [trello.boards, myUserId]
  );

  // Migração única no host (localhost) para carimbar quadros legados antigos sem dono
  const migratedLegacyRef = useRef(false);
  useEffect(() => {
    if (migratedLegacyRef.current || !myUserId || myUserId === "me") return;
    const isHost =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
    if (!isHost) return;
    const hasUnowned = trello.boards.some((b) => !b.createdById || b.createdById === "me");
    if (!hasUnowned) return;
    migratedLegacyRef.current = true;
    commitState({
      ...trello,
      boards: trello.boards.map((b) =>
        !b.createdById || b.createdById === "me"
          ? {
              ...b,
              createdById: myUserId,
              createdByName: userProfile?.name || "Você",
              memberIds: Array.from(
                new Set([myUserId, ...((b.memberIds || []).filter((id) => id !== "me"))])
              )
            }
          : b
      )
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myUserId, trello.boards]);

  // Informa ao shell em qual quadro estamos (para só mostrar mouse em tempo real no MESMO quadro)
  useEffect(() => {
    const boardId = viewMode === "board" ? activeBoard?.id || null : null;
    window.dispatchEvent(
      new CustomEvent("thistak:active-board", {
        detail: { appId: "app-2", boardId }
      })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("thistak:active-board", {
          detail: { appId: "app-2", boardId: null }
        })
      );
    };
  }, [viewMode, activeBoard?.id]);

  // Estados de UI locais (efêmeros)
  const [editingBoardTitle, setEditingBoardTitle] = useState(false);
  const [boardTitleDraft, setBoardTitleDraft] = useState("");
  const [addingCardListId, setAddingCardListId] = useState<string | null>(null);
  const [newCardTitle, setNewCardTitle] = useState("");
  const [addingList, setAddingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [listTitleDraft, setListTitleDraft] = useState("");
  const [listMenuId, setListMenuId] = useState<string | null>(null);
  const [openCardRef, setOpenCardRef] = useState<{ listId: string; cardId: string } | null>(null);
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterLabelId, setFilterLabelId] = useState<string | null>(null);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [filterOverdueOnly, setFilterOverdueOnly] = useState(false);
  const [copiedCard, setCopiedCard] = useState<TrelloCard | null>(null);
  const hoveredCardRef = useRef<{ listId: string; card: TrelloCard } | null>(null);
  const hoveredListIdRef = useRef<string | null>(null);

  // Drag & Drop
  const dragRef = useRef<DragPayload | null>(null);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [draggingListId, setDraggingListId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ listId: string; index: number } | null>(null);
  const [listDropTargetId, setListDropTargetId] = useState<string | null>(null);

  const commitState = (next: TrelloAppState) => {
    setState(next);
  };

  const updateActiveBoard = (updater: (board: TrelloBoard) => TrelloBoard) => {
    commitState({
      ...trello,
      boards: trello.boards.map((b) =>
        b.id === activeBoard.id ? { ...updater(b), updatedAt: Date.now() } : b
      )
    });
  };

  const handleCreateBoard = (
    title: string,
    backgroundId: string,
    listTitles?: string[],
    initialMemberIds?: string[]
  ) => {
    const fresh = createDefaultBoard(title, backgroundId);
    fresh.starred = false;
    fresh.createdById = myUserId;
    fresh.createdByName = userProfile?.name || "Você";

    const memberIds = Array.from(new Set([myUserId, ...(initialMemberIds || [])]));
    const snapshots: Record<string, TrelloMemberSnapshot> = {};
    for (const id of memberIds) {
      const person = knownPeople.find((p) => p.id === id);
      if (person) {
        snapshots[id] = {
          name: person.name,
          color: person.color,
          avatarDataUrl: person.avatarDataUrl
        };
      }
    }
    fresh.memberIds = memberIds;
    fresh.memberSnapshots = snapshots;

    const cols = listTitles && listTitles.length > 0 ? listTitles : ["A fazer", "Em andamento", "Concluído"];
    fresh.lists = cols.map((t) => ({ id: uid("list"), title: t, color: null, cards: [] }));

    commitState({
      ...trello,
      boards: [...trello.boards, fresh],
      activeBoardId: fresh.id
    });
    setLocalBoardId(fresh.id);
    setViewMode("board");
  };

  const handleAddMemberToActiveBoard = (person: TrelloMember) => {
    updateActiveBoard((b) => {
      const baseIds =
        Array.isArray(b.memberIds) && b.memberIds.length > 0
          ? b.memberIds
          : [b.createdById || myUserId];
      const nextIds = Array.from(new Set([...baseIds, person.id]));
      const nextSnaps: Record<string, TrelloMemberSnapshot> = {
        ...(b.memberSnapshots || {}),
        [myUserId]: {
          name: userProfile?.name || "Você",
          color: userProfile?.color || "#38bdf8",
          avatarDataUrl: userProfile?.avatarDataUrl
        },
        [person.id]: {
          name: person.name,
          color: person.color,
          avatarDataUrl: person.avatarDataUrl
        }
      };
      return {
        ...b,
        createdById: b.createdById || myUserId,
        createdByName: b.createdByName || userProfile?.name || "Você",
        memberIds: nextIds,
        memberSnapshots: nextSnaps
      };
    });

    if (person.isOnline && person.clientId && onInvitePeerToApp) {
      onInvitePeerToApp({
        targetClientId: person.clientId,
        appId: "app-2",
        boardId: activeBoard.id,
        boardName: `Trello · ${activeBoard.title}`
      });
      setInvitedMemberId(person.id);
      window.setTimeout(() => setInvitedMemberId(null), 2200);
    }
  };

  const handleRemoveMemberFromActiveBoard = (memberId: string) => {
    if (memberId === (activeBoard.createdById || myUserId)) return;
    updateActiveBoard((b) => ({
      ...b,
      memberIds: (b.memberIds || [myUserId]).filter((id) => id !== memberId)
    }));
  };

  const handleDeleteBoardById = (boardId: string) => {
    if (trello.boards.length <= 1) return;
    const remaining = trello.boards.filter((b) => b.id !== boardId);
    commitState({
      ...trello,
      boards: remaining,
      activeBoardId: remaining[0].id
    });
    if (localBoardId === boardId) {
      setLocalBoardId(remaining[0].id);
      setViewMode("home");
    }
    setBoardMenuOpen(false);
  };

  const handleDuplicateBoard = () => {
    const copy: TrelloBoard = {
      ...activeBoard,
      id: uid("board"),
      title: `${activeBoard.title} (cópia)`,
      starred: false,
      updatedAt: Date.now(),
      lists: activeBoard.lists.map((l) => ({
        ...l,
        id: uid("list"),
        cards: l.cards.map((c) => ({ ...c, id: uid("card") }))
      }))
    };
    commitState({
      ...trello,
      boards: [...trello.boards, copy],
      activeBoardId: copy.id
    });
    setBoardMenuOpen(false);
  };

  const handleDeleteActiveBoard = () => {
    if (trello.boards.length <= 1) return;
    const remaining = trello.boards.filter((b) => b.id !== activeBoard.id);
    commitState({
      ...trello,
      boards: remaining,
      activeBoardId: remaining[0].id
    });
    setBoardMenuOpen(false);
  };

  const handleAddCard = (listId: string) => {
    const title = newCardTitle.trim();
    if (!title) return;
    const card: TrelloCard = {
      id: uid("card"),
      title,
      description: "",
      labelIds: [],
      memberIds: [],
      dueDate: null,
      dueComplete: false,
      coverColor: null,
      coverSize: "normal",
      checklists: [],
      comments: [],
      createdAt: Date.now()
    };
    updateActiveBoard((b) => ({
      ...b,
      lists: b.lists.map((l) => (l.id === listId ? { ...l, cards: [...l.cards, card] } : l))
    }));
    setNewCardTitle("");
  };

  const handleAddList = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newListTitle.trim();
    if (!title) return;
    updateActiveBoard((b) => ({
      ...b,
      lists: [...b.lists, { id: uid("list"), title, color: null, cards: [] }]
    }));
    setNewListTitle("");
    setAddingList(false);
  };

  const moveCard = (cardId: string, sourceListId: string, targetListId: string, targetIndex: number) => {
    updateActiveBoard((b) => {
      const sourceList = b.lists.find((l) => l.id === sourceListId);
      if (!sourceList) return b;
      const oldIndex = sourceList.cards.findIndex((c) => c.id === cardId);
      if (oldIndex < 0) return b;
      const card = sourceList.cards[oldIndex];

      if (sourceListId === targetListId) {
        const nextCards = sourceList.cards.slice();
        nextCards.splice(oldIndex, 1);
        const adjusted = targetIndex > oldIndex ? targetIndex - 1 : targetIndex;
        nextCards.splice(Math.max(0, Math.min(nextCards.length, adjusted)), 0, card);
        return {
          ...b,
          lists: b.lists.map((l) => (l.id === sourceListId ? { ...l, cards: nextCards } : l))
        };
      }

      return {
        ...b,
        lists: b.lists.map((l) => {
          if (l.id === sourceListId) {
            return { ...l, cards: l.cards.filter((c) => c.id !== cardId) };
          }
          if (l.id === targetListId) {
            const nextCards = l.cards.slice();
            nextCards.splice(Math.max(0, Math.min(nextCards.length, targetIndex)), 0, card);
            return { ...l, cards: nextCards };
          }
          return l;
        })
      };
    });
  };

  const moveList = (sourceListId: string, targetListId: string) => {
    if (sourceListId === targetListId) return;
    updateActiveBoard((b) => {
      const from = b.lists.findIndex((l) => l.id === sourceListId);
      const to = b.lists.findIndex((l) => l.id === targetListId);
      if (from < 0 || to < 0) return b;
      const next = b.lists.slice();
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return { ...b, lists: next };
    });
  };

  const resetDrag = () => {
    dragRef.current = null;
    setDraggingCardId(null);
    setDraggingListId(null);
    setDropTarget(null);
    setListDropTargetId(null);
  };

  const activeFiltersCount =
    (searchQuery.trim() ? 1 : 0) +
    (filterLabelId ? 1 : 0) +
    (filterMemberId ? 1 : 0) +
    (filterOverdueOnly ? 1 : 0);

  const cardMatchesFilters = (card: TrelloCard): boolean => {
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      if (!card.title.toLowerCase().includes(q) && !card.description.toLowerCase().includes(q)) {
        return false;
      }
    }
    if (filterLabelId && !card.labelIds.includes(filterLabelId)) return false;
    if (filterMemberId && !card.memberIds.includes(filterMemberId)) return false;
    if (filterOverdueOnly && getDueStatus(card.dueDate, card.dueComplete) !== "overdue") return false;
    return true;
  };

  const pasteCardIntoList = (targetListId: string, sourceCard: TrelloCard | null = copiedCard) => {
    if (!sourceCard) return;
    const copy: TrelloCard = {
      ...sourceCard,
      id: uid("card"),
      checklists: sourceCard.checklists.map((cl) => ({
        ...cl,
        id: uid("chk"),
        items: cl.items.map((it) => ({ ...it, id: uid("ci") }))
      })),
      comments: [],
      createdAt: Date.now()
    };
    updateActiveBoard((b) => ({
      ...b,
      lists: b.lists.map((l) => (l.id === targetListId ? { ...l, cards: [...l.cards, copy] } : l))
    }));
  };

  // Atalhos Ctrl+C / Ctrl+V para copiar e colar cartões (ou colar texto externo como cartão)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "c" && hoveredCardRef.current) {
        e.preventDefault();
        setCopiedCard(hoveredCardRef.current.card);
        try {
          void navigator.clipboard?.writeText(hoveredCardRef.current.card.title);
        } catch {
          // ignora
        }
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const targetListId = hoveredListIdRef.current || activeBoard.lists[0]?.id;
      if (!targetListId) return;
      if (copiedCard) {
        const clipText = e.clipboardData?.getData("text/plain")?.trim();
        if (!clipText || clipText === copiedCard.title) {
          e.preventDefault();
          pasteCardIntoList(targetListId, copiedCard);
          return;
        }
      }
      const text = e.clipboardData?.getData("text/plain")?.trim();
      if (!text) return;
      e.preventDefault();
      const card: TrelloCard = {
        id: uid("card"),
        title: text.slice(0, 140),
        description: text.length > 140 ? text : "",
        labelIds: [],
        memberIds: [],
        dueDate: null,
        dueComplete: false,
        coverColor: null,
        coverSize: "normal",
        checklists: [],
        comments: [],
        createdAt: Date.now()
      };
      updateActiveBoard((b) => ({
        ...b,
        lists: b.lists.map((l) => (l.id === targetListId ? { ...l, cards: [...l.cards, card] } : l))
      }));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onPaste);
    };
  });

  const resolvedBg = resolveTrelloBackground(activeBoard.backgroundId, isDark);
  const isSystemBg = resolvedBg.isSystem;
  const isLightHeader = resolvedBg.isLightBg;

  const openModalData = useMemo(() => {
    if (!openCardRef) return null;
    const list = activeBoard.lists.find((l) => l.id === openCardRef.listId);
    const card = list?.cards.find((c) => c.id === openCardRef.cardId);
    if (!list || !card) return null;
    return { list, card };
  }, [activeBoard.lists, openCardRef]);

  const openBoardContextMenu = (e: React.MouseEvent) => {
    if (!openContextMenu) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    e.preventDefault();
    e.stopPropagation();
    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: `Trello · ${activeBoard.title}`,
      icon: "/icons/trello-app.png",
      items: [
        {
          id: "new-list",
          label: "Adicionar outra lista",
          icon: <Plus className="h-3.5 w-3.5" />,
          dividerAfter: true,
          onClick: () => setAddingList(true)
        },
        {
          id: "toggle-labels",
          label: trello.expandLabels ? "Recolher etiquetas" : "Expandir etiquetas",
          icon: <Tag className="h-3.5 w-3.5" />,
          onClick: () => commitState({ ...trello, expandLabels: !trello.expandLabels })
        },
        {
          id: "toggle-sidebar",
          label: trello.sidebarOpen ? "Ocultar barra de quadros" : "Mostrar barra de quadros",
          icon: <PanelLeft className="h-3.5 w-3.5" />,
          onClick: () => commitState({ ...trello, sidebarOpen: !trello.sidebarOpen })
        },
        {
          id: "change-bg",
          label: "Alterar tela de fundo",
          icon: <Palette className="h-3.5 w-3.5" />,
          dividerAfter: true,
          onClick: () => setBoardMenuOpen(true)
        },
        {
          id: "dup-board",
          label: "Duplicar quadro",
          icon: <Copy className="h-3.5 w-3.5" />,
          onClick: handleDuplicateBoard
        }
      ]
    });
  };

  const openListContextMenu = (e: React.MouseEvent, list: TrelloList) => {
    if (!openContextMenu) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    e.preventDefault();
    e.stopPropagation();
    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: `Lista · ${list.title}`,
      icon: "/icons/trello-app.png",
      items: [
        {
          id: "list-add-card",
          label: "Adicionar cartão nesta lista",
          icon: <Plus className="h-3.5 w-3.5" />,
          onClick: () => {
            setAddingCardListId(list.id);
            setNewCardTitle("");
          }
        },
        ...(copiedCard
          ? [
              {
                id: "list-paste-card",
                label: `Colar "${copiedCard.title.slice(0, 22)}${copiedCard.title.length > 22 ? "…" : ""}"`,
                icon: <ClipboardPaste className="h-3.5 w-3.5" />,
                shortcut: "Ctrl+V",
                onClick: () => pasteCardIntoList(list.id, copiedCard)
              }
            ]
          : []),
        {
          id: "list-copy",
          label: "Copiar lista",
          icon: <Copy className="h-3.5 w-3.5" />,
          onClick: () => {
            const copied: TrelloList = {
              ...list,
              id: uid("list"),
              title: `${list.title} (cópia)`,
              cards: list.cards.map((c) => ({ ...c, id: uid("card") }))
            };
            updateActiveBoard((b) => {
              const idx = b.lists.findIndex((l) => l.id === list.id);
              const next = b.lists.slice();
              next.splice(idx + 1, 0, copied);
              return { ...b, lists: next };
            });
          }
        },
        {
          id: "list-sort",
          label: "Ordenar cartões (A–Z)",
          icon: <ArrowUpDown className="h-3.5 w-3.5" />,
          dividerAfter: true,
          onClick: () => {
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === list.id
                  ? {
                      ...l,
                      cards: l.cards.slice().sort((a, z) => a.title.localeCompare(z.title, "pt-BR"))
                    }
                  : l
              )
            }));
          }
        },
        {
          id: "list-delete",
          label: "Excluir lista",
          icon: <Trash2 className="h-3.5 w-3.5" />,
          danger: true,
          onClick: () =>
            updateActiveBoard((b) => ({ ...b, lists: b.lists.filter((l) => l.id !== list.id) }))
        }
      ]
    });
  };

  const openCardContextMenu = (e: React.MouseEvent, list: TrelloList, card: TrelloCard) => {
    if (!openContextMenu) return;
    e.preventDefault();
    e.stopPropagation();
    const listIdx = activeBoard.lists.findIndex((l) => l.id === list.id);
    const nextList = activeBoard.lists[listIdx + 1];

    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: `Cartão · ${card.title}`,
      icon: "/icons/trello-app.png",
      items: [
        {
          id: "card-open",
          label: "Abrir detalhes",
          icon: <Pencil className="h-3.5 w-3.5" />,
          onClick: () => setOpenCardRef({ listId: list.id, cardId: card.id })
        },
        {
          id: "card-complete",
          label: card.completed ? "Marcar como pendente" : "Marcar como concluído",
          icon: <Check className="h-3.5 w-3.5" />,
          onClick: () =>
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === list.id
                  ? {
                      ...l,
                      cards: l.cards.map((c) =>
                        c.id === card.id ? { ...c, completed: !c.completed } : c
                      )
                    }
                  : l
              )
            }))
        },
        {
          id: "card-copy-clip",
          label: "Copiar cartão",
          icon: <Copy className="h-3.5 w-3.5" />,
          shortcut: "Ctrl+C",
          onClick: () => {
            setCopiedCard(card);
            try {
              void navigator.clipboard?.writeText(card.title);
            } catch {
              // ignora
            }
          }
        },
        {
          id: "card-copy",
          label: "Duplicar aqui",
          icon: <Copy className="h-3.5 w-3.5" />,
          dividerAfter: !nextList,
          onClick: () => {
            const copy: TrelloCard = {
              ...card,
              id: uid("card"),
              title: `${card.title} (cópia)`,
              createdAt: Date.now()
            };
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === list.id ? { ...l, cards: [...l.cards, copy] } : l
              )
            }));
          }
        },
        ...(nextList
          ? [
              {
                id: "card-move-next",
                label: `Mover para "${nextList.title}"`,
                icon: <ArrowRight className="h-3.5 w-3.5" />,
                dividerAfter: true,
                onClick: () => moveCard(card.id, list.id, nextList.id, nextList.cards.length)
              }
            ]
          : []),
        {
          id: "card-delete",
          label: "Excluir cartão",
          icon: <Trash2 className="h-3.5 w-3.5" />,
          danger: true,
          onClick: () =>
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === list.id
                  ? { ...l, cards: l.cards.filter((c) => c.id !== card.id) }
                  : l
              )
            }))
        }
      ]
    });
  };

  // Página Inicial do Trello (Quadros que criamos, que fazemos parte e novos)
  if (viewMode === "home") {
    return (
      <TrelloBoardHome
        theme={theme}
        myUserId={myUserId}
        boards={trello.boards}
        resolveBoardMembers={resolveBoardMembers}
        availablePeopleToInvite={knownPeople.filter((p) => p.id !== myUserId)}
        onOpenBoard={(boardId) => {
          setLocalBoardId(boardId);
          setViewMode("board");
          setOpenCardRef(null);
          setBoardMenuOpen(false);
          setMembersPopoverOpen(false);
        }}
        onToggleStar={(boardId) =>
          commitState({
            ...trello,
            boards: trello.boards.map((b) =>
              b.id === boardId ? { ...b, starred: !b.starred } : b
            )
          })
        }
        onDeleteBoard={handleDeleteBoardById}
        onCreateBoard={({ title, backgroundId, listTitles, initialMemberIds }) =>
          handleCreateBoard(title, backgroundId, listTitles, initialMemberIds)
        }
      />
    );
  }

  return (
    <div
      className={`relative flex h-full w-full overflow-hidden select-none ${
        isSystemBg ? (isDark ? "bg-[#0e1016]" : "bg-[#f4f5f7]") : ""
      }`}
      onContextMenu={openBoardContextMenu}
      style={isSystemBg ? undefined : resolvedBg.style}
      onClick={() => {
        if (listMenuId) setListMenuId(null);
      }}
    >
      {/* Leve contraste em fundos fotográficos para legibilidade */}
      {resolvedBg.isPhoto && (
        <div className="pointer-events-none absolute inset-0 bg-black/20" />
      )}

      {/* Sidebar esquerda retrátil (sólida, sem glass) */}
      <TrelloBoardSidebar
        open={Boolean(trello.sidebarOpen)}
        theme={theme}
        boards={myVisibleBoards}
        activeBoardId={activeBoard.id}
        onGoHome={() => {
          setViewMode("home");
          setOpenCardRef(null);
          setBoardMenuOpen(false);
          setMembersPopoverOpen(false);
        }}
        onToggleOpen={() => commitState({ ...trello, sidebarOpen: !trello.sidebarOpen })}
        onSelectBoard={(boardId) => {
          setLocalBoardId(boardId);
          setOpenCardRef(null);
          setBoardMenuOpen(false);
          setMembersPopoverOpen(false);
        }}
        onToggleStar={(boardId) =>
          commitState({
            ...trello,
            boards: trello.boards.map((b) =>
              b.id === boardId ? { ...b, starred: !b.starred } : b
            )
          })
        }
        onCreateBoard={(title, bgId) => handleCreateBoard(title, bgId)}
      />

      {/* Área principal do Quadro */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Board Header sem efeito glass, com contraste automático para fundos claros e escuros */}
        <header
          className={`flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3.5 ${
            isSystemBg
              ? isDark
                ? "border-white/[0.08] bg-[#14171e] text-white"
                : "border-black/[0.08] bg-white text-[#172b4d]"
              : isLightHeader
                ? "border-black/10 bg-white/90 text-[#172b4d]"
                : "border-white/15 bg-black/35 text-white"
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setViewMode("home");
                setOpenCardRef(null);
                setBoardMenuOpen(false);
                setMembersPopoverOpen(false);
              }}
              title="Voltar para Página Inicial"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                isLightHeader
                  ? "text-[#172b4d]/80 hover:bg-black/10 hover:text-[#172b4d]"
                  : "text-white/85 hover:bg-white/20 hover:text-white"
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            {editingBoardTitle ? (
              <input
                type="text"
                autoFocus
                value={boardTitleDraft}
                onChange={(e) => setBoardTitleDraft(e.target.value)}
                onBlur={() => {
                  const trimmed = boardTitleDraft.trim();
                  if (trimmed) updateActiveBoard((b) => ({ ...b, title: trimmed }));
                  setEditingBoardTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setEditingBoardTitle(false);
                }}
                className="rounded-md bg-white px-2 py-0.5 text-[15px] font-bold text-[#172b4d] focus:outline-none focus:ring-2 focus:ring-[#388bff]"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBoardTitleDraft(activeBoard.title);
                  setEditingBoardTitle(true);
                }}
                className={`truncate rounded-md px-2 py-1 text-[15px] font-bold tracking-tight transition-colors ${
                  isLightHeader
                    ? "text-[#172b4d] hover:bg-black/10"
                    : "text-white hover:bg-white/20"
                }`}
              >
                {activeBoard.title}
              </button>
            )}

            <button
              type="button"
              onClick={() => updateActiveBoard((b) => ({ ...b, starred: !b.starred }))}
              title={activeBoard.starred ? "Remover dos favoritos" : "Marcar quadro como favorito"}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                activeBoard.starred
                  ? "text-[#f5cd47]"
                  : isLightHeader
                    ? "text-[#172b4d]/65 hover:bg-black/10"
                    : "text-white/80 hover:bg-white/20"
              }`}
            >
              <Star className={`h-4 w-4 ${activeBoard.starred ? "fill-current" : ""}`} />
            </button>
          </div>

          {/* Direita: Busca + Filtros + Membros do Quadro + Menu do quadro */}
          <div className="relative flex items-center gap-1.5">
            <div className="relative hidden sm:block">
              <Search
                className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                  isLightHeader ? "text-[#172b4d]/55" : "text-white/75"
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar cartões..."
                className={`h-7 w-40 rounded-md border pl-8 pr-6 text-[12px] transition-all focus:w-52 focus:outline-none ${
                  isLightHeader
                    ? "border-black/15 bg-black/[0.04] text-[#172b4d] placeholder:text-[#172b4d]/50 focus:bg-white"
                    : "border-white/25 bg-white/15 text-white placeholder:text-white/75 focus:bg-white/25"
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 ${
                    isLightHeader ? "text-[#172b4d]/70 hover:text-[#172b4d]" : "text-white/80 hover:text-white"
                  }`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setFilterOpen((v) => !v);
                setBoardMenuOpen(false);
                setMembersPopoverOpen(false);
              }}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                filterOpen || activeFiltersCount > 0
                  ? "bg-[#0c66e4] text-white"
                  : isLightHeader
                    ? "text-[#172b4d] hover:bg-black/10"
                    : "text-white/95 hover:bg-white/20"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filtros</span>
              {activeFiltersCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white/25 px-1 text-[10px] font-bold text-white">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {/* Apenas membros que fazem parte deste quadro + botão Adicionar pessoas */}
            <div className="mx-1 hidden items-center gap-1.5 md:flex">
              <div className="flex items-center -space-x-1">
                {members.map((m) => (
                  <span
                    key={m.id}
                    title={`${m.name} · ${m.isOnline ? "Online" : "Offline"}`}
                    style={{ backgroundColor: m.color }}
                    className={`relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 text-[10px] font-bold text-white ${
                      m.isOnline
                        ? "border-emerald-400"
                        : isLightHeader
                          ? "border-black/20 opacity-65 grayscale"
                          : "border-white/30 opacity-65 grayscale"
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

              <button
                type="button"
                onClick={() => {
                  setMembersPopoverOpen((v) => !v);
                  setFilterOpen(false);
                  setBoardMenuOpen(false);
                }}
                title="Gerenciar pessoas deste quadro"
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors ${
                  membersPopoverOpen
                    ? "bg-[#0c66e4] text-white"
                    : isLightHeader
                      ? "bg-black/[0.08] text-[#172b4d] hover:bg-black/[0.14]"
                      : "bg-white/20 text-white hover:bg-white/30"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{peopleNotInActiveBoard.length > 0 ? "Adicionar" : "Membros"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setBoardMenuOpen((v) => !v);
                setFilterOpen(false);
                setMembersPopoverOpen(false);
              }}
              title="Menu do quadro"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                boardMenuOpen
                  ? "bg-[#0c66e4] text-white"
                  : isLightHeader
                    ? "text-[#172b4d] hover:bg-black/10"
                    : "text-white/95 hover:bg-white/20"
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {/* Popover de Membros do Quadro */}
            {membersPopoverOpen && (
              <div
                className={`absolute right-0 top-9 z-40 w-[300px] rounded-xl border p-3.5 shadow-2xl ${
                  isDark
                    ? "border-white/15 bg-[#1b1f29] text-white"
                    : "border-black/10 bg-white text-[#172b4d]"
                }`}
              >
                <div className="mb-3 flex items-center justify-between border-b border-current/10 pb-2">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <Users className="h-3.5 w-3.5 text-[#0c66e4]" />
                    <span>Pessoas neste quadro</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMembersPopoverOpen(false)}
                    className="rounded p-0.5 opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Membros atuais */}
                <div className="mb-3 space-y-1.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide opacity-60">
                    Fazem parte ({members.length})
                  </div>
                  {members.map((m) => {
                    const isCreator = m.id === (activeBoard.createdById || myUserId);
                    const isMe = m.id === myUserId;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${
                          isDark ? "bg-white/[0.04]" : "bg-[#f4f5f7]"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            style={{ backgroundColor: m.color }}
                            className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 text-[10px] font-bold text-white ${
                              m.isOnline ? "border-emerald-400" : "border-transparent opacity-70"
                            }`}
                          >
                            {m.avatarDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.avatarDataUrl} alt={m.name} className="h-full w-full object-cover" />
                            ) : (
                              m.initials
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-semibold">
                              {m.name} {isMe ? "(Você)" : ""}
                            </div>
                            <div className="text-[10px] opacity-65">
                              {isCreator ? "Criador · " : ""}
                              {m.isOnline ? "Online" : "Offline"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          {!isMe && m.isOnline && m.clientId && onInvitePeerToApp && (
                            <button
                              type="button"
                              onClick={() => {
                                onInvitePeerToApp({
                                  targetClientId: m.clientId,
                                  appId: "app-2",
                                  boardId: activeBoard.id,
                                  boardName: `Trello · ${activeBoard.title}`
                                });
                                setInvitedMemberId(m.id);
                                window.setTimeout(() => setInvitedMemberId(null), 2200);
                              }}
                              className={`rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                                invitedMemberId === m.id
                                  ? "bg-emerald-500 text-white"
                                  : "bg-[#0c66e4] text-white hover:bg-[#0055cc]"
                              }`}
                            >
                              {invitedMemberId === m.id ? "Chamado" : "Chamar"}
                            </button>
                          )}
                          {!isCreator && !isMe && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMemberFromActiveBoard(m.id)}
                              title="Remover do quadro"
                              className="rounded p-1 opacity-60 hover:bg-red-500/15 hover:text-red-500 hover:opacity-100"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pessoas disponíveis para adicionar */}
                <div className="border-t border-current/10 pt-2.5">
                  <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide opacity-60">
                    Adicionar ao quadro
                  </div>
                  {peopleNotInActiveBoard.length > 0 ? (
                    <div className="space-y-1.5">
                      {peopleNotInActiveBoard.map((p) => (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${
                            isDark ? "bg-white/[0.04]" : "bg-[#f4f5f7]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              style={{ backgroundColor: p.color }}
                              className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 text-[10px] font-bold text-white ${
                                p.isOnline ? "border-emerald-400" : "border-transparent opacity-70"
                              }`}
                            >
                              {p.avatarDataUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={p.avatarDataUrl} alt={p.name} className="h-full w-full object-cover" />
                              ) : (
                                p.initials
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[12px] font-semibold">{p.name}</div>
                              <div className="text-[10px] opacity-65">
                                {p.isOnline ? "Online agora" : "Offline"}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddMemberToActiveBoard(p)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#0c66e4] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0055cc]"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Adicionar</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] opacity-60">
                      Todas as pessoas disponíveis já fazem parte deste quadro.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Popover de Filtros */}
            {filterOpen && (
              <div
                className={`absolute right-0 top-9 z-40 w-[290px] rounded-xl border p-3.5 shadow-2xl ${
                  isDark
                    ? "border-white/15 bg-[#282e33] text-[#b6c2cf]"
                    : "border-black/10 bg-white text-[#172b4d]"
                }`}
              >
                <div className="mb-3 flex items-center justify-between border-b border-current/10 pb-2">
                  <span className="text-[13px] font-semibold">Filtrar cartões</span>
                  <div className="flex items-center gap-2">
                    {activeFiltersCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setFilterLabelId(null);
                          setFilterMemberId(null);
                          setFilterOverdueOnly(false);
                        }}
                        className="text-[11px] font-medium text-[#579dff] hover:underline"
                      >
                        Limpar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="rounded p-0.5 opacity-60 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold opacity-75">Etiquetas</div>
                    <div className="space-y-1">
                      {activeBoard.labels.map((lbl) => {
                        const active = filterLabelId === lbl.id;
                        return (
                          <button
                            key={lbl.id}
                            type="button"
                            onClick={() => setFilterLabelId(active ? null : lbl.id)}
                            className={`flex w-full items-center gap-2 rounded-md p-1 text-left transition-colors ${
                              isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                            }`}
                          >
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded border ${
                                active ? "border-[#0c66e4] bg-[#0c66e4] text-white" : "border-current/30"
                              }`}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                            <span
                              style={{ backgroundColor: lbl.color, color: lbl.textColor }}
                              className="h-6 flex-1 rounded-[4px] px-2 text-[11.5px] font-semibold leading-6"
                            >
                              {lbl.name || "\u00A0"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold opacity-75">Membros</div>
                    <div className="flex flex-wrap gap-1.5">
                      {members.map((m) => {
                        const active = filterMemberId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setFilterMemberId(active ? null : m.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11.5px] font-medium ${
                              active
                                ? "border-[#0c66e4] bg-[#0c66e4]/15 text-[#579dff]"
                                : "border-current/15 opacity-80 hover:opacity-100"
                            }`}
                          >
                            <span
                              style={{ backgroundColor: m.color }}
                              className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white"
                            >
                              {m.initials}
                            </span>
                            <span>{m.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={filterOverdueOnly}
                      onChange={(e) => setFilterOverdueOnly(e.target.checked)}
                      className="h-4 w-4 accent-[#0c66e4]"
                    />
                    <span>Somente cartões em atraso</span>
                  </label>
                </div>
              </div>
            )}

            {/* Menu do Quadro (Fundo + Ações) */}
            {boardMenuOpen && (
              <div
                className={`absolute right-0 top-9 z-40 w-[280px] rounded-xl border p-3.5 shadow-2xl ${
                  isDark
                    ? "border-white/15 bg-[#282e33] text-[#b6c2cf]"
                    : "border-black/10 bg-white text-[#172b4d]"
                }`}
              >
                <div className="mb-3 flex items-center justify-between border-b border-current/10 pb-2">
                  <span className="text-[13px] font-semibold">Menu do quadro</span>
                  <button
                    type="button"
                    onClick={() => setBoardMenuOpen(false)}
                    className="rounded p-0.5 opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mb-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold opacity-75">
                    <Palette className="h-3.5 w-3.5" />
                    <span>Alterar cor ou degradê</span>
                  </div>
                  <TrelloBackgroundPicker
                    value={activeBoard.backgroundId}
                    onChange={(bgId) => updateActiveBoard((b) => ({ ...b, backgroundId: bgId }))}
                    isDark={isDark}
                    compact
                  />
                </div>

                <div className="space-y-1 border-t border-current/10 pt-2.5">
                  <button
                    type="button"
                    onClick={handleDuplicateBoard}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium ${
                      isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                    }`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Duplicar quadro</span>
                  </button>
                  {trello.boards.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDeleteActiveBoard}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-[#c9372c] hover:bg-[#c9372c]/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Excluir quadro</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Canvas horizontal das listas Kanban */}
        <div className="flex flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden p-3.5">
          {activeBoard.lists.map((list) => {
            const listColorSpec =
              TRELLO_LIST_COLORS.find((c) => c.id === list.color) || TRELLO_LIST_COLORS[0];
            const listBg = isDark ? listColorSpec.darkBg : listColorSpec.lightBg;
            const visibleCards = list.cards.filter(cardMatchesFilters);
            const isListDropHover = listDropTargetId === list.id && draggingListId !== list.id;

            return (
              <section
                key={list.id}
                draggable
                onMouseEnter={() => {
                  hoveredListIdRef.current = list.id;
                }}
                onContextMenu={(e) => openListContextMenu(e, list)}
                onDragStart={(e) => {
                  if (dragRef.current?.kind === "card") return;
                  dragRef.current = { kind: "list", listId: list.id };
                  setDraggingListId(list.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", list.id);
                }}
                onDragEnd={resetDrag}
                onDragOver={(e) => {
                  e.preventDefault();
                  const payload = dragRef.current;
                  if (!payload) return;
                  if (payload.kind === "list") {
                    setListDropTargetId(list.id);
                  } else if (payload.kind === "card" && visibleCards.length === 0) {
                    setDropTarget({ listId: list.id, index: 0 });
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const payload = dragRef.current;
                  if (!payload) return;
                  if (payload.kind === "list") {
                    moveList(payload.listId, list.id);
                  } else if (payload.kind === "card") {
                    const idx =
                      dropTarget?.listId === list.id ? dropTarget.index : list.cards.length;
                    moveCard(payload.cardId, payload.sourceListId, list.id, idx);
                  }
                  resetDrag();
                }}
                style={{ backgroundColor: listBg }}
                className={`relative flex max-h-full w-[272px] shrink-0 flex-col rounded-xl shadow-md transition-all ${
                  isDark ? "text-[#b6c2cf]" : "text-[#172b4d]"
                } ${draggingListId === list.id ? "opacity-55" : "opacity-100"} ${
                  isListDropHover ? "ring-2 ring-[#579dff]" : ""
                }`}
              >
                {/* Cabeçalho da Lista */}
                <div className="flex cursor-grab items-center justify-between gap-1 px-2.5 pt-2.5 pb-1.5 active:cursor-grabbing">
                  {editingListId === list.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={listTitleDraft}
                      onChange={(e) => setListTitleDraft(e.target.value)}
                      onBlur={() => {
                        const t = listTitleDraft.trim();
                        if (t) {
                          updateActiveBoard((b) => ({
                            ...b,
                            lists: b.lists.map((l) => (l.id === list.id ? { ...l, title: t } : l))
                          }));
                        }
                        setEditingListId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        if (e.key === "Escape") setEditingListId(null);
                      }}
                      className={`w-full rounded-md px-2 py-0.5 text-[13.5px] font-semibold focus:outline-none focus:ring-2 focus:ring-[#388bff] ${
                        isDark ? "bg-[#22272b] text-white" : "bg-white text-[#172b4d]"
                      }`}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingListId(list.id);
                        setListTitleDraft(list.title);
                      }}
                      className="flex-1 truncate rounded-md px-2 py-0.5 text-left text-[13.5px] font-semibold hover:bg-black/5"
                    >
                      {list.title}
                    </button>
                  )}

                  <span className="text-[11px] font-medium tabular-nums opacity-50">
                    {visibleCards.length}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setListMenuId(listMenuId === list.id ? null : list.id);
                    }}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      isDark ? "hover:bg-white/10" : "hover:bg-black/10"
                    }`}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>

                {/* Menu contextual da lista (...) */}
                {listMenuId === list.id && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute right-2 top-10 z-30 w-[224px] rounded-xl border p-2.5 shadow-2xl ${
                      isDark
                        ? "border-white/15 bg-[#282e33] text-[#b6c2cf]"
                        : "border-black/10 bg-white text-[#172b4d]"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-current/10 pb-1.5">
                      <span className="text-[12px] font-semibold">Ações da lista</span>
                      <button
                        type="button"
                        onClick={() => setListMenuId(null)}
                        className="rounded p-0.5 opacity-60 hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-0.5 text-[12.5px]">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCardListId(list.id);
                          setNewCardTitle("");
                          setListMenuId(null);
                        }}
                        className={`w-full rounded-md px-2 py-1.5 text-left ${
                          isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                        }`}
                      >
                        Adicionar cartão
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const copied: TrelloList = {
                            ...list,
                            id: uid("list"),
                            title: `${list.title} (cópia)`,
                            cards: list.cards.map((c) => ({ ...c, id: uid("card") }))
                          };
                          updateActiveBoard((b) => {
                            const idx = b.lists.findIndex((l) => l.id === list.id);
                            const next = b.lists.slice();
                            next.splice(idx + 1, 0, copied);
                            return { ...b, lists: next };
                          });
                          setListMenuId(null);
                        }}
                        className={`w-full rounded-md px-2 py-1.5 text-left ${
                          isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                        }`}
                      >
                        Copiar lista
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateActiveBoard((b) => ({
                            ...b,
                            lists: b.lists.map((l) =>
                              l.id === list.id
                                ? {
                                    ...l,
                                    cards: l.cards
                                      .slice()
                                      .sort((a, z) => a.title.localeCompare(z.title, "pt-BR"))
                                  }
                                : l
                            )
                          }));
                          setListMenuId(null);
                        }}
                        className={`w-full rounded-md px-2 py-1.5 text-left ${
                          isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                        }`}
                      >
                        Ordenar por nome (A–Z)
                      </button>
                    </div>

                    <div className="my-2 border-t border-current/10 pt-2">
                      <div className="mb-1.5 text-[11px] font-semibold opacity-70">Cor da lista</div>
                      <div className="flex flex-wrap gap-1.5">
                        {TRELLO_LIST_COLORS.map((c) => (
                          <button
                            key={c.label}
                            type="button"
                            title={c.label}
                            onClick={() => {
                              updateActiveBoard((b) => ({
                                ...b,
                                lists: b.lists.map((l) =>
                                  l.id === list.id ? { ...l, color: c.id } : l
                                )
                              }));
                              setListMenuId(null);
                            }}
                            style={{ backgroundColor: c.swatch }}
                            className={`h-5 w-7 rounded ${
                              list.color === c.id ? "ring-2 ring-[#388bff]" : ""
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        updateActiveBoard((b) => ({
                          ...b,
                          lists: b.lists.filter((l) => l.id !== list.id)
                        }));
                        setListMenuId(null);
                      }}
                      className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-[12.5px] font-medium text-[#c9372c] hover:bg-[#c9372c]/15"
                    >
                      Excluir lista
                    </button>
                  </div>
                )}

                {/* Lista de Cartões com scroll vertical */}
                <div
                  className="flex-1 space-y-2 overflow-y-auto px-2 py-1"
                  onDragOver={(e) => {
                    if (dragRef.current?.kind === "card") {
                      e.preventDefault();
                    }
                  }}
                >
                  {visibleCards.map((card, cardIdx) => {
                    const cardLabels = activeBoard.labels.filter((l) =>
                      card.labelIds.includes(l.id)
                    );
                    const cardMembers = members.filter((m) => card.memberIds.includes(m.id));
                    const dueStatus = getDueStatus(card.dueDate, card.dueComplete);
                    const totalChecks = card.checklists.reduce((s, cl) => s + cl.items.length, 0);
                    const doneChecks = card.checklists.reduce(
                      (s, cl) => s + cl.items.filter((i) => i.done).length,
                      0
                    );
                    const isFullCover = Boolean(card.coverColor && card.coverSize === "full");
                    const showDropBefore =
                      dropTarget?.listId === list.id && dropTarget.index === cardIdx;

                    return (
                      <React.Fragment key={card.id}>
                        {showDropBefore && (
                          <div className="h-1.5 rounded-full bg-[#388bff]/80" />
                        )}
                        <article
                          draggable
                          onMouseEnter={() => {
                            hoveredCardRef.current = { listId: list.id, card };
                          }}
                          onMouseLeave={() => {
                            if (hoveredCardRef.current?.card.id === card.id) {
                              hoveredCardRef.current = null;
                            }
                          }}
                          onContextMenu={(e) => openCardContextMenu(e, list, card)}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            dragRef.current = {
                              kind: "card",
                              cardId: card.id,
                              sourceListId: list.id
                            };
                            setDraggingCardId(card.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", card.id);
                          }}
                          onDragEnd={(e) => {
                            e.stopPropagation();
                            resetDrag();
                          }}
                          onDragOver={(e) => {
                            if (dragRef.current?.kind !== "card") return;
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const after = e.clientY > rect.top + rect.height / 2;
                            setDropTarget({
                              listId: list.id,
                              index: after ? cardIdx + 1 : cardIdx
                            });
                          }}
                          onDrop={(e) => {
                            if (dragRef.current?.kind !== "card") return;
                            e.preventDefault();
                            e.stopPropagation();
                            const idx =
                              dropTarget?.listId === list.id ? dropTarget.index : cardIdx;
                            moveCard(
                              dragRef.current.cardId,
                              dragRef.current.sourceListId,
                              list.id,
                              idx
                            );
                            resetDrag();
                          }}
                          onClick={() => setOpenCardRef({ listId: list.id, cardId: card.id })}
                          style={isFullCover ? { backgroundColor: card.coverColor! } : undefined}
                          className={`group relative cursor-pointer overflow-hidden rounded-lg shadow-[0_1px_1px_rgba(9,30,66,0.25),0_0_1px_rgba(9,30,66,0.31)] transition-all hover:ring-2 hover:ring-[#388bff] ${
                            isFullCover
                              ? "min-h-[60px] text-[#172b4d]"
                              : isDark
                              ? "bg-[#22272b] text-[#b6c2cf]"
                              : "bg-white text-[#172b4d]"
                          } ${draggingCardId === card.id ? "opacity-45 rotate-[1.5deg]" : ""}`}
                        >
                          {/* Capa superior padrão */}
                          {card.coverColor && card.coverSize === "normal" && (
                            <div
                              style={{ backgroundColor: card.coverColor }}
                              className="h-9 w-full"
                            />
                          )}

                          {/* Ícone de edição rápida no hover */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenCardRef({ listId: list.id, cardId: card.id });
                            }}
                            title="Editar cartão"
                            className={`absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 ${
                              isDark
                                ? "bg-[#282e33]/90 text-white/85 hover:bg-[#323940]"
                                : "bg-white/90 text-[#44546f] shadow-xs hover:bg-[#f1f2f4]"
                            }`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>

                          <div className={isFullCover ? "flex min-h-[60px] items-end p-2.5" : "p-2.5"}>
                            {/* Etiquetas clicáveis (expandir/recolher igual Trello) */}
                            {!isFullCover && cardLabels.length > 0 && (
                              <div className="mb-1.5 flex flex-wrap gap-1">
                                {cardLabels.map((lbl) => (
                                  <button
                                    key={lbl.id}
                                    type="button"
                                    title={lbl.name || "Etiqueta"}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      commitState({
                                        ...trello,
                                        expandLabels: !trello.expandLabels
                                      });
                                    }}
                                    style={{
                                      backgroundColor: lbl.color,
                                      color: lbl.textColor
                                    }}
                                    className={`rounded-[4px] transition-all ${
                                      trello.expandLabels
                                        ? "min-w-[44px] px-2 py-0.5 text-[10.5px] font-semibold leading-tight"
                                        : "h-2 w-10 hover:opacity-85"
                                    }`}
                                  >
                                    {trello.expandLabels ? lbl.name || "\u00A0" : null}
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Título + Checkbox circular estilo Trello */}
                            <div className="flex items-start gap-1.5 pr-4">
                              {!isFullCover && (
                                <button
                                  type="button"
                                  title={
                                    card.completed
                                      ? "Marcar como não concluído"
                                      : "Marcar como concluído"
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateActiveBoard((b) => ({
                                      ...b,
                                      lists: b.lists.map((l) =>
                                        l.id === list.id
                                          ? {
                                              ...l,
                                              cards: l.cards.map((c) =>
                                                c.id === card.id
                                                  ? { ...c, completed: !c.completed }
                                                  : c
                                              )
                                            }
                                          : l
                                      )
                                    }));
                                  }}
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all ${
                                    card.completed
                                      ? "border-[#1f845a] bg-[#1f845a] text-white opacity-100"
                                      : "w-0 overflow-hidden border-current/40 opacity-0 group-hover:w-4 group-hover:opacity-80 hover:border-[#1f845a]"
                                  }`}
                                >
                                  {card.completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                                </button>
                              )}
                              <div
                                className={`text-[13px] leading-[1.35] break-words ${
                                  isFullCover ? "font-semibold" : "font-normal"
                                } ${card.completed && !isFullCover ? "opacity-65" : ""}`}
                              >
                                {card.title}
                              </div>
                            </div>

                            {/* Badges inferiores (Data, Descrição, Comentários, Checklist, Membros) */}
                            {!isFullCover &&
                              (card.dueDate ||
                                card.description ||
                                card.comments.length > 0 ||
                                totalChecks > 0 ||
                                cardMembers.length > 0) && (
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    {card.dueDate && (
                                      <button
                                        type="button"
                                        title="Alternar concluído"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          updateActiveBoard((b) => ({
                                            ...b,
                                            lists: b.lists.map((l) =>
                                              l.id === list.id
                                                ? {
                                                    ...l,
                                                    cards: l.cards.map((c) =>
                                                      c.id === card.id
                                                        ? { ...c, dueComplete: !c.dueComplete }
                                                        : c
                                                    )
                                                  }
                                                : l
                                            )
                                          }));
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-medium ${
                                          dueStatus === "complete"
                                            ? "bg-[#1f845a] text-white"
                                            : dueStatus === "overdue"
                                            ? "bg-[#c9372c] text-white"
                                            : dueStatus === "soon"
                                            ? "bg-[#e2b203] text-[#172b4d]"
                                            : "opacity-75 hover:bg-black/10"
                                        }`}
                                      >
                                        <Clock className="h-3 w-3" />
                                        <span>{formatShortDueDate(card.dueDate)}</span>
                                      </button>
                                    )}

                                    {card.description && (
                                      <span title="Este cartão tem uma descrição" className="opacity-65">
                                        <AlignLeft className="h-3.5 w-3.5" />
                                      </span>
                                    )}

                                    {card.comments.length > 0 && (
                                      <span className="inline-flex items-center gap-0.5 opacity-70">
                                        <MessageSquare className="h-3.5 w-3.5" />
                                        <span>{card.comments.length}</span>
                                      </span>
                                    )}

                                    {totalChecks > 0 && (
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-medium ${
                                          doneChecks === totalChecks
                                            ? "bg-[#1f845a] text-white"
                                            : "opacity-75"
                                        }`}
                                      >
                                        <CheckSquare className="h-3 w-3" />
                                        <span>
                                          {doneChecks}/{totalChecks}
                                        </span>
                                      </span>
                                    )}
                                  </div>

                                  {cardMembers.length > 0 && (
                                    <div className="ml-auto flex items-center -space-x-1">
                                      {cardMembers.map((m) => (
                                        <span
                                          key={m.id}
                                          title={m.name}
                                          style={{ backgroundColor: m.color }}
                                          className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-white/20 text-[9.5px] font-bold text-white"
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
                                  )}
                                </div>
                              )}
                          </div>
                        </article>
                      </React.Fragment>
                    );
                  })}

                  {dropTarget?.listId === list.id && dropTarget.index >= visibleCards.length && (
                    <div className="h-1.5 rounded-full bg-[#388bff]/80" />
                  )}
                </div>

                {/* Rodapé: Adicionar cartão */}
                <div className="p-2 pt-1.5">
                  {addingCardListId === list.id ? (
                    <div className="space-y-2">
                      <textarea
                        autoFocus
                        rows={2}
                        value={newCardTitle}
                        onChange={(e) => setNewCardTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleAddCard(list.id);
                          }
                          if (e.key === "Escape") {
                            setAddingCardListId(null);
                            setNewCardTitle("");
                          }
                        }}
                        placeholder="Insira um título ou cole um link..."
                        className={`w-full resize-none rounded-lg p-2.5 text-[13px] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#388bff] ${
                          isDark
                            ? "bg-[#22272b] text-[#b6c2cf] placeholder:text-[#8c9bab]"
                            : "bg-white text-[#172b4d] placeholder:text-[#626f86]"
                        }`}
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddCard(list.id)}
                          className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#0055cc]"
                        >
                          Adicionar cartão
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingCardListId(null);
                            setNewCardTitle("");
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-md ${
                            isDark ? "hover:bg-white/10" : "hover:bg-black/10"
                          }`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCardListId(list.id);
                        setNewCardTitle("");
                      }}
                      className={`flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                        isDark
                          ? "text-[#9fadbc] hover:bg-white/10 hover:text-white"
                          : "text-[#44546f] hover:bg-[#091e42]/[0.08] hover:text-[#172b4d]"
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Adicionar um cartão</span>
                    </button>
                  )}
                </div>
              </section>
            );
          })}

          {/* Botão "+ Adicionar outra lista" estilo Trello */}
          <div className="w-[272px] shrink-0">
            {addingList ? (
              <form
                onSubmit={handleAddList}
                className={`rounded-xl p-2.5 shadow-md ${
                  isDark ? "bg-[#101204] text-white" : "bg-[#f1f2f4] text-[#172b4d]"
                }`}
              >
                <input
                  type="text"
                  autoFocus
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setAddingList(false);
                      setNewListTitle("");
                    }
                  }}
                  placeholder="Insira o nome da lista..."
                  className={`mb-2 w-full rounded-md border px-2.5 py-1.5 text-[13px] focus:border-[#388bff] focus:outline-none ${
                    isDark
                      ? "border-white/15 bg-[#22272b] text-white placeholder:text-white/45"
                      : "border-black/15 bg-white text-[#172b4d] placeholder:text-[#626f86]"
                  }`}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#0055cc]"
                  >
                    Adicionar lista
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingList(false);
                      setNewListTitle("");
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-md ${
                      isDark ? "hover:bg-white/10" : "hover:bg-black/10"
                    }`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingList(true)}
                className={`flex w-full items-center gap-2 rounded-xl px-3.5 py-3 text-[13.5px] font-medium transition-colors ${
                  isLightHeader
                    ? "bg-black/[0.08] text-[#172b4d] hover:bg-black/[0.14]"
                    : "bg-white/20 text-white hover:bg-white/30"
                }`}
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar outra lista</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modal completo de detalhes do cartão */}
      {openModalData && (
        <TrelloCardModal
          theme={theme}
          card={openModalData.card}
          list={openModalData.list}
          allLists={activeBoard.lists}
          labels={activeBoard.labels}
          members={members}
          currentUser={{
            name: userProfile?.name || "Você",
            color: userProfile?.color || "#38bdf8",
            avatarDataUrl: userProfile?.avatarDataUrl
          }}
          onClose={() => setOpenCardRef(null)}
          onUpdateCard={(updater) =>
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === openModalData.list.id
                  ? {
                      ...l,
                      cards: l.cards.map((c) =>
                        c.id === openModalData.card.id ? updater(c) : c
                      )
                    }
                  : l
              )
            }))
          }
          onUpdateLabel={(labelId, name) =>
            updateActiveBoard((b) => ({
              ...b,
              labels: b.labels.map((l) => (l.id === labelId ? { ...l, name } : l))
            }))
          }
          onMoveCard={(targetListId, targetIndex) => {
            moveCard(openModalData.card.id, openModalData.list.id, targetListId, targetIndex);
            setOpenCardRef({ listId: targetListId, cardId: openModalData.card.id });
          }}
          onCopyCard={(targetListId) => {
            const copy: TrelloCard = {
              ...openModalData.card,
              id: uid("card"),
              title: `${openModalData.card.title} (cópia)`,
              createdAt: Date.now()
            };
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === targetListId ? { ...l, cards: [...l.cards, copy] } : l
              )
            }));
          }}
          onDeleteCard={() => {
            updateActiveBoard((b) => ({
              ...b,
              lists: b.lists.map((l) =>
                l.id === openModalData.list.id
                  ? { ...l, cards: l.cards.filter((c) => c.id !== openModalData.card.id) }
                  : l
              )
            }));
            setOpenCardRef(null);
          }}
        />
      )}
    </div>
  );
}
