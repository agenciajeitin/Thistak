"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowBigRight,
  ArrowLeft,
  Check,
  Circle,
  Columns3,
  Copy,
  Diamond,
  FilePlus2,
  FileText,
  GanttChart,
  Grid2x2,
  Hand,
  Hexagon,
  Home,
  ImagePlus,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  MousePointerClick,
  Palette,
  PenTool,
  Plus,
  Presentation,
  RectangleHorizontal,
  Redo2,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  SmilePlus,
  Sparkles,
  Square,
  Star,
  StickyNote,
  Table2,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Video,
  X
} from "lucide-react";
import type { AppRuntimeContext, UserProfile } from "@/lib/types";
import {
  buildConnectorPath,
  COLOR_ORDER,
  DEFAULT_BOARD_SETTINGS,
  getAnchorPoint,
  getFontCss,
  INITIAL_EDGES,
  INITIAL_NODES,
  makeId,
  NODE_COLORS,
  parsePastedList,
  pickNearestAnchorSide,
  SHAPE_OPTIONS,
  STICKY_PALETTE,
  type AnchorSide,
  type BoardEdge,
  type BoardListItem,
  type BoardNode,
  type BoardNodeType,
  type BoardPersistedState,
  type BoardSettings,
  type BoardStroke,
  type BoardTag,
  type BoardTool,
  type BoardViewport,
  type CanvasToneId,
  type ConnectorStyleId,
  type FontSizeId,
  type GridStyleId,
  type NodeColorId,
  type RemotePeer,
  type SavedBoard,
  type ShapeKind,
  type StickyColorSwatch
} from "./board-types";
import { BoardNodeToolbar } from "./BoardNodeToolbar";
import { usePageActive } from "@/lib/use-page-active";
import { BoardMinimap } from "./BoardMinimap";
import { BoardHomeView } from "./BoardHomeView";
import {
  buildFormatTemplate,
  FORMAT_MENU_ITEMS,
  type FormatTemplateId
} from "./board-templates";

interface HistorySnapshot {
  nodes: BoardNode[];
  edges: BoardEdge[];
  strokes: BoardStroke[];
}

interface ConnectingDraft {
  fromNodeId: string;
  fromSide: AnchorSide;
  cursorX: number;
  cursorY: number;
  hoverNodeId: string | null;
}

interface MarqueeBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.5;
const SNAP_STEP = 24;

function RailActiveCutout({ bgColor, offsetY }: { bgColor: string; offsetY: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        transform: `translate3d(0, ${offsetY}px, 0)`,
        transition: "transform 340ms cubic-bezier(0.34, 1.38, 0.64, 1)"
      }}
      className="pointer-events-none absolute top-3 left-1.5 right-0 z-0 h-10 will-change-transform"
    >
      {/* Baía circular abrindo diretamente para o board à direita (sem sombra) */}
      <span style={{ backgroundColor: bgColor }} className="absolute inset-0 -right-[1px] rounded-l-full" />
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className="absolute -top-[11px] -right-[1px]"
      >
        <path d="M12 0 V12 H0 A12 12 0 0 0 12 0 Z" fill={bgColor} />
      </svg>
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        className="absolute -bottom-[11px] -right-[1px]"
      >
        <path d="M12 12 V0 H0 A12 12 0 0 1 12 12 Z" fill={bgColor} />
      </svg>
    </span>
  );
}

const FONT_SIZE_CLASSES: Record<FontSizeId, string> = {
  sm: "text-[13px] leading-snug",
  md: "text-[16px] leading-snug",
  lg: "text-[22px] leading-tight",
  xl: "text-[30px] leading-tight tracking-tight"
};

const PEER_COLORS = ["#38bdf8", "#f43f5e", "#10b981", "#a78bfa", "#f59e0b", "#ec4899"];

const SHAPE_ICONS: Record<ShapeKind, React.ReactNode> = {
  square: <Square className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  rect: (
    <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="14" height="14" rx="4" />
    </svg>
  ),
  pill: <RectangleHorizontal className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  circle: <Circle className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  diamond: <Diamond className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  star: <Star className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  triangle: <Triangle className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  speech: <MessageSquare className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  arrowRight: <ArrowBigRight className="h-[19px] w-[19px]" strokeWidth={1.8} />,
  hexagon: <Hexagon className="h-[19px] w-[19px]" strokeWidth={1.8} />
};

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function isEditableEl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function getOrCreateIdentity(): { clientId: string; name: string; color: string } {
  if (typeof window === "undefined") {
    return { clientId: "ssr", name: "Você", color: PEER_COLORS[0] };
  }
  const clientId =
    window.sessionStorage.getItem("thistak_board_cid") ||
    `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  window.sessionStorage.setItem("thistak_board_cid", clientId);

  const savedName = window.localStorage.getItem("thistak_board_name");
  const name = savedName || `User ${clientId.slice(-3).toUpperCase()}`;

  const savedColor = window.sessionStorage.getItem("thistak_board_color");
  const color = savedColor || PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
  window.sessionStorage.setItem("thistak_board_color", color);

  return { clientId, name, color };
}

function loadImageDimensions(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxW = 360;
      const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      resolve({
        w: Math.max(120, Math.round(img.naturalWidth * scale)),
        h: Math.max(90, Math.round(img.naturalHeight * scale))
      });
    };
    img.onerror = () => resolve({ w: 280, h: 200 });
    img.src = src;
  });
}

function renderShapeSvgBackground(
  kind: ShapeKind,
  fill: string,
  stroke: string,
  outlineOnly: boolean
) {
  const fillVal = outlineOnly ? "transparent" : fill;
  const sw = outlineOnly ? 2.6 : 1.8;

  if (kind === "diamond") {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
      >
        <polygon
          points="50,2 98,50 50,98 2,50"
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === "triangle") {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
      >
        <polygon
          points="50,3 97,96 3,96"
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === "hexagon") {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
      >
        <polygon
          points="25,3 75,3 98,50 75,97 25,97 2,50"
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === "star") {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
      >
        <polygon
          points="50,3 63,36 98,38 71,60 80,95 50,75 20,95 29,60 2,38 37,36"
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === "speech") {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
      >
        <path
          d="M 10,6 H 90 Q 96,6 96,14 V 70 Q 96,78 90,78 H 42 L 22,95 L 26,78 H 10 Q 4,78 4,70 V 14 Q 4,6 10,6 Z"
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === "arrowRight") {
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
      >
        <polygon
          points="4,28 58,28 58,8 96,50 58,92 58,72 4,72"
          fill={fillVal}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  return null;
}

interface BoardCanvasEditorProps {
  board: SavedBoard;
  theme: "light" | "dark";
  userProfile?: UserProfile;
  onChangeBoard: (updated: SavedBoard) => void;
  onBackHome: () => void;
}

function BoardCanvasEditor({
  board,
  theme,
  userProfile,
  onChangeBoard,
  onBackHome
}: BoardCanvasEditorProps) {
  const isDark = theme === "dark";
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastPointerWorldRef = useRef<{ x: number; y: number }>({ x: 320, y: 240 });

  const [containerSize, setContainerSize] = useState({ w: 1000, h: 640 });
  const [baseIdentity] = useState(() => getOrCreateIdentity());
  const identity = useMemo(
    () => ({
      clientId: baseIdentity.clientId,
      name: userProfile?.name || baseIdentity.name,
      color: userProfile?.color || baseIdentity.color
    }),
    [baseIdentity.clientId, baseIdentity.color, baseIdentity.name, userProfile?.color, userProfile?.name]
  );
  const [boardName, setBoardName] = useState(board.name);
  const [editingBoardName, setEditingBoardName] = useState(false);
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeer>>({});
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const applyingRemoteSyncRef = useRef(false);

  const [nodes, setNodes] = useState<BoardNode[]>(() => board.nodes || []);
  const [edges, setEdges] = useState<BoardEdge[]>(() => board.edges || []);
  const [strokes, setStrokes] = useState<BoardStroke[]>(() => board.strokes || []);
  const [draftStroke, setDraftStroke] = useState<BoardStroke | null>(null);
  const [penColor, setPenColor] = useState<string>("#18181b");
  const [penWidth, setPenWidth] = useState<number>(3);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<BoardViewport>(() =>
    board.viewport && typeof board.viewport.zoom === "number"
      ? board.viewport
      : { x: 40, y: 20, zoom: 1 }
  );
  const [settings, setSettings] = useState<BoardSettings>(() => ({
    ...DEFAULT_BOARD_SETTINGS,
    ...(board.settings || {})
  }));

  const [tool, setTool] = useState<BoardTool>("select");
  const [activeShapeKind, setActiveShapeKind] = useState<ShapeKind>("square");
  const [activeStickySwatch, setActiveStickySwatch] = useState<StickyColorSwatch>(STICKY_PALETTE[0]);
  const [activeConnectorStyle, setActiveConnectorStyle] = useState<ConnectorStyleId>("curved");
  const [showMoreShapes, setShowMoreShapes] = useState(false);
  const [openMenu, setOpenMenu] = useState<
    "none" | "formats" | "sticky" | "shapes" | "pen" | "giphy" | "more" | "settings"
  >("none");
  const [recentStickySwatches, setRecentStickySwatches] = useState<StickyColorSwatch[]>(() => {
    if (typeof window === "undefined") return STICKY_PALETTE.slice(0, 5);
    try {
      const raw = window.localStorage.getItem("thistak_miro_recent_sticky_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as StickyColorSwatch[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 6);
      }
    } catch {
      // ignora
    }
    return STICKY_PALETTE.slice(0, 5);
  });
  const pickStickySwatch = useCallback((sw: StickyColorSwatch) => {
    setActiveStickySwatch(sw);
    setRecentStickySwatches((prev) => {
      const next = [sw, ...prev.filter((x) => x.bg !== sw.bg)].slice(0, 6);
      try {
        window.localStorage.setItem("thistak_miro_recent_sticky_v1", JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  }, []);

  // Bloco interativo de Post-it flutuando no board (clique para retirar notas com efeito peel)
  const [stickyPadOpen, setStickyPadOpen] = useState(false);
  const [stickyPadPeeling, setStickyPadPeeling] = useState(false);
  const [stickyPadColorOpen, setStickyPadColorOpen] = useState(false);
  const stickyPadSpawnCountRef = useRef(0);

  // Biblioteca GIPHY Stickers para colar figurinhas no board
  const [giphyQuery, setGiphyQuery] = useState("");
  const [giphyLoading, setGiphyLoading] = useState(false);
  const [giphyStickers, setGiphyStickers] = useState<
    Array<{ id: string; title: string; url: string; previewUrl: string }>
  >([]);

  useEffect(() => {
    if (openMenu !== "giphy") return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setGiphyLoading(true);
      try {
        const res = await fetch(`/api/gif-stickers?q=${encodeURIComponent(giphyQuery.trim())}`, {
          cache: "no-store"
        });
        if (!cancelled && res.ok) {
          const data = (await res.json()) as {
            stickers?: Array<{ id: string; title: string; url: string; previewUrl: string }>;
          };
          setGiphyStickers(Array.isArray(data.stickers) ? data.stickers : []);
        }
      } catch {
        if (!cancelled) setGiphyStickers([]);
      } finally {
        if (!cancelled) setGiphyLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [giphyQuery, openMenu]);

  // Tela cheia nativa do Miro (Print 3 — botão da barra de zoom)
  const [isBoardFullscreen, setIsBoardFullscreen] = useState(false);
  useEffect(() => {
    const onFs = () => setIsBoardFullscreen(document.fullscreenElement === canvasRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  const toggleBoardFullscreen = useCallback(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }, []);
  const [contextualBarDocked, setContextualBarDocked] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem("thistak_miro_bottom_bar_v1");
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const toggleContextualBarDocked = useCallback(() => {
    setContextualBarDocked((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("thistak_miro_bottom_bar_v1", next ? "1" : "0");
      } catch {
        // ignora
      }
      return next;
    });
  }, []);

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<ConnectingDraft | null>(null);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const spacePressedRef = useRef(false);

  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  const selectedNodeId = selectedNodeIds.length === 1 ? selectedNodeIds[0] : null;
  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);
  const selectedNodeIdsRef = useRef<string[]>(selectedNodeIds);
  selectedNodeIdsRef.current = selectedNodeIds;

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const strokesRef = useRef(strokes);
  const viewportRef = useRef(viewport);
  const settingsRef = useRef(settings);
  nodesRef.current = nodes;
  edgesRef.current = edges;
  strokesRef.current = strokes;
  viewportRef.current = viewport;
  settingsRef.current = settings;

  // Mede container para o minimapa
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setContainerSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-save contínuo deste quadro + sync multiplayer
  const saveTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const boardMetaRef = useRef(board);
  boardMetaRef.current = board;

  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onChangeBoard({
        ...boardMetaRef.current,
        name: boardName.trim() || "Sem título",
        nodes,
        edges,
        strokes,
        viewport,
        settings,
        updatedAt: Date.now()
      });
    }, 180);

    if (!applyingRemoteSyncRef.current && identity.clientId !== "ssr") {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        void fetch("/api/board-presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "sync",
            clientId: identity.clientId,
            boardId: board.id,
            nodes,
            edges,
            strokes
          })
        }).catch(() => {});
      }, 90);
    }

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardName, nodes, edges, strokes, viewport, settings]);

  const pageActive = usePageActive();

  // SSE multiplayer cursors & sync (pausa ao sair da tela e reconecta ao voltar)
  useEffect(() => {
    if (identity.clientId === "ssr" || !pageActive) return;
    const es = new EventSource(
      `/api/board-presence?clientId=${encodeURIComponent(identity.clientId)}`
    );

    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          peers?: RemotePeer[];
          peer?: RemotePeer;
          clientId?: string;
          nodes?: BoardNode[];
          edges?: BoardEdge[];
        };

        if (msg.type === "peers" && Array.isArray(msg.peers)) {
          const map: Record<string, RemotePeer> = {};
          for (const p of msg.peers) {
            const pBoardId = (p as RemotePeer & { activeBoardId?: string | null }).activeBoardId;
            if (p.clientId.startsWith("u-") && pBoardId === board.id) map[p.clientId] = p;
          }
          setRemotePeers(map);
        } else if (msg.type === "cursor" && msg.peer && msg.peer.clientId.startsWith("u-")) {
          const p = msg.peer as RemotePeer & { activeBoardId?: string | null };
          if (p.activeBoardId === board.id) {
            setRemotePeers((prev) => ({ ...prev, [p.clientId]: p }));
          } else {
            setRemotePeers((prev) => {
              if (!prev[p.clientId]) return prev;
              const copy = { ...prev };
              delete copy[p.clientId];
              return copy;
            });
          }
        } else if (msg.type === "leave" && msg.clientId) {
          const cid = msg.clientId;
          setRemotePeers((prev) => {
            const copy = { ...prev };
            delete copy[cid];
            return copy;
          });
        } else if (msg.type === "sync" && Array.isArray(msg.nodes) && Array.isArray(msg.edges)) {
          const msgBoardId = (msg as { boardId?: string | null }).boardId;
          if (msgBoardId && msgBoardId !== board.id) return;
          applyingRemoteSyncRef.current = true;
          setNodes(msg.nodes);
          setEdges(msg.edges);
          window.setTimeout(() => {
            applyingRemoteSyncRef.current = false;
          }, 120);
        }
      } catch {
        // ignora payload inválido
      }
    };

    const onUnload = () => {
      navigator.sendBeacon?.(
        "/api/board-presence",
        new Blob([JSON.stringify({ type: "leave", clientId: identity.clientId })], {
          type: "application/json"
        })
      );
    };
    window.addEventListener("beforeunload", onUnload);

    return () => {
      window.removeEventListener("beforeunload", onUnload);
      es.close();
      onUnload();
    };
  }, [pageActive, identity.clientId, identity.name, identity.color]);

  const lastCursorSentRef = useRef(0);
  const broadcastCursor = useCallback(
    (wx: number, wy: number, visible: boolean) => {
      if (identity.clientId === "ssr") return;
      const now = performance.now();
      if (visible && now - lastCursorSentRef.current < 42) return;
      lastCursorSentRef.current = now;
      void fetch("/api/board-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "cursor",
          clientId: identity.clientId,
          name: identity.name,
          color: identity.color,
          activeApp: "app-1",
          activeBoardId: board.id,
          x: Math.round(wx),
          y: Math.round(wy),
          visible
        })
      }).catch(() => {});
    },
    [board.id, identity.clientId, identity.color, identity.name]
  );

  const snapCoord = useCallback((v: number) => {
    if (!settingsRef.current.snapToGrid) return Math.round(v);
    return Math.round(v / SNAP_STEP) * SNAP_STEP;
  }, []);

  const pushHistory = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-39),
      { nodes: nodesRef.current, edges: edgesRef.current, strokes: strokesRef.current }
    ]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r,
        { nodes: nodesRef.current, edges: edgesRef.current, strokes: strokesRef.current }
      ]);
      setNodes(last.nodes);
      setEdges(last.edges);
      setStrokes(last.strokes || []);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u,
        { nodes: nodesRef.current, edges: edgesRef.current, strokes: strokesRef.current }
      ]);
      setNodes(next.nodes);
      setEdges(next.edges);
      setStrokes(next.strokes || []);
      return prev.slice(0, -1);
    });
  }, []);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const vp = viewportRef.current;
    return {
      x: (clientX - rect.left - vp.x) / vp.zoom,
      y: (clientY - rect.top - vp.y) / vp.zoom
    };
  }, []);

  const createNodeAt = useCallback(
    (type: BoardNodeType, worldX: number, worldY: number, shapeOverride?: ShapeKind) => {
      pushHistory();
      let newNode: BoardNode;

      if (type === "sticky") {
        newNode = {
          id: makeId("sticky"),
          type: "sticky",
          stickyVariant: "classic",
          stickyBg: activeStickySwatch.bg,
          stickyBorder: activeStickySwatch.border,
          stickyTextColor: activeStickySwatch.text,
          x: snapCoord(worldX - 100),
          y: snapCoord(worldY - 100),
          width: 200,
          height: 200,
          text: "",
          color: "amber",
          fontFamily: "poppins",
          fontSize: "md",
          textAlign: "left"
        };
      } else if (type === "shape" || type === "box") {
        const sk = shapeOverride || activeShapeKind;
        const isSquareish =
          sk === "circle" ||
          sk === "diamond" ||
          sk === "triangle" ||
          sk === "hexagon" ||
          sk === "star";
        const w = isSquareish ? 168 : sk === "arrowRight" ? 210 : 220;
        const h = isSquareish ? 160 : sk === "pill" ? 72 : sk === "arrowRight" ? 116 : 124;
        newNode = {
          id: makeId("shape"),
          type: "shape",
          shapeKind: sk,
          shapeStyle: "solid",
          x: snapCoord(worldX - w / 2),
          y: snapCoord(worldY - h / 2),
          width: w,
          height: h,
          title: sk === "rect" || sk === "square" ? "Nova Caixa" : undefined,
          text: sk === "rect" || sk === "square" ? "" : "Texto",
          color: "sky",
          fontFamily: "poppins",
          fontSize: "sm",
          textAlign: sk === "rect" || sk === "square" ? "left" : "center"
        };
      } else if (type === "list") {
        newNode = {
          id: makeId("list"),
          type: "list",
          listStyle: "check",
          x: snapCoord(worldX - 125),
          y: snapCoord(worldY - 85),
          width: 250,
          height: 170,
          title: "Nova Lista",
          text: "",
          color: "emerald",
          fontFamily: "poppins",
          fontSize: "sm",
          listItems: [
            { id: makeId("li"), text: "Primeiro item", done: false },
            { id: makeId("li"), text: "Segundo item", done: false }
          ]
        };
      } else if (type === "frame") {
        newNode = {
          id: makeId("frame"),
          type: "frame",
          x: snapCoord(worldX - 240),
          y: snapCoord(worldY - 160),
          width: 480,
          height: 320,
          title: "Seção / Frame",
          text: "",
          color: "neutral",
          fontFamily: "poppins",
          bold: true
        };
      } else {
        newNode = {
          id: makeId("text"),
          type: "text",
          x: snapCoord(worldX - 110),
          y: snapCoord(worldY - 24),
          width: 220,
          height: 48,
          text: "Novo texto",
          color: "neutral",
          fontFamily: "poppins",
          fontSize: "lg",
          bold: true,
          textAlign: "left"
        };
      }

      setNodes((prev) =>
        newNode.type === "frame" ? [newNode, ...prev] : [...prev, newNode]
      );
      setSelectedNodeIds([newNode.id]);
      setSelectedEdgeId(null);
      if (newNode.type !== "list") setEditingNodeId(newNode.id);
      setTool("select");
      setOpenMenu("none");
    },
    [activeShapeKind, activeStickySwatch, pushHistory, snapCoord]
  );

  const deleteSelection = useCallback(() => {
    const ids = selectedNodeIdsRef.current;
    if (ids.length > 0) {
      const idSet = new Set(ids);
      pushHistory();
      setNodes((prev) => prev.filter((n) => !idSet.has(n.id)));
      setEdges((prev) =>
        prev.filter((e) => !idSet.has(e.fromNodeId) && !idSet.has(e.toNodeId))
      );
      setSelectedNodeIds([]);
      setEditingNodeId(null);
    } else if (selectedEdgeId) {
      pushHistory();
      setEdges((prev) => prev.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
    } else if (selectedStrokeId) {
      pushHistory();
      setStrokes((prev) => prev.filter((s) => s.id !== selectedStrokeId));
      setSelectedStrokeId(null);
    }
  }, [pushHistory, selectedEdgeId, selectedStrokeId]);

  const duplicateSelectedNode = useCallback(() => {
    const ids = selectedNodeIdsRef.current;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const targets = nodesRef.current.filter((n) => idSet.has(n.id));
    if (targets.length === 0) return;
    pushHistory();
    const copies = targets.map((t) => ({
      ...t,
      id: makeId(t.type),
      x: t.x + 28,
      y: t.y + 28,
      listItems: t.listItems?.map((li) => ({ ...li, id: makeId("li") }))
    }));
    setNodes((prev) => [...prev, ...copies]);
    setSelectedNodeIds(copies.map((c) => c.id));
  }, [pushHistory]);

  const updateNode = useCallback((id: string, patch: Partial<BoardNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  }, []);

  const updateEdge = useCallback((id: string, patch: Partial<BoardEdge>) => {
    setEdges((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  // Insere imagem (Ctrl+V, arrastar arquivo ou botão upload)
  const insertImageFile = useCallback(
    async (file: File, worldPos?: { x: number; y: number }) => {
      let url = "";
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/board-upload", { method: "POST", body: fd });
        if (res.ok) {
          const data = (await res.json()) as { url?: string };
          if (data.url) url = data.url;
        }
      } catch {
        // fallback DataURL
      }
      if (!url) {
        url = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
      }
      if (!url) return;

      const dims = await loadImageDimensions(url);
      const center = worldPos || lastPointerWorldRef.current;

      pushHistory();
      const newNode: BoardNode = {
        id: makeId("img"),
        type: "image",
        x: snapCoord(center.x - dims.w / 2),
        y: snapCoord(center.y - dims.h / 2),
        width: dims.w,
        height: dims.h,
        text: file.name || "",
        imageUrl: url,
        imageRadius: "md",
        imageBorder: true,
        showCaption: false,
        caption: "",
        color: "neutral"
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeIds([newNode.id]);
      setSelectedEdgeId(null);
      setEditingNodeId(null);
      setTool("select");
    },
    [pushHistory, snapCoord]
  );

  const copiedBoardRef = useRef<{ nodes: BoardNode[]; edges: BoardEdge[]; pasteCount: number } | null>(null);

  const copySelectedBoardItems = useCallback(() => {
    const selIds = new Set(selectedNodeIdsRef.current);
    if (selIds.size === 0) return false;
    const copiedNodes = nodesRef.current
      .filter((n) => selIds.has(n.id))
      .map((n) => ({ ...n }));
    if (copiedNodes.length === 0) return false;
    const copiedEdges = edgesRef.current
      .filter((ed) => selIds.has(ed.fromNodeId) && selIds.has(ed.toNodeId))
      .map((ed) => ({ ...ed }));
    copiedBoardRef.current = { nodes: copiedNodes, edges: copiedEdges, pasteCount: 0 };
    try {
      void navigator.clipboard?.writeText(
        `__THISTAK_MIRO_NODES__:${JSON.stringify({ count: copiedNodes.length })}`
      );
    } catch {
      // ignora se clipboard nativo não estiver disponível
    }
    return true;
  }, []);

  const pasteCopiedBoardItems = useCallback(() => {
    const buf = copiedBoardRef.current;
    if (!buf || buf.nodes.length === 0) return false;
    buf.pasteCount += 1;
    const offset = 32 * buf.pasteCount;
    const idMap = new Map<string, string>();
    const newNodes: BoardNode[] = buf.nodes.map((n) => {
      const nextId = makeId("node");
      idMap.set(n.id, nextId);
      return {
        ...n,
        id: nextId,
        x: snapCoord(n.x + offset),
        y: snapCoord(n.y + offset)
      };
    });
    const newEdges: BoardEdge[] = buf.edges
      .map((ed) => {
        const fromNodeId = idMap.get(ed.fromNodeId);
        const toNodeId = idMap.get(ed.toNodeId);
        if (!fromNodeId || !toNodeId) return null;
        return { ...ed, id: makeId("edge"), fromNodeId, toNodeId };
      })
      .filter((x): x is BoardEdge => x !== null);

    pushHistory();
    setNodes((prev) => [...prev, ...newNodes]);
    if (newEdges.length > 0) {
      setEdges((prev) => [...prev, ...newEdges]);
    }
    setSelectedNodeIds(newNodes.map((n) => n.id));
    setSelectedEdgeId(null);
    return true;
  }, [pushHistory, snapCoord]);

  // Colar inteligente (Ctrl+V): cola itens copiados do board OU reconhece Imagem, Lista ou Texto!
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableEl(e.target)) return;
      const text = e.clipboardData?.getData("text/plain")?.trim();
      if (text?.startsWith("__THISTAK_MIRO_NODES__:") && copiedBoardRef.current) {
        e.preventDefault();
        pasteCopiedBoardItems();
        return;
      }
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              void insertImageFile(file);
              return;
            }
          }
        }
      }

      if (!text) {
        if (copiedBoardRef.current) {
          e.preventDefault();
          pasteCopiedBoardItems();
        }
        return;
      }
      e.preventDefault();

      const center = lastPointerWorldRef.current;
      const parsed = parsePastedList(text);
      pushHistory();

      if (parsed.isList) {
        const listNode: BoardNode = {
          id: makeId("list"),
          type: "list",
          listStyle: parsed.style,
          x: snapCoord(center.x - 130),
          y: snapCoord(center.y - 80),
          width: 260,
          height: Math.max(150, 76 + parsed.items.length * 28),
          title: "Lista colada",
          text: "",
          color: "emerald",
          fontFamily: "poppins",
          fontSize: "sm",
          listItems: parsed.items
        };
        setNodes((prev) => [...prev, listNode]);
        setSelectedNodeIds([listNode.id]);
      } else {
        const textNode: BoardNode = {
          id: makeId("text"),
          type: "text",
          x: snapCoord(center.x - 140),
          y: snapCoord(center.y - 28),
          width: Math.min(380, Math.max(180, text.length * 9)),
          height: 56,
          text,
          color: "neutral",
          fontFamily: "poppins",
          fontSize: text.length < 40 ? "lg" : "md"
        };
        setNodes((prev) => [...prev, textNode]);
        setSelectedNodeIds([textNode.id]);
      }
      setSelectedEdgeId(null);
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [insertImageFile, pasteCopiedBoardItems, pushHistory, snapCoord]);

  // Atalhos de teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEl(e.target)) {
        if (e.key === "Escape") {
          setEditingNodeId(null);
          setEditingEdgeId(null);
          (e.target as HTMLElement).blur();
        }
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        if (!spacePressedRef.current) {
          spacePressedRef.current = true;
          setSpacePressed(true);
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === "c") {
        if (copySelectedBoardItems()) {
          e.preventDefault();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelectedNode();
        return;
      }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelectedNodeIds(nodesRef.current.map((n) => n.id));
        setSelectedEdgeId(null);
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeIdsRef.current.length > 0 || selectedEdgeId || selectedStrokeId) {
          e.preventDefault();
          deleteSelection();
        }
        return;
      }

      if (e.key === "Escape") {
        setConnecting(null);
        setMarquee(null);
        setOpenMenu("none");
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        setSelectedStrokeId(null);
        setEditingNodeId(null);
        setEditingEdgeId(null);
        setTool("select");
        return;
      }

      const k = e.key.toLowerCase();
      if (k === "v") setTool("select");
      else if (k === "h") setTool("hand");
      else if (k === "n") setTool("sticky");
      else if (k === "s") setTool("shape");
      else if (k === "t") setTool("text");
      else if (k === "l") setTool("list");
      else if (k === "f") setTool("frame");
      else if (k === "p") setTool("draw");
      else if (k === "c") setTool("connect");
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spacePressedRef.current = false;
        setSpacePressed(false);
      }
    };

    const onWindowBlur = () => {
      spacePressedRef.current = false;
      setSpacePressed(false);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [deleteSelection, duplicateSelectedNode, handleRedo, handleUndo, selectedEdgeId, selectedStrokeId]);

  // Zoom suave no ponto do cursor (igual ao Miro)
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const vp = viewportRef.current;

    if (e.shiftKey && !e.ctrlKey) {
      setViewport({ ...vp, x: vp.x - e.deltaY, y: vp.y - e.deltaX });
      return;
    }

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const zoomFactor = Math.exp(-e.deltaY * 0.0014);
    const nextZoom = clampZoom(vp.zoom * zoomFactor);
    const ratio = nextZoom / vp.zoom;

    setViewport({
      x: mouseX - (mouseX - vp.x) * ratio,
      y: mouseY - (mouseY - vp.y) * ratio,
      zoom: nextZoom
    });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const vp = viewportRef.current;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextZoom = clampZoom(vp.zoom * factor);
    const ratio = nextZoom / vp.zoom;
    setViewport({
      x: cx - (cx - vp.x) * ratio,
      y: cy - (cy - vp.y) * ratio,
      zoom: nextZoom
    });
  }, []);

  const fitToScreen = useCallback(() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const list = nodesRef.current;
    if (!rect || list.length === 0) {
      setViewport({ x: 40, y: 20, zoom: 1 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    const pad = 90;
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(200, maxY - minY);
    const zoom = clampZoom(
      Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH, 1.15)
    );
    setViewport({
      x: (rect.width - contentW * zoom) / 2 - minX * zoom,
      y: (rect.height - contentH * zoom) / 2 - minY * zoom,
      zoom
    });
  }, []);

  // Captura gestos de navegação Miro (Espaço, Mão, Botão Direito, Botão do Meio) EM QUALQUER LUGAR do quadro!
  const handleCanvasPointerDownCapture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement | null)?.closest("[data-board-ui='true']")) return;
      const isPanGesture =
        tool === "hand" || spacePressedRef.current || e.button === 1 || e.button === 2;
      if (!isPanGesture) return;

      e.preventDefault();
      e.stopPropagation();

      setIsPanning(true);
      const startX = e.clientX;
      const startY = e.clientY;
      const startVp = { ...viewportRef.current };

      const onMove = (ev: PointerEvent) => {
        setViewport({
          ...startVp,
          x: startVp.x + (ev.clientX - startX),
          y: startVp.y + (ev.clientY - startY)
        });
      };

      const onUp = () => {
        setIsPanning(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [tool]
  );

  // Clique/arrasto no fundo vazio: desenha à mão livre, cria elemento ou desenha caixa de seleção múltipla
  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget && tool !== "draw") return;
      setOpenMenu("none");

      const world = screenToWorld(e.clientX, e.clientY);

      // Ferramenta Caneta (desenho livre contínuo no mundo infinito)
      if (tool === "draw") {
        e.stopPropagation();
        const strokeColor =
          penColor === "#18181b" && (isDark || settingsRef.current.canvasTone === "midnight")
            ? "#f4f4f5"
            : penColor;
        const pts: Array<{ x: number; y: number }> = [{ x: Math.round(world.x), y: Math.round(world.y) }];
        const active: BoardStroke = {
          id: makeId("stroke"),
          points: pts,
          color: strokeColor,
          width: penWidth
        };
        setDraftStroke(active);

        const onMove = (ev: PointerEvent) => {
          const w = screenToWorld(ev.clientX, ev.clientY);
          const last = pts[pts.length - 1];
          if (Math.hypot(w.x - last.x, w.y - last.y) < 3) return;
          pts.push({ x: Math.round(w.x), y: Math.round(w.y) });
          setDraftStroke({ ...active, points: [...pts] });
        };

        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          if (pts.length >= 2) {
            pushHistory();
            setStrokes((prev) => [...prev, { ...active, points: [...pts] }]);
          }
          setDraftStroke(null);
        };

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        return;
      }

      if (
        tool === "sticky" ||
        tool === "shape" ||
        tool === "text" ||
        tool === "list" ||
        tool === "frame"
      ) {
        createNodeAt(tool, world.x, world.y);
        return;
      }

      if (tool === "connect") {
        setConnecting(null);
        return;
      }

      if (!e.shiftKey) setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setSelectedStrokeId(null);
      setEditingNodeId(null);
      setEditingEdgeId(null);

      const startWorld = world;
      const baseSelection = e.shiftKey ? [...selectedNodeIdsRef.current] : [];

      const onMove = (ev: PointerEvent) => {
        const cur = screenToWorld(ev.clientX, ev.clientY);
        setMarquee({ startX: startWorld.x, startY: startWorld.y, curX: cur.x, curY: cur.y });

        const minX = Math.min(startWorld.x, cur.x);
        const maxX = Math.max(startWorld.x, cur.x);
        const minY = Math.min(startWorld.y, cur.y);
        const maxY = Math.max(startWorld.y, cur.y);

        const hitIds = nodesRef.current
          .filter(
            (n) =>
              n.x + n.width >= minX && n.x <= maxX && n.y + n.height >= minY && n.y <= maxY
          )
          .map((n) => n.id);

        setSelectedNodeIds(Array.from(new Set([...baseSelection, ...hitIds])));
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        setMarquee(null);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [createNodeAt, isDark, penColor, penWidth, pushHistory, screenToWorld, tool]
  );

  // Arrastar um ou vários nós selecionados
  const startDragNode = useCallback(
    (node: BoardNode) => (e: React.PointerEvent) => {
      if (e.button === 1 || e.button === 2 || spacePressedRef.current || tool === "hand") return;
      if (editingNodeId === node.id) return;
      e.stopPropagation();

      if (tool === "connect") {
        if (!connecting) {
          const p = screenToWorld(e.clientX, e.clientY);
          const side = pickNearestAnchorSide(node, p);
          setConnecting({
            fromNodeId: node.id,
            fromSide: side,
            cursorX: p.x,
            cursorY: p.y,
            hoverNodeId: null
          });
        } else if (connecting.fromNodeId !== node.id) {
          pushHistory();
          const fromNode = nodesRef.current.find((n) => n.id === connecting.fromNodeId);
          const fromCenter = fromNode
            ? { x: fromNode.x + fromNode.width / 2, y: fromNode.y + fromNode.height / 2 }
            : { x: connecting.cursorX, y: connecting.cursorY };
          const toSide = pickNearestAnchorSide(node, fromCenter);
          const newEdge: BoardEdge = {
            id: makeId("edge"),
            fromNodeId: connecting.fromNodeId,
            fromSide: connecting.fromSide,
            toNodeId: node.id,
            toSide,
            style: activeConnectorStyle
          };
          setEdges((prev) => [...prev, newEdge]);
          setSelectedEdgeId(newEdge.id);
          setSelectedNodeIds([]);
          setConnecting(null);
          setTool("select");
        }
        return;
      }

      let dragIds: string[];
      if (e.shiftKey) {
        const exists = selectedNodeIdsRef.current.includes(node.id);
        dragIds = exists
          ? selectedNodeIdsRef.current.filter((id) => id !== node.id)
          : [...selectedNodeIdsRef.current, node.id];
        setSelectedNodeIds(dragIds);
      } else if (selectedNodeIdsRef.current.includes(node.id)) {
        dragIds = selectedNodeIdsRef.current;
      } else {
        dragIds = [node.id];
        setSelectedNodeIds(dragIds);
      }

      setSelectedEdgeId(null);
      setEditingEdgeId(null);

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const dragIdSet = new Set(dragIds);
      const origPositions = new Map(
        nodesRef.current
          .filter((n) => dragIdSet.has(n.id))
          .map((n) => [n.id, { x: n.x, y: n.y }])
      );
      let moved = false;

      const onMove = (ev: PointerEvent) => {
        const dx = (ev.clientX - startClientX) / viewportRef.current.zoom;
        const dy = (ev.clientY - startClientY) / viewportRef.current.zoom;
        if (!moved && Math.hypot(dx, dy) > 2) {
          moved = true;
          pushHistory();
        }
        if (moved) {
          setNodes((prev) =>
            prev.map((n) => {
              const orig = origPositions.get(n.id);
              if (!orig) return n;
              return { ...n, x: snapCoord(orig.x + dx), y: snapCoord(orig.y + dy) };
            })
          );
        }
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [activeConnectorStyle, connecting, editingNodeId, pushHistory, screenToWorld, snapCoord, tool]
  );

  // Redimensionar nó
  const startResizeNode = useCallback(
    (node: BoardNode) => (e: React.PointerEvent) => {
      e.stopPropagation();
      pushHistory();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const origW = node.width;
      const origH = node.height;

      const onMove = (ev: PointerEvent) => {
        const dx = (ev.clientX - startClientX) / viewportRef.current.zoom;
        const dy = (ev.clientY - startClientY) / viewportRef.current.zoom;
        setNodes((prev) =>
          prev.map((n) =>
            n.id === node.id
              ? {
                  ...n,
                  width: Math.max(110, snapCoord(origW + dx)),
                  height: Math.max(node.type === "text" ? 40 : 68, snapCoord(origH + dy))
                }
              : n
          )
        );
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [pushHistory, snapCoord]
  );

  // Conectar arrastando da bolinha âncora
  const startDragConnector = useCallback(
    (fromNode: BoardNode, fromSide: AnchorSide) => (e: React.PointerEvent) => {
      e.stopPropagation();
      const startPt = getAnchorPoint(fromNode, fromSide);
      setSelectedNodeIds([fromNode.id]);
      setSelectedEdgeId(null);

      setConnecting({
        fromNodeId: fromNode.id,
        fromSide,
        cursorX: startPt.x,
        cursorY: startPt.y,
        hoverNodeId: null
      });

      const findHoveredNode = (wx: number, wy: number): BoardNode | null => {
        const list = nodesRef.current;
        for (let i = list.length - 1; i >= 0; i--) {
          const n = list[i];
          if (n.id === fromNode.id || n.type === "frame") continue;
          const pad = 16;
          if (
            wx >= n.x - pad &&
            wx <= n.x + n.width + pad &&
            wy >= n.y - pad &&
            wy <= n.y + n.height + pad
          ) {
            return n;
          }
        }
        return null;
      };

      const onMove = (ev: PointerEvent) => {
        const w = screenToWorld(ev.clientX, ev.clientY);
        const hovered = findHoveredNode(w.x, w.y);
        setConnecting({
          fromNodeId: fromNode.id,
          fromSide,
          cursorX: w.x,
          cursorY: w.y,
          hoverNodeId: hovered ? hovered.id : null
        });
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        const w = screenToWorld(ev.clientX, ev.clientY);
        const target = findHoveredNode(w.x, w.y);
        if (target) {
          pushHistory();
          const toSide = pickNearestAnchorSide(target, w);
          const newEdge: BoardEdge = {
            id: makeId("edge"),
            fromNodeId: fromNode.id,
            fromSide,
            toNodeId: target.id,
            toSide,
            style: activeConnectorStyle
          };
          setEdges((prev) => [...prev, newEdge]);
          setSelectedEdgeId(newEdge.id);
          setSelectedNodeIds([]);
        }
        setConnecting(null);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [activeConnectorStyle, pushHistory, screenToWorld]
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const w = screenToWorld(e.clientX, e.clientY);
      lastPointerWorldRef.current = w;
      broadcastCursor(w.x, w.y, true);
      if (!connecting || tool !== "connect") return;
      setConnecting((prev) => (prev ? { ...prev, cursorX: w.x, cursorY: w.y } : null));
    },
    [broadcastCursor, connecting, screenToWorld, tool]
  );

  const handleCanvasPointerLeave = useCallback(() => {
    broadcastCursor(lastPointerWorldRef.current.x, lastPointerWorldRef.current.y, false);
  }, [broadcastCursor]);

  const handleCanvasDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (Array.from(e.dataTransfer.types).includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setIsDragOverFile(true);
    }
  }, []);

  const handleCanvasDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragOverFile(false);
  }, []);

  const handleCanvasDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      setIsDragOverFile(false);
      const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      e.preventDefault();
      const basePos = screenToWorld(e.clientX, e.clientY);
      files.forEach((file, idx) => {
        void insertImageFile(file, { x: basePos.x + idx * 32, y: basePos.y + idx * 32 });
      });
    },
    [insertImageFile, screenToWorld]
  );

  const nodesMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Ordena Frames atrás dos demais nós
  const orderedNodes = useMemo(() => {
    const frames = nodes.filter((n) => n.type === "frame");
    const rest = nodes.filter((n) => n.type !== "frame");
    return [...frames, ...rest];
  }, [nodes]);

  // Personalização visual do fundo do quadro
  const gridStep = Math.max(12, SNAP_STEP * viewport.zoom);
  const canvasBgStyle = useMemo(() => {
    const toneBg: Record<CanvasToneId, string> = {
      auto: isDark ? "#0e1016" : "#f6f7f9",
      warm: isDark ? "#171412" : "#faf6ef",
      slate: isDark ? "#101622" : "#eef2f7",
      midnight: "#090c14"
    };
    const isDarkCanvas = settings.canvasTone === "midnight" || isDark;
    const dotCol = isDarkCanvas ? "rgba(255,255,255,0.065)" : "rgba(15,23,42,0.075)";
    const lineCol = isDarkCanvas ? "rgba(255,255,255,0.045)" : "rgba(15,23,42,0.055)";

    const bg = toneBg[settings.canvasTone] || toneBg.auto;
    if (settings.gridStyle === "none") {
      return { backgroundColor: bg };
    }
    if (settings.gridStyle === "lines") {
      return {
        backgroundColor: bg,
        backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px)`,
        backgroundSize: `${gridStep}px ${gridStep}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`
      };
    }
    return {
      backgroundColor: bg,
      backgroundImage: `radial-gradient(circle, ${dotCol} 0.7px, transparent 0.7px)`,
      backgroundSize: `${gridStep}px ${gridStep}px`,
      backgroundPosition: `${viewport.x}px ${viewport.y}px`
    };
  }, [gridStep, isDark, settings.canvasTone, settings.gridStyle, viewport.x, viewport.y]);

  const canvasCursorClass =
    isPanning
      ? "!cursor-grabbing"
      : spacePressed || tool === "hand"
        ? "!cursor-grab"
        : tool !== "select"
          ? "cursor-crosshair"
          : "";

  return (
    <div
      ref={canvasRef}
      data-board-canvas="true"
      onWheel={handleWheel}
      onPointerDownCapture={handleCanvasPointerDownCapture}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerLeave={handleCanvasPointerLeave}
      onDragOver={handleCanvasDragOver}
      onDragLeave={handleCanvasDragLeave}
      onDrop={handleCanvasDrop}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative h-full w-full select-none overflow-hidden ${
        isDark || settings.canvasTone === "midnight" ? "text-white" : "text-neutral-900"
      } ${canvasCursorClass}`}
      style={canvasBgStyle}
    >
      {/* Input oculto para upload de imagens */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          files.forEach((file, idx) => {
            void insertImageFile(file, {
              x: lastPointerWorldRef.current.x + idx * 32,
              y: lastPointerWorldRef.current.y + idx * 32
            });
          });
          e.target.value = "";
        }}
      />

      {isDragOverFile && (
        <div className="pointer-events-none absolute inset-4 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-sky-400 bg-sky-500/10 backdrop-blur-[2px]">
          <span className="rounded-full bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
            Solte para adicionar a imagem ao quadro
          </span>
        </div>
      )}

      {/* Mundo infinito transformado por GPU */}
      <div
        className="pointer-events-none absolute left-0 top-0 origin-top-left will-change-transform"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`
        }}
      >
        {/* Conectores SVG */}
        <svg
          className="pointer-events-none absolute left-0 top-0 overflow-visible"
          width="1"
          height="1"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="board-arrow-default"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 1.5 L 8.5 5 L 1 8.5 z"
                fill={
                  isDark || settings.canvasTone === "midnight"
                    ? "rgba(255,255,255,0.55)"
                    : "rgba(15,23,42,0.48)"
                }
              />
            </marker>
            <marker
              id="board-arrow-active"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#38bdf8" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const fromNode = nodesMap.get(edge.fromNodeId);
            const toNode = nodesMap.get(edge.toNodeId);
            if (!fromNode || !toNode) return null;

            const fromPt = getAnchorPoint(fromNode, edge.fromSide);
            const toPt = getAnchorPoint(toNode, edge.toSide);
            const style = edge.style || settings.connectorStyle;
            const { path } = buildConnectorPath(fromPt, edge.fromSide, toPt, edge.toSide, style);
            const isSelected = selectedEdgeId === edge.id;

            return (
              <g key={edge.id} className="pointer-events-auto">
                <path
                  d={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={16}
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedEdgeId(edge.id);
                    setSelectedNodeIds([]);
                    setEditingNodeId(null);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setSelectedEdgeId(edge.id);
                    setEditingEdgeId(edge.id);
                  }}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={
                    isSelected
                      ? "#38bdf8"
                      : isDark || settings.canvasTone === "midnight"
                        ? "rgba(255,255,255,0.44)"
                        : "rgba(15,23,42,0.38)"
                  }
                  strokeWidth={isSelected ? 2.6 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  markerEnd={
                    style === "straight-plain"
                      ? undefined
                      : isSelected
                        ? "url(#board-arrow-active)"
                        : "url(#board-arrow-default)"
                  }
                />
              </g>
            );
          })}

          {connecting &&
            (() => {
              const fromNode = nodesMap.get(connecting.fromNodeId);
              if (!fromNode) return null;
              const fromPt = getAnchorPoint(fromNode, connecting.fromSide);
              const toPt = { x: connecting.cursorX, y: connecting.cursorY };
              const opposite: Record<AnchorSide, AnchorSide> = {
                top: "bottom",
                bottom: "top",
                left: "right",
                right: "left"
              };
              const { path } = buildConnectorPath(
                fromPt,
                connecting.fromSide,
                toPt,
                opposite[connecting.fromSide],
                activeConnectorStyle
              );
              return (
                <path
                  d={path}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2.2}
                  strokeDasharray="6 5"
                  markerEnd={
                    activeConnectorStyle === "straight-plain"
                      ? undefined
                      : "url(#board-arrow-active)"
                  }
                />
              );
            })()}

          {/* Traços à mão livre (Caneta) */}
          {[...strokes, ...(draftStroke ? [draftStroke] : [])].map((stroke) => {
            if (stroke.points.length < 2) return null;
            const d = stroke.points
              .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
              .join(" ");
            const isSel = selectedStrokeId === stroke.id;
            return (
              <g key={stroke.id} className={tool === "select" ? "pointer-events-auto" : "pointer-events-none"}>
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(14, stroke.width + 10)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    if (tool !== "select") return;
                    e.stopPropagation();
                    setSelectedStrokeId(stroke.id);
                    setSelectedNodeIds([]);
                    setSelectedEdgeId(null);
                  }}
                />
                <path
                  d={d}
                  fill="none"
                  stroke={isSel ? "#38bdf8" : stroke.color}
                  strokeWidth={isSel ? stroke.width + 1.2 : stroke.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}
        </svg>

        {/* Rótulos e estilo de conectores */}
        {edges.map((edge) => {
          const fromNode = nodesMap.get(edge.fromNodeId);
          const toNode = nodesMap.get(edge.toNodeId);
          if (!fromNode || !toNode) return null;

          const fromPt = getAnchorPoint(fromNode, edge.fromSide);
          const toPt = getAnchorPoint(toNode, edge.toSide);
          const style = edge.style || settings.connectorStyle;
          const { midX, midY } = buildConnectorPath(fromPt, edge.fromSide, toPt, edge.toSide, style);
          const isSelected = selectedEdgeId === edge.id;
          const isEditing = editingEdgeId === edge.id;

          if (!edge.label && !isSelected && !isEditing) return null;

          return (
            <div
              key={`${edge.id}-label`}
              style={{
                left: `${midX}px`,
                top: `${midY}px`,
                transform: "translate(-50%, -50%)"
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedEdgeId(edge.id);
                setSelectedNodeIds([]);
              }}
              className="pointer-events-auto absolute z-20 flex items-center gap-1"
            >
              {isEditing ? (
                <input
                  type="text"
                  autoFocus
                  value={edge.label || ""}
                  placeholder="Rótulo..."
                  onChange={(e) => updateEdge(edge.id, { label: e.target.value })}
                  onBlur={() => setEditingEdgeId(null)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") setEditingEdgeId(null);
                  }}
                  className={`w-28 rounded-full border px-2.5 py-0.5 text-center text-[11px] font-medium outline-none ${
                    isDark
                      ? "border-sky-400 bg-[#151922] text-white"
                      : "border-sky-500 bg-white text-neutral-900 shadow-sm"
                  }`}
                />
              ) : (
                <button
                  type="button"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingEdgeId(edge.id);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isSelected) setEditingEdgeId(edge.id);
                    else setSelectedEdgeId(edge.id);
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? "border-sky-400 bg-sky-500 text-white shadow"
                      : isDark
                        ? "border-white/15 bg-[#151922]/95 text-white/80"
                        : "border-black/10 bg-white/95 text-neutral-700 shadow-sm"
                  }`}
                >
                  {edge.label || "+ texto"}
                </button>
              )}

              {isSelected && !isEditing && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSelection();
                  }}
                  title="Apagar conexão"
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow hover:bg-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        {/* Nós (Frames, Formas, Post-its, Listas, Textos e Imagens) */}
        {orderedNodes.map((node) => {
          const palette = NODE_COLORS[node.color] || NODE_COLORS.neutral;
          const isSelected = selectedSet.has(node.id);
          const isSingleSelected = selectedNodeId === node.id;
          const isEditing = editingNodeId === node.id;
          const isConnectTarget = connecting?.hoverNodeId === node.id;

          const isShape = node.type === "shape" || node.type === "box";
          const shapeKind: ShapeKind = node.shapeKind || "rect";
          const isPolygonShape =
            isShape &&
            (shapeKind === "diamond" ||
              shapeKind === "triangle" ||
              shapeKind === "hexagon" ||
              shapeKind === "star" ||
              shapeKind === "speech" ||
              shapeKind === "arrowRight");

          const textStyle: React.CSSProperties = {
            fontFamily: getFontCss(node.fontFamily),
            fontWeight: node.bold ? 700 : undefined,
            fontStyle: node.italic ? "italic" : undefined,
            textDecoration: node.underline ? "underline" : undefined,
            textAlign:
              node.textAlign || (isShape && shapeKind !== "rect" && shapeKind !== "square" ? "center" : "left")
          };
          const fontSizeClass = FONT_SIZE_CLASSES[node.fontSize || "sm"];

          const imgRadiusCls =
            node.imageRadius === "none"
              ? "rounded-none"
              : node.imageRadius === "full"
                ? "rounded-[999px]"
                : "rounded-2xl";

          let nodeBgClass = "";
          if (node.type === "sticky") {
            const base = isDark ? palette.stickyDark : palette.stickyLight;
            nodeBgClass =
              node.stickyVariant === "minimal"
                ? `rounded-xl border-l-4 p-3.5 shadow-sm ${
                    isDark ? "bg-[#1a1e28] text-white border-white/10" : "bg-white text-neutral-900 border-black/10"
                  }`
                : node.stickyBg
                  ? "rounded-[4px] border p-4 shadow-[0_6px_18px_rgba(0,0,0,0.14)]"
                  : `rounded-2xl border p-3.5 shadow-md ${base}`;
          } else if (isShape && !isPolygonShape) {
            const radius =
              shapeKind === "circle"
                ? "rounded-full"
                : shapeKind === "pill"
                  ? "rounded-full"
                  : shapeKind === "square"
                    ? "rounded-[3px]"
                    : "rounded-2xl";
            if (node.shapeStyle === "outline") {
              nodeBgClass = `${radius} border-2 bg-transparent p-3.5 ${
                isDark ? "text-white" : "text-neutral-900"
              }`;
            } else {
              nodeBgClass = `${radius} border-2 p-3.5 shadow-lg ${
                isDark ? palette.boxDark : palette.boxLight
              }`;
            }
          } else if (node.type === "list") {
            nodeBgClass = `rounded-2xl border-2 p-3.5 shadow-lg ${
              isDark ? palette.boxDark : palette.boxLight
            }`;
          } else if (node.type === "frame") {
            nodeBgClass = `rounded-3xl border-2 border-dashed p-3 ${
              isDark ? "bg-white/[0.025]" : "bg-black/[0.02]"
            }`;
          } else if (node.type === "image") {
            nodeBgClass = `${imgRadiusCls} ${
              node.imageBorder ?? true
                ? `border shadow-lg ${isDark ? "border-white/15 bg-[#151821]" : "border-black/10 bg-white"}`
                : "bg-transparent shadow-none"
            }`;
          } else if (node.type === "text") {
            nodeBgClass = `rounded-xl px-2.5 py-1.5 ${
              isDark ? palette.textDark : palette.textLight
            } ${isSelected ? (isDark ? "bg-white/[0.04]" : "bg-black/[0.03]") : ""}`;
          }

          const listItems = node.listItems || [];
          const doneCount = listItems.filter((li) => li.done).length;

          return (
            <div
              key={node.id}
              onPointerDown={startDragNode(node)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (node.type === "image" || node.type === "list") return;
                setSelectedNodeIds([node.id]);
                setEditingNodeId(node.id);
              }}
              style={{
                left: `${node.x}px`,
                top: `${node.y}px`,
                width: `${node.width}px`,
                ...(node.type === "image" || node.type === "frame" || isPolygonShape || shapeKind === "circle"
                  ? { height: `${node.height}px` }
                  : { minHeight: `${node.height}px` }),
                ...(node.type === "frame" || (isShape && node.shapeStyle === "outline" && !isPolygonShape)
                  ? { borderColor: palette.accent }
                  : {}),
                ...(node.type === "sticky" && node.stickyVariant === "minimal"
                  ? { borderLeftColor: palette.accent }
                  : node.type === "sticky"
                    ? {
                        ...(node.stickyBg
                          ? {
                              backgroundColor: node.stickyBg,
                              borderColor: node.stickyBorder || "rgba(0,0,0,0.12)",
                              color: node.stickyTextColor || "#18181b"
                            }
                          : {}),
                        clipPath:
                          "polygon(0 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%)"
                      }
                    : {}),
                zIndex: node.type === "frame" ? 1 : isSelected ? 12 : 5
              }}
              className={`group pointer-events-auto absolute flex flex-col transition-shadow ${nodeBgClass} ${
                isSelected
                  ? "ring-2 ring-sky-400/90 ring-offset-2 ring-offset-transparent"
                  : isConnectTarget
                    ? "ring-2 ring-sky-400 shadow-sky-500/20"
                    : ""
              }`}
            >
              {/* Barra contextual flutuante perto do objeto (quando barra inferior estilo Photoshop está desativada) */}
              {isSingleSelected && !contextualBarDocked && (
                <BoardNodeToolbar
                  node={node}
                  isDark={isDark}
                  dockMode="floating"
                  onToggleDockMode={toggleContextualBarDocked}
                  onUpdate={(patch) => {
                    pushHistory();
                    const cleaned =
                      patch.color && node.type === "sticky"
                        ? { ...patch, stickyBg: undefined, stickyBorder: undefined, stickyTextColor: undefined }
                        : patch;
                    updateNode(node.id, cleaned);
                  }}
                  onConvertToList={() => {
                    pushHistory();
                    const lines = (node.text || "Novo item")
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean);
                    updateNode(node.id, {
                      type: "list",
                      listStyle: "check",
                      title: "Lista",
                      width: Math.max(240, node.width),
                      height: Math.max(150, 76 + lines.length * 28),
                      listItems: lines.map((l) => ({ id: makeId("li"), text: l, done: false }))
                    });
                    setEditingNodeId(null);
                  }}
                  onDuplicate={duplicateSelectedNode}
                  onDelete={deleteSelection}
                />
              )}

              {/* SVG de fundo para Losango, Triângulo e Hexágono */}
              {isPolygonShape &&
                renderShapeSvgBackground(
                  shapeKind,
                  isDark ? palette.fillDark : palette.fillLight,
                  palette.accent,
                  node.shapeStyle === "outline"
                )}

              {/* FRAME: título no topo externo */}
              {node.type === "frame" && (
                <div className="absolute -top-7 left-2 flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: palette.accent }}
                  />
                  <input
                    type="text"
                    value={node.title || "Frame"}
                    onChange={(e) => updateNode(node.id, { title: e.target.value })}
                    onPointerDown={(e) => e.stopPropagation()}
                    style={{ fontFamily: getFontCss(node.fontFamily), fontWeight: node.bold ? 700 : 600 }}
                    className={`bg-transparent text-xs outline-none ${
                      isDark ? "text-white/75" : "text-neutral-700"
                    }`}
                  />
                </div>
              )}

              {/* IMAGEM */}
              {node.type === "image" && (
                <>
                  <div className={`h-full w-full overflow-hidden ${imgRadiusCls}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={node.imageUrl}
                      alt={node.caption || node.text || "Imagem no quadro"}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain"
                    />
                  </div>
                  {node.showCaption && (
                    <input
                      type="text"
                      value={node.caption || ""}
                      placeholder="Adicionar legenda..."
                      onChange={(e) => updateNode(node.id, { caption: e.target.value })}
                      onPointerDown={(e) => e.stopPropagation()}
                      className={`mt-1.5 w-full rounded-lg px-2 py-0.5 text-center text-[11px] font-medium outline-none ${
                        isDark
                          ? "bg-[#141720]/90 text-white/80 placeholder:text-white/35"
                          : "bg-white/90 text-neutral-700 placeholder:text-neutral-400"
                      }`}
                    />
                  )}
                </>
              )}

              {/* LISTA INTERATIVA (Checklist / Tópicos / Numerada) */}
              {node.type === "list" && (
                <div className="flex flex-1 flex-col" style={{ fontFamily: getFontCss(node.fontFamily) }}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: palette.accent }}
                      />
                      <input
                        type="text"
                        value={node.title || ""}
                        placeholder="Título da lista..."
                        onChange={(e) => updateNode(node.id, { title: e.target.value })}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-full bg-transparent text-[13px] font-semibold outline-none"
                      />
                    </div>
                    {(node.listStyle || "check") === "check" && listItems.length > 0 && (
                      <span className="shrink-0 text-[10px] font-semibold opacity-55 tabular-nums">
                        {doneCount}/{listItems.length}
                      </span>
                    )}
                  </div>

                  {/* Barra de progresso sutil para checklists */}
                  {(node.listStyle || "check") === "check" && listItems.length > 0 && (
                    <div
                      className={`mb-2.5 h-1 w-full overflow-hidden rounded-full ${
                        isDark ? "bg-white/10" : "bg-black/[0.07]"
                      }`}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.round((doneCount / listItems.length) * 100)}%`,
                          backgroundColor: palette.accent
                        }}
                      />
                    </div>
                  )}

                  <ul className="flex flex-1 flex-col gap-1.5">
                    {listItems.map((item, idx) => (
                      <li key={item.id} className="group/li flex items-center gap-2">
                        {(node.listStyle || "check") === "check" ? (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => {
                              pushHistory();
                              const next: BoardListItem[] = listItems.map((li) =>
                                li.id === item.id ? { ...li, done: !li.done } : li
                              );
                              updateNode(node.id, { listItems: next });
                            }}
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                              item.done
                                ? "border-transparent text-white"
                                : isDark
                                  ? "border-white/25 hover:border-white/50"
                                  : "border-black/25 hover:border-black/50"
                            }`}
                            style={item.done ? { backgroundColor: palette.accent } : undefined}
                          >
                            {item.done && <Check className="h-3 w-3" strokeWidth={3} />}
                          </button>
                        ) : node.listStyle === "number" ? (
                          <span className="w-4 shrink-0 text-right text-[11px] font-semibold opacity-60 tabular-nums">
                            {idx + 1}.
                          </span>
                        ) : (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: palette.accent }}
                          />
                        )}

                        <input
                          type="text"
                          value={item.text}
                          placeholder="Item..."
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const next = listItems.map((li) =>
                              li.id === item.id ? { ...li, text: e.target.value } : li
                            );
                            updateNode(node.id, { listItems: next });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              pushHistory();
                              const next = [...listItems];
                              next.splice(idx + 1, 0, { id: makeId("li"), text: "", done: false });
                              updateNode(node.id, { listItems: next });
                            }
                          }}
                          style={textStyle}
                          className={`min-w-0 flex-1 bg-transparent outline-none ${fontSizeClass} ${
                            item.done && (node.listStyle || "check") === "check"
                              ? "line-through opacity-45"
                              : ""
                          }`}
                        />

                        {listItems.length > 1 && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => {
                              pushHistory();
                              updateNode(node.id, {
                                listItems: listItems.filter((li) => li.id !== item.id)
                              });
                            }}
                            className="opacity-0 transition-opacity hover:text-rose-500 group-hover/li:opacity-70"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      pushHistory();
                      updateNode(node.id, {
                        listItems: [...listItems, { id: makeId("li"), text: "", done: false }]
                      });
                    }}
                    className={`mt-2 flex items-center gap-1 self-start rounded-lg px-1.5 py-0.5 text-[11px] font-medium opacity-60 transition-opacity hover:opacity-100 ${
                      isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                    }`}
                  >
                    <Plus className="h-3 w-3" />
                    <span>Adicionar item</span>
                  </button>
                </div>
              )}

              {/* FORMAS, POST-ITS E TEXTOS */}
              {(isShape || node.type === "sticky" || node.type === "text") && (
                <div
                  className={`relative z-10 flex h-full w-full flex-1 flex-col ${
                    isPolygonShape || shapeKind === "circle" || shapeKind === "pill"
                      ? "items-center justify-center p-5"
                      : ""
                  }`}
                >
                  {(isShape && (shapeKind === "rect" || shapeKind === "square") && node.shapeStyle !== "outline") && (
                    <div
                      className="mb-2 h-1 w-9 rounded-full"
                      style={{ backgroundColor: palette.accent }}
                    />
                  )}

                  {isShape && (shapeKind === "rect" || shapeKind === "square") && (
                    <input
                      type="text"
                      value={node.title || ""}
                      placeholder="Título..."
                      readOnly={!isEditing}
                      onChange={(e) => updateNode(node.id, { title: e.target.value })}
                      onPointerDown={(e) => {
                        if (isEditing) e.stopPropagation();
                      }}
                      style={{ fontFamily: getFontCss(node.fontFamily) }}
                      className={`mb-1 w-full bg-transparent text-[14px] font-semibold tracking-tight outline-none ${
                        isEditing ? "cursor-text" : "pointer-events-none"
                      }`}
                    />
                  )}

                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={node.text}
                      placeholder={node.type === "text" ? "Digite seu texto..." : "Escreva algo..."}
                      onChange={(e) => updateNode(node.id, { text: e.target.value })}
                      onPointerDown={(e) => e.stopPropagation()}
                      style={textStyle}
                      className={`min-h-[36px] w-full flex-1 resize-none bg-transparent outline-none ${fontSizeClass}`}
                    />
                  ) : (
                    <div
                      style={textStyle}
                      className={`w-full flex-1 whitespace-pre-wrap break-words ${fontSizeClass} ${
                        !node.text ? "italic opacity-45" : ""
                      }`}
                    >
                      {node.text ||
                        (node.type === "text" ? "Texto vazio" : "Clique duas vezes para editar")}
                    </div>
                  )}
                </div>
              )}

              {/* Dobrinha realista de Post-it no canto inferior direito das notas */}
              {node.type === "sticky" && node.stickyVariant !== "minimal" && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 right-0 z-10 h-[22px] w-[22px]"
                  style={{
                    background:
                      "linear-gradient(135deg, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.12) 48%, transparent 50%)",
                    borderTopLeftRadius: "4px",
                    boxShadow: "-2px -2px 5px rgba(0,0,0,0.12)"
                  }}
                />
              )}

              {/* 4 bolinhas âncora para linkar caixas (não aparece em Frames) */}
              {node.type !== "frame" &&
                (["top", "right", "bottom", "left"] as AnchorSide[]).map((side) => {
                  const posClass =
                    side === "top"
                      ? "-top-[7px] left-1/2 -translate-x-1/2"
                      : side === "right"
                        ? "-right-[7px] top-1/2 -translate-y-1/2"
                        : side === "bottom"
                          ? "-bottom-[7px] left-1/2 -translate-x-1/2"
                          : "-left-[7px] top-1/2 -translate-y-1/2";

                  return (
                    <button
                      key={side}
                      type="button"
                      title="Arraste para conectar a outro elemento"
                      onPointerDown={startDragConnector(node, side)}
                      className={`absolute ${posClass} z-20 h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-500 shadow transition-all hover:scale-125 ${
                        isSelected || isConnectTarget || tool === "connect"
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100"
                      }`}
                    />
                  );
                })}

              {/* Alça de redimensionamento */}
              {isSingleSelected && (
                <div
                  onPointerDown={startResizeNode(node)}
                  title="Redimensionar"
                  className="absolute -bottom-1.5 -right-1.5 z-20 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border-2 border-sky-400 bg-white shadow"
                />
              )}
            </div>
          );
        })}

        {/* Caixa de seleção múltipla (Marquee) */}
        {marquee && (
          <div
            style={{
              left: `${Math.min(marquee.startX, marquee.curX)}px`,
              top: `${Math.min(marquee.startY, marquee.curY)}px`,
              width: `${Math.abs(marquee.curX - marquee.startX)}px`,
              height: `${Math.abs(marquee.curY - marquee.startY)}px`
            }}
            className="pointer-events-none absolute z-30 rounded-lg border border-sky-400 bg-sky-400/15"
          />
        )}

        {/* Cursores multiplayer ao vivo */}
        {Object.values(remotePeers)
          .filter((peer) => peer.visible)
          .map((peer) => (
            <div
              key={peer.clientId}
              style={{
                transform: `translate3d(${peer.x}px, ${peer.y}px, 0) scale(${1 / viewport.zoom})`
              }}
              className="pointer-events-none absolute left-0 top-0 z-40 origin-top-left transition-transform duration-75 ease-linear"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="drop-shadow-md">
                <path
                  d="M2.5 2.5 L16.5 8 L10 10 L8 16.5 Z"
                  fill={peer.color}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                style={{ backgroundColor: peer.color }}
                className="-mt-1 ml-3 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-md"
              >
                {peer.name}
              </span>
            </div>
          ))}
      </div>

      {/* Barra flutuante superior central quando há múltiplos itens selecionados */}
      {selectedNodeIds.length > 1 && (
        <div
          data-board-ui="true"
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute left-1/2 top-3.5 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border px-3 py-1.5 shadow-xl backdrop-blur-xl ${
            isDark
              ? "border-white/12 bg-[#141720]/94 text-white"
              : "border-black/10 bg-white/94 text-neutral-900"
          }`}
        >
          <span className="text-[11px] font-semibold text-sky-400">
            {selectedNodeIds.length} selecionados
          </span>
          <span className={`h-4 w-px ${isDark ? "bg-white/12" : "bg-black/10"}`} />
          <div className="flex items-center gap-1">
            {COLOR_ORDER.map((cid) => (
              <button
                key={cid}
                type="button"
                title={`Mudar cor para ${NODE_COLORS[cid].label}`}
                onClick={() => {
                  pushHistory();
                  const idSet = new Set(selectedNodeIds);
                  setNodes((prev) =>
                    prev.map((n) => (idSet.has(n.id) ? { ...n, color: cid } : n))
                  );
                }}
                className="h-4 w-4 rounded-full border border-black/15 transition-transform hover:scale-110"
                style={{ backgroundColor: NODE_COLORS[cid].swatch }}
              />
            ))}
          </div>
          <span className={`h-4 w-px ${isDark ? "bg-white/12" : "bg-black/10"}`} />
          <button
            type="button"
            onClick={duplicateSelectedNode}
            className={`flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium ${
              isDark ? "hover:bg-white/10" : "hover:bg-black/5"
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Duplicar</span>
          </button>
          <button
            type="button"
            onClick={deleteSelection}
            className="flex items-center gap-1 rounded-xl bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm hover:bg-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Apagar</span>
          </button>
        </div>
      )}

      {/* Barra contextual inferior estilo Photoshop (na cor do sistema Light/Dark, desativável) */}
      {contextualBarDocked &&
        selectedNodeIds.length === 1 &&
        (() => {
          const activeNode = nodes.find((n) => n.id === selectedNodeIds[0]);
          if (!activeNode) return null;
          return (
            <BoardNodeToolbar
              node={activeNode}
              isDark={isDark}
              dockMode="bottom"
              onToggleDockMode={toggleContextualBarDocked}
              onUpdate={(patch) => {
                pushHistory();
                const cleaned =
                  patch.color && activeNode.type === "sticky"
                    ? { ...patch, stickyBg: undefined, stickyBorder: undefined, stickyTextColor: undefined }
                    : patch;
                updateNode(activeNode.id, cleaned);
              }}
              onConvertToList={() => {
                pushHistory();
                const lines = (activeNode.text || "Novo item")
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean);
                updateNode(activeNode.id, {
                  type: "list",
                  listStyle: "check",
                  title: "Lista",
                  width: Math.max(240, activeNode.width),
                  height: Math.max(150, 76 + lines.length * 28),
                  listItems: lines.map((l) => ({ id: makeId("li"), text: l, done: false }))
                });
                setEditingNodeId(null);
              }}
              onDuplicate={duplicateSelectedNode}
              onDelete={deleteSelection}
            />
          );
        })()}

      {/* Painel lateral esquerdo estilo Print 1: Logo circular (Home no hover) + Cápsula escura SEM sombra com efeito líquido abrindo para o board */}
      {(() => {
        const cutoutBg = String(canvasBgStyle.backgroundColor || (isDark ? "#0e1016" : "#f7f7f5"));
        const darkBoard = isDark || settings.canvasTone === "midnight";
        const activeIconCls = darkBoard ? "text-white" : "text-[#0f1115]";
        const railBtnCls = (active: boolean) =>
          `relative z-10 flex h-10 w-full items-center justify-center transition-colors duration-200 ${
            active ? activeIconCls : "text-white/70 hover:text-white"
          }`;
        const isFormatsActive = openMenu === "formats" || tool === "list";
        const isStickyActive = tool === "sticky" || openMenu === "sticky";
        const isTextActive = tool === "text" && openMenu === "none";
        const isShapesActive = tool === "shape" || tool === "connect" || openMenu === "shapes";
        const isDrawActive = tool === "draw" || openMenu === "pen";
        const isGiphyActive = openMenu === "giphy";
        const isMoreActive = openMenu === "more" || openMenu === "settings";
        const isSelectActive =
          !isFormatsActive &&
          !isStickyActive &&
          !isTextActive &&
          !isShapesActive &&
          !isDrawActive &&
          !isGiphyActive &&
          !isMoreActive;

        const activeRailIndex = isSelectActive
          ? 0
          : isFormatsActive
            ? 1
            : isStickyActive
              ? 2
              : isTextActive
                ? 3
                : isShapesActive
                  ? 4
                  : isDrawActive
                    ? 5
                    : isGiphyActive
                      ? 6
                      : 7;

        const spawnNoteFromPad = () => {
          setStickyPadPeeling(true);
          window.setTimeout(() => setStickyPadPeeling(false), 260);
          const vp = viewportRef.current;
          const idx = stickyPadSpawnCountRef.current++;
          const cx = (containerSize.w / 2 - vp.x) / vp.zoom;
          const cy = (containerSize.h / 2 - vp.y) / vp.zoom;
          const offsetX = ((idx % 4) - 1.5) * 44;
          const offsetY = (Math.floor(idx / 4) % 3) * 36 - 40;
          const fresh: BoardNode = {
            id: makeId("sticky"),
            type: "sticky",
            stickyVariant: "classic",
            stickyBg: activeStickySwatch.bg,
            stickyBorder: activeStickySwatch.border,
            stickyTextColor: activeStickySwatch.text,
            x: snapCoord(cx - 100 + offsetX),
            y: snapCoord(cy - 100 + offsetY),
            width: 200,
            height: 200,
            text: "",
            color: "amber",
            fontFamily: "poppins",
            fontSize: "md",
            textAlign: "left"
          };
          pushHistory();
          setNodes((prev) => [...prev, fresh]);
          setSelectedNodeIds([fresh.id]);
          setSelectedEdgeId(null);
        };

        return (
          <>
          <aside
            data-board-ui="true"
            aria-label="Ferramentas do quadro"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-3.5 top-3.5 bottom-3.5 z-30 flex flex-col items-center justify-between gap-2.5"
          >
            {/* Selo circular do Miro no topo — vira ícone Home ao passar o mouse para voltar ao início */}
            <button
              type="button"
              onClick={onBackHome}
              title="Voltar para Meus Quadros"
              className={`group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 ${
                isDark
                  ? "bg-[#1b1f2b] text-white"
                  : "bg-[#0f1115] text-white"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/board-app.png"
                alt="Miro"
                className="h-6 w-6 rounded-md object-cover transition-all duration-150 group-hover:scale-75 group-hover:opacity-0"
              />
              <Home
                className="pointer-events-none absolute h-[19px] w-[19px] scale-75 opacity-0 transition-all duration-150 group-hover:scale-100 group-hover:opacity-100"
                strokeWidth={2.2}
              />
            </button>

            {/* Cápsula principal de ferramentas SEM sombra — efeito líquido deslizando entre ferramentas */}
            <div
              className={`relative flex w-[52px] flex-col items-center gap-1.5 rounded-[28px] py-3 ${
                isDark
                  ? "bg-[#161922] text-white/75"
                  : "bg-[#0f1115] text-white/75"
              }`}
            >
              {/* Recorte líquido único que desliza suavemente para a ferramenta ativa */}
              <RailActiveCutout bgColor={cutoutBg} offsetY={activeRailIndex * 46} />

              {/* 1. Cursor / Mão */}
              <button
                type="button"
                title={
                  spacePressed || tool === "hand"
                    ? "Ferramenta Mão (clique novamente para voltar ao Cursor · ou segure Espaço)"
                    : "Cursor / Selecionar (clique novamente para ativar a Mão · ou segure Espaço)"
                }
                onClick={() => {
                  setOpenMenu("none");
                  setConnecting(null);
                  if (tool === "select") setTool("hand");
                  else setTool("select");
                }}
                className={railBtnCls(isSelectActive)}
              >
                <span className="relative z-10 flex items-center justify-center pl-0.5">
                  {spacePressed || tool === "hand" ? (
                    <Hand className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="M3.5 3.2 L16.2 8.1 C12.4 9.1 9.6 11.8 8.3 15.8 Z" />
                    </svg>
                  )}
                </span>
              </button>

              {/* 2. Formatos / Modelos */}
              <div className="relative w-full">
                <button
                  type="button"
                  title="Formatos (Protótipo, Diagrama, Tabelas, Kanban, Documento, Fluxos...)"
                  onClick={() => {
                    setOpenMenu((m) => (m === "formats" ? "none" : "formats"));
                    setConnecting(null);
                  }}
                  className={railBtnCls(isFormatsActive)}
                >
                  <FilePlus2 className="relative z-10 h-[18px] w-[18px] pl-0.5" strokeWidth={1.85} />
                </button>

            {openMenu === "formats" && (
              <div
                className={`absolute left-12 -top-10 z-40 w-[236px] rounded-2xl border py-2 shadow-2xl backdrop-blur-xl ${
                  isDark
                    ? "border-white/12 bg-[#141822]/96 text-white"
                    : "border-black/[0.08] bg-white/98 text-[#18181b]"
                }`}
              >
                {FORMAT_MENU_ITEMS.map((item) => {
                  const iconMap: Record<FormatTemplateId, React.ReactNode> = {
                    prototype: <Smartphone className="h-4 w-4" strokeWidth={1.85} />,
                    diagram: <Share2 className="h-4 w-4" strokeWidth={1.85} />,
                    table: <Table2 className="h-4 w-4" strokeWidth={1.85} />,
                    timeline: <GanttChart className="h-4 w-4" strokeWidth={1.85} />,
                    kanban: <Columns3 className="h-4 w-4" strokeWidth={1.85} />,
                    matrix: <Grid2x2 className="h-4 w-4" strokeWidth={1.85} />,
                    journey: <MapIcon className="h-4 w-4" strokeWidth={1.85} />,
                    document: <FileText className="h-4 w-4" strokeWidth={1.85} />,
                    slides: <Presentation className="h-4 w-4" strokeWidth={1.85} />,
                    engage: <MousePointerClick className="h-4 w-4" strokeWidth={1.85} />,
                    talktrack: <Video className="h-4 w-4" strokeWidth={1.85} />,
                    flows: <Sparkles className="h-4 w-4" strokeWidth={1.85} />
                  };

                  return (
                    <React.Fragment key={item.id}>
                      {item.dividerBefore && (
                        <div className={`my-1.5 h-px ${isDark ? "bg-white/10" : "bg-black/[0.08]"}`} />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const vp = viewportRef.current;
                          const centerX = (containerSize.w / 2 - vp.x) / vp.zoom;
                          const centerY = (containerSize.h / 2 - vp.y) / vp.zoom;
                          const built = buildFormatTemplate(item.id, centerX, centerY);
                          pushHistory();
                          setNodes((prev) => {
                            const frames = built.nodes.filter((n) => n.type === "frame");
                            const rest = built.nodes.filter((n) => n.type !== "frame");
                            return [...frames, ...prev, ...rest];
                          });
                          if (built.edges.length > 0) {
                            setEdges((prev) => [...prev, ...built.edges]);
                          }
                          setSelectedNodeIds(built.nodes.map((n) => n.id));
                          setSelectedEdgeId(null);
                          setTool("select");
                          setOpenMenu("none");
                        }}
                        className={`flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] font-normal transition-colors ${
                          isDark ? "hover:bg-white/[0.08]" : "hover:bg-black/[0.045]"
                        }`}
                      >
                        <span style={{ color: item.color }} className="shrink-0">
                          {iconMap[item.id]}
                        </span>
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`ml-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              isDark
                                ? "bg-white/12 text-white/80"
                                : "bg-[#f1f0ec] text-[#18181b]"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Nota / Post-it (N) — Bloco no topo + Cores recentes + Dobrinha em todas as cores */}
          <div className="relative w-full">
            <button
              type="button"
              title="Notas / Post-its (N)"
              onClick={() => {
                setOpenMenu((m) => (m === "sticky" ? "none" : "sticky"));
                setConnecting(null);
              }}
              className={railBtnCls(isStickyActive)}
            >
              <StickyNote className="relative z-10 h-[18px] w-[18px] pl-0.5" strokeWidth={1.85} />
            </button>

            {openMenu === "sticky" && (
              <div
                className={`absolute left-14 -top-24 z-40 w-[166px] rounded-2xl border p-2.5 shadow-2xl ${
                  isDark
                    ? "border-white/12 bg-[#14171e] text-white"
                    : "border-black/[0.08] bg-white text-[#18181b]"
                }`}
              >
                {/* Bloco interativo no TOPO das opções */}
                <button
                  type="button"
                  onClick={() => {
                    setStickyPadOpen((v) => !v);
                    setStickyPadColorOpen(false);
                    setOpenMenu("none");
                  }}
                  style={
                    stickyPadOpen
                      ? { backgroundColor: "var(--user-accent, #0a84ff)", color: "#ffffff" }
                      : undefined
                  }
                  className={`mb-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                    stickyPadOpen
                      ? ""
                      : isDark
                        ? "bg-white/[0.1] text-white hover:bg-white/[0.16]"
                        : "bg-[#f1f0ec] text-[#141414] hover:bg-[#e7e5df]"
                  }`}
                >
                  <Copy className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>{stickyPadOpen ? "Ocultar Bloco" : "Bloco de Notas"}</span>
                </button>

                {/* Cores recentes */}
                {recentStickySwatches.length > 0 && (
                  <div className="mb-2.5">
                    <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide opacity-55">
                      Recentes
                    </div>
                    <div className="flex items-center gap-1">
                      {recentStickySwatches.slice(0, 6).map((sw) => (
                        <button
                          key={`rec-${sw.bg}`}
                          type="button"
                          title={sw.label}
                          onClick={() => {
                            pickStickySwatch(sw);
                            setTool("sticky");
                            setOpenMenu("none");
                          }}
                          style={{ backgroundColor: sw.bg, borderColor: sw.border }}
                          className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                            activeStickySwatch.bg === sw.bg ? "ring-2 ring-sky-400" : ""
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Grade 2x8 com dobrinha de Post-it em cada cor */}
                <div className="grid grid-cols-2 gap-2">
                  {STICKY_PALETTE.map((sw) => {
                    const isPicked = activeStickySwatch.bg === sw.bg;
                    return (
                      <button
                        key={sw.bg}
                        type="button"
                        title={sw.label}
                        onClick={() => {
                          pickStickySwatch(sw);
                          setTool("sticky");
                          setOpenMenu("none");
                        }}
                        style={{
                          backgroundColor: sw.bg,
                          borderColor: sw.border,
                          clipPath:
                            "polygon(0 0, 100% 0, 100% calc(100% - 11px), calc(100% - 11px) 100%, 0 100%)"
                        }}
                        className={`relative h-11 w-full rounded-[3px] border shadow-sm transition-transform hover:scale-105 ${
                          isPicked ? "ring-2 ring-sky-400 ring-offset-1 ring-offset-transparent" : ""
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0 right-0 h-[11px] w-[11px]"
                          style={{
                            background:
                              "linear-gradient(135deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.14) 50%, transparent 52%)"
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 4. Texto (T) */}
          <button
            type="button"
            title="Texto (T)"
            onClick={() => {
              setTool("text");
              setOpenMenu("none");
              setConnecting(null);
            }}
            className={railBtnCls(isTextActive)}
          >
            <Type className="relative z-10 h-[18px] w-[18px] pl-0.5" strokeWidth={1.9} />
          </button>

          {/* 5. Formas & Conectores — Popover exato do Print 2 */}
          <div className="relative w-full">
            <button
              type="button"
              title="Formas e Conectores (S / C)"
              onClick={() => {
                setOpenMenu((m) => (m === "shapes" ? "none" : "shapes"));
                setConnecting(null);
              }}
              className={railBtnCls(isShapesActive)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="relative z-10 ml-0.5"
              >
                <rect x="2.5" y="2.5" width="6" height="6" rx="1.2" />
                <circle cx="14.5" cy="5.5" r="3" />
                <path d="M5.5 11.8 L8.5 17.2 H2.5 Z" />
                <path d="M12 17 L17.2 11.8 M13.2 11.8 H17.2 V15.8" />
              </svg>
            </button>

            {openMenu === "shapes" && (
              <div
                className={`absolute left-12 -top-12 z-40 w-[212px] rounded-2xl border p-3 shadow-2xl backdrop-blur-xl ${
                  isDark
                    ? "border-white/12 bg-[#141822]/96 text-white"
                    : "border-black/[0.08] bg-white/98 text-[#18181b]"
                }`}
              >
                {/* Linha superior: 4 Conectores exatos do Print 2 */}
                <div className="grid grid-cols-4 gap-1">
                  {/* 1. Linha reta sem seta */}
                  <button
                    type="button"
                    title="Linha reta"
                    onClick={() => {
                      setActiveConnectorStyle("straight-plain");
                      setTool("connect");
                      setOpenMenu("none");
                    }}
                    className={`flex h-9 items-center justify-center rounded-xl transition-colors ${
                      tool === "connect" && activeConnectorStyle === "straight-plain"
                        ? isDark
                          ? "bg-white/[0.14] text-white"
                          : "bg-[#f1f0ec] text-[#141414]"
                        : isDark
                          ? "hover:bg-white/10"
                          : "hover:bg-black/[0.05]"
                    }`}
                  >
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                      <path d="M4 16 L16 4" />
                    </svg>
                  </button>

                  {/* 2. Seta reta */}
                  <button
                    type="button"
                    title="Seta reta"
                    onClick={() => {
                      setActiveConnectorStyle("straight");
                      setTool("connect");
                      setOpenMenu("none");
                    }}
                    className={`flex h-9 items-center justify-center rounded-xl transition-colors ${
                      tool === "connect" && activeConnectorStyle === "straight"
                        ? isDark
                          ? "bg-white/[0.14] text-white"
                          : "bg-[#f1f0ec] text-[#141414]"
                        : isDark
                          ? "hover:bg-white/10"
                          : "hover:bg-black/[0.05]"
                    }`}
                  >
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 16 L15 5" />
                      <path d="M10.5 5 H15.5 V10" fill="currentColor" />
                    </svg>
                  </button>

                  {/* 3. Seta ortogonal (cotovelo 90°) */}
                  <button
                    type="button"
                    title="Seta ortogonal (90°)"
                    onClick={() => {
                      setActiveConnectorStyle("orthogonal");
                      setTool("connect");
                      setOpenMenu("none");
                    }}
                    className={`flex h-9 items-center justify-center rounded-xl transition-colors ${
                      tool === "connect" && activeConnectorStyle === "orthogonal"
                        ? isDark
                          ? "bg-white/[0.14] text-white"
                          : "bg-[#f1f0ec] text-[#141414]"
                        : isDark
                          ? "hover:bg-white/10"
                          : "hover:bg-black/[0.05]"
                    }`}
                  >
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 15 H9 Q10 15 10 14 V6 Q10 5 11 5 H15" />
                      <path d="M13 3 L16.5 5 L13 7 Z" fill="currentColor" stroke="none" />
                    </svg>
                  </button>

                  {/* 4. Seta curva */}
                  <button
                    type="button"
                    title="Seta curva"
                    onClick={() => {
                      setActiveConnectorStyle("curved");
                      setTool("connect");
                      setOpenMenu("none");
                    }}
                    className={`flex h-9 items-center justify-center rounded-xl transition-colors ${
                      tool === "connect" && activeConnectorStyle === "curved"
                        ? isDark
                          ? "bg-white/[0.14] text-white"
                          : "bg-[#f1f0ec] text-[#141414]"
                        : isDark
                          ? "hover:bg-white/10"
                          : "hover:bg-black/[0.05]"
                    }`}
                  >
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 16 Q6 9 15 5" />
                      <path d="M10.5 4.2 L16 4.5 L14 9.5 Z" />
                    </svg>
                  </button>
                </div>

                <div className={`my-2.5 h-px ${isDark ? "bg-white/10" : "bg-black/[0.08]"}`} />

                {/* Grade 4x2: 8 formas principais do Print 2 */}
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      "square",
                      "rect",
                      "circle",
                      "diamond",
                      "star",
                      "triangle",
                      "speech",
                      "arrowRight"
                    ] as ShapeKind[]
                  ).map((sk) => {
                    const meta = SHAPE_OPTIONS.find((s) => s.id === sk);
                    return (
                      <button
                        key={sk}
                        type="button"
                        title={meta?.label || sk}
                        onClick={() => {
                          setActiveShapeKind(sk);
                          setTool("shape");
                          setOpenMenu("none");
                        }}
                        className={`flex h-10 items-center justify-center rounded-xl transition-colors ${
                          tool === "shape" && activeShapeKind === sk
                            ? isDark
                              ? "bg-white/[0.14] text-white"
                              : "bg-[#f1f0ec] text-[#141414]"
                            : isDark
                              ? "hover:bg-white/10"
                              : "hover:bg-black/[0.05]"
                        }`}
                      >
                        {SHAPE_ICONS[sk]}
                      </button>
                    );
                  })}
                </div>

                {/* Formas extras quando clicar em "Mais formas" */}
                {showMoreShapes && (
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {(["pill", "hexagon"] as ShapeKind[]).map((sk) => {
                      const meta = SHAPE_OPTIONS.find((s) => s.id === sk);
                      return (
                        <button
                          key={sk}
                          type="button"
                          title={meta?.label || sk}
                          onClick={() => {
                            setActiveShapeKind(sk);
                            setTool("shape");
                            setOpenMenu("none");
                          }}
                          className={`flex h-10 items-center justify-center rounded-xl transition-colors ${
                            tool === "shape" && activeShapeKind === sk
                              ? isDark
                                ? "bg-white/[0.14] text-white"
                                : "bg-[#f1f0ec] text-[#141414]"
                              : isDark
                                ? "hover:bg-white/10"
                                : "hover:bg-black/[0.05]"
                          }`}
                        >
                          {SHAPE_ICONS[sk]}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Botão "Mais formas" (Print 2) */}
                <button
                  type="button"
                  onClick={() => setShowMoreShapes((v) => !v)}
                  className={`mt-2.5 flex w-full items-center justify-center rounded-xl py-2 text-xs font-semibold transition-colors ${
                    isDark
                      ? "bg-white/[0.1] text-white hover:bg-white/[0.16]"
                      : "bg-[#f1f0ec] text-[#141414] hover:bg-[#e7e5df]"
                  }`}
                >
                  {showMoreShapes ? "Menos formas" : "Mais formas"}
                </button>

                <div className={`my-2.5 h-px ${isDark ? "bg-white/10" : "bg-black/[0.08]"}`} />

                {/* Botão "Criar diagrama" no rodapé do Print 2 */}
                <button
                  type="button"
                  onClick={() => {
                    const vp = viewportRef.current;
                    const centerX = (containerSize.w / 2 - vp.x) / vp.zoom;
                    const centerY = (containerSize.h / 2 - vp.y) / vp.zoom;
                    const built = buildFormatTemplate("diagram", centerX, centerY);
                    pushHistory();
                    setNodes((prev) => [...prev, ...built.nodes]);
                    if (built.edges.length > 0) {
                      setEdges((prev) => [...prev, ...built.edges]);
                    }
                    setSelectedNodeIds(built.nodes.map((n) => n.id));
                    setSelectedEdgeId(null);
                    setTool("select");
                    setOpenMenu("none");
                  }}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                    isDark ? "hover:bg-white/10" : "hover:bg-black/[0.05]"
                  }`}
                >
                  <Share2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                  <span>Criar diagrama</span>
                </button>
              </div>
            )}
          </div>

          {/* 7. Caneta / Desenho Livre (P) */}
          <div className="relative w-full">
            <button
              type="button"
              title="Caneta / Desenho livre (P)"
              onClick={() => {
                if (tool === "draw") {
                  setOpenMenu((m) => (m === "pen" ? "none" : "pen"));
                } else {
                  setTool("draw");
                  setOpenMenu("pen");
                }
                setConnecting(null);
              }}
              className={railBtnCls(isDrawActive)}
            >
              <PenTool className="relative z-10 h-[18px] w-[18px] pl-0.5" strokeWidth={1.85} />
            </button>

            {openMenu === "pen" && (
              <div
                className={`absolute left-12 top-0 w-48 rounded-2xl border p-2.5 shadow-2xl backdrop-blur-xl ${
                  isDark
                    ? "border-white/12 bg-[#141822]/96 text-white"
                    : "border-black/10 bg-white/96 text-neutral-800"
                }`}
              >
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-50">
                  Cor da caneta
                </div>
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {["#18181b", "#ef4444", "#f59e0b", "#10b981", "#0ea5e9", "#8b5cf6"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPenColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                        penColor === c
                          ? "scale-110 border-white ring-2 ring-sky-400"
                          : "border-black/20"
                      }`}
                    />
                  ))}
                </div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-50">
                  Espessura
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { w: 2, label: "Fina" },
                    { w: 4, label: "Média" },
                    { w: 7, label: "Grossa" }
                  ].map((opt) => (
                    <button
                      key={opt.w}
                      type="button"
                      onClick={() => setPenWidth(opt.w)}
                      className={`rounded-lg py-1 text-[11px] font-medium ${
                        penWidth === opt.w
                          ? "bg-sky-500 text-white"
                          : isDark
                            ? "bg-white/[0.06] hover:bg-white/12"
                            : "bg-black/[0.05] hover:bg-black/10"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {strokes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      pushHistory();
                      setStrokes([]);
                      setOpenMenu("none");
                    }}
                    className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-lg bg-rose-500/15 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Limpar desenhos</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 7b. Stickers GIPHY para colar figurinhas no board */}
          <div className="relative w-full">
            <button
              type="button"
              title="Figurinhas GIPHY"
              onClick={() => {
                setOpenMenu((m) => (m === "giphy" ? "none" : "giphy"));
                setConnecting(null);
              }}
              className={railBtnCls(isGiphyActive)}
            >
              <SmilePlus className="relative z-10 h-[18px] w-[18px] pl-0.5" strokeWidth={1.85} />
            </button>

            {openMenu === "giphy" && (
              <div
                className={`absolute bottom-0 left-14 z-40 w-[280px] rounded-2xl border p-3 shadow-2xl ${
                  isDark
                    ? "border-white/12 bg-[#14171e] text-white"
                    : "border-black/10 bg-white text-[#172b4d]"
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-bold">Figurinhas GIPHY</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu("none")}
                    className="rounded p-0.5 opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    autoFocus
                    value={giphyQuery}
                    onChange={(e) => setGiphyQuery(e.target.value)}
                    placeholder="Buscar stickers no GIPHY..."
                    className={`w-full rounded-xl border py-1.5 pl-8 pr-2.5 text-[12px] outline-none ${
                      isDark
                        ? "border-white/12 bg-[#0e1016] text-white placeholder:text-white/40"
                        : "border-black/10 bg-[#f4f5f7] text-[#172b4d] placeholder:text-black/40"
                    }`}
                  />
                </div>

                <div className="mb-2 flex flex-wrap gap-1">
                  {["", "fofo", "gato", "coração", "fogo", "estrela", "festa"].map((tag) => (
                    <button
                      key={tag || "trending"}
                      type="button"
                      onClick={() => setGiphyQuery(tag)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        giphyQuery.toLowerCase() === tag
                          ? "bg-[var(--user-accent,#0a84ff)] text-white"
                          : isDark
                            ? "bg-white/[0.07] text-white/75 hover:bg-white/15"
                            : "bg-black/[0.06] text-neutral-700 hover:bg-black/10"
                      }`}
                    >
                      {tag || "Em alta"}
                    </button>
                  ))}
                </div>

                <div className="grid max-h-[220px] grid-cols-3 gap-1.5 overflow-y-auto">
                  {giphyLoading ? (
                    <div className="col-span-3 py-8 text-center text-[11px] opacity-60">
                      Buscando no GIPHY...
                    </div>
                  ) : (
                    giphyStickers.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        title={stk.title}
                        onClick={() => {
                          const vp = viewportRef.current;
                          const cx = (containerSize.w / 2 - vp.x) / vp.zoom;
                          const cy = (containerSize.h / 2 - vp.y) / vp.zoom;
                          const stickerNode: BoardNode = {
                            id: makeId("img"),
                            type: "image",
                            x: snapCoord(cx - 75),
                            y: snapCoord(cy - 75),
                            width: 150,
                            height: 150,
                            text: "",
                            color: COLOR_ORDER[0],
                            imageUrl: stk.url,
                            imageBorder: false,
                            imageRadius: "none"
                          };
                          pushHistory();
                          setNodes((prev) => [...prev, stickerNode]);
                          setSelectedNodeIds([stickerNode.id]);
                          setSelectedEdgeId(null);
                          setTool("select");
                          setOpenMenu("none");
                        }}
                        className={`flex h-16 items-center justify-center rounded-xl p-1.5 transition-transform hover:scale-105 ${
                          isDark ? "bg-white/[0.05] hover:bg-white/[0.12]" : "bg-black/[0.04] hover:bg-black/[0.08]"
                        }`}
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

          {/* 8. Mais opções (+) — Imagem, Navegar (Mão), Personalizar Quadro */}
          <div className="relative w-full">
            <button
              type="button"
              title="Mais ferramentas (Imagem, Navegar, Personalizar Quadro)"
              onClick={() => setOpenMenu((m) => (m === "more" || m === "settings" ? "none" : "more"))}
              className={railBtnCls(isMoreActive)}
            >
              <Plus className="relative z-10 h-[19px] w-[19px] pl-0.5" strokeWidth={1.9} />
            </button>

            {openMenu === "more" && (
              <div
                className={`absolute bottom-0 left-12 w-52 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl ${
                  isDark
                    ? "border-white/12 bg-[#141822]/96 text-white"
                    : "border-black/10 bg-white/96 text-neutral-800"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu("none");
                    fileInputRef.current?.click();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium ${
                    isDark ? "hover:bg-white/10" : "hover:bg-black/[0.05]"
                  }`}
                >
                  <ImagePlus className="h-4 w-4 opacity-75" />
                  <span>Adicionar imagem</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTool("hand");
                    setOpenMenu("none");
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium ${
                    tool === "hand"
                      ? "bg-sky-500 text-white"
                      : isDark
                        ? "hover:bg-white/10"
                        : "hover:bg-black/[0.05]"
                  }`}
                >
                  <Hand className="h-4 w-4 opacity-75" />
                  <span>Navegar / Mão (H)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenMenu("settings")}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium ${
                    isDark ? "hover:bg-white/10" : "hover:bg-black/[0.05]"
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4 opacity-75" />
                  <span>Personalizar quadro</span>
                </button>
              </div>
            )}

            {openMenu === "settings" && (
              <div
                className={`absolute bottom-0 left-12 w-64 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl ${
                  isDark
                    ? "border-white/12 bg-[#141822]/96 text-white"
                    : "border-black/10 bg-white/96 text-neutral-900"
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold">Personalizar Quadro</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu("none")}
                    className="rounded-lg p-1 opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-3 text-[11px]">
                  <div className="flex items-center justify-between rounded-xl bg-black/[0.04] px-2.5 py-2 dark:bg-white/[0.05]">
                    <div>
                      <div className="font-semibold">Barra inferior (Photoshop)</div>
                      <div className="text-[10px] opacity-60">
                        {contextualBarDocked
                          ? "Opções fixadas na base da tela"
                          : "Opções flutuando perto do item"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={toggleContextualBarDocked}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors ${
                        contextualBarDocked
                          ? "bg-[var(--user-accent,#0a84ff)] text-white"
                          : isDark
                            ? "bg-white/12 text-white/75"
                            : "bg-black/10 text-neutral-700"
                      }`}
                    >
                      {contextualBarDocked ? "Ativa" : "Off"}
                    </button>
                  </div>

                  <div>
                    <div className="mb-1.5 font-medium opacity-60">Tipo de grade</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "dots", label: "Pontos" },
                          { id: "lines", label: "Linhas" },
                          { id: "none", label: "Liso" }
                        ] as Array<{ id: GridStyleId; label: string }>
                      ).map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, gridStyle: g.id }))}
                          className={`rounded-lg py-1 font-medium transition-colors ${
                            settings.gridStyle === g.id
                              ? "bg-sky-500 text-white"
                              : isDark
                                ? "bg-white/[0.06] hover:bg-white/12"
                                : "bg-black/[0.05] hover:bg-black/10"
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-medium opacity-60">Fundo do quadro</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: "auto", label: "Tema OS" },
                          { id: "warm", label: "Papel quente" },
                          { id: "slate", label: "Ardósia" },
                          { id: "midnight", label: "Meia-noite" }
                        ] as Array<{ id: CanvasToneId; label: string }>
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, canvasTone: t.id }))}
                          className={`rounded-lg py-1 font-medium transition-colors ${
                            settings.canvasTone === t.id
                              ? "bg-sky-500 text-white"
                              : isDark
                                ? "bg-white/[0.06] hover:bg-white/12"
                                : "bg-black/[0.05] hover:bg-black/10"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-medium opacity-60">Estilo das linhas</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "curved", label: "Curva" },
                          { id: "straight", label: "Reta" },
                          { id: "orthogonal", label: "90°" }
                        ] as Array<{ id: ConnectorStyleId; label: string }>
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, connectorStyle: c.id }))}
                          className={`rounded-lg py-1 font-medium transition-colors ${
                            settings.connectorStyle === c.id
                              ? "bg-sky-500 text-white"
                              : isDark
                                ? "bg-white/[0.06] hover:bg-white/12"
                                : "bg-black/[0.05] hover:bg-black/10"
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between pt-1">
                    <span className="font-medium opacity-80">Alinhar à grade (Snap)</span>
                    <input
                      type="checkbox"
                      checked={settings.snapToGrid}
                      onChange={(e) => setSettings((s) => ({ ...s, snapToGrid: e.target.checked }))}
                      className="h-4 w-4 accent-sky-500"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Cápsula inferior: Undo / Redo no mesmo estilo Print 1 (sem sombra) */}
        <div
          className={`flex w-[52px] flex-col items-center gap-1 rounded-[26px] py-2 ${
            isDark
              ? "bg-[#161922] text-white/80"
              : "bg-[#0f1115] text-white/80"
          }`}
        >
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Desfazer (Ctrl+Z)"
            className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/15 hover:text-white disabled:opacity-30"
          >
            <Undo2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Refazer (Ctrl+Shift+Z)"
            className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/15 hover:text-white disabled:opacity-30"
          >
            <Redo2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
        </div>
      </aside>

      {/* Bloco interativo de Post-it no board: clique para puxar/retirar novas notas com efeito peel + seletor de cor e recentes */}
      {stickyPadOpen && (
        <div
          data-board-ui="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="group/pad absolute bottom-6 left-[78px] z-30 select-none"
        >
          {/* Folhas empilhadas do bloco embaixo */}
          <div
            aria-hidden="true"
            style={{ backgroundColor: activeStickySwatch.bg, borderColor: activeStickySwatch.border }}
            className="absolute inset-0 translate-x-[5px] translate-y-[6px] rounded-[4px] border opacity-70"
          />
          <div
            aria-hidden="true"
            style={{ backgroundColor: activeStickySwatch.bg, borderColor: activeStickySwatch.border }}
            className="absolute inset-0 translate-x-[2.5px] translate-y-[3px] rounded-[4px] border opacity-85"
          />

          {/* Folha superior clicável com dobrinha e efeito de descolar (peel) ao clicar */}
          <button
            type="button"
            onClick={spawnNoteFromPad}
            title="Clique para destacar uma nova nota no quadro"
            style={{
              backgroundColor: activeStickySwatch.bg,
              borderColor: activeStickySwatch.border,
              color: activeStickySwatch.text,
              clipPath:
                "polygon(0 0, 100% 0, 100% calc(100% - 22px), calc(100% - 22px) 100%, 0 100%)",
              transform: stickyPadPeeling
                ? "translate(16px, -18px) rotate(-6deg) scale(1.03)"
                : "translate(0, 0) rotate(0deg) scale(1)"
            }}
            className="relative flex h-[116px] w-[116px] cursor-pointer flex-col items-center justify-center rounded-[4px] border p-3 text-center shadow-[0_10px_24px_rgba(0,0,0,0.18)] transition-transform duration-200 ease-out hover:-translate-y-1 hover:-rotate-1 active:scale-95"
          >
            <Plus className="mb-1 h-5 w-5 opacity-55" />
            <span className="text-[11px] font-semibold leading-tight opacity-75">
              Puxar nota
            </span>
            {/* Dobrinha inferior direita do Post-it */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 right-0 h-[22px] w-[22px]"
              style={{
                background:
                  "linear-gradient(135deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.12) 48%, transparent 50%)",
                borderTopLeftRadius: "4px",
                boxShadow: "-2px -2px 5px rgba(0,0,0,0.14)"
              }}
            />
          </button>

          {/* Controles discretos no topo do bloco: Trocar cor + Fechar */}
          <div className="absolute -right-2 -top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover/pad:opacity-100">
            <button
              type="button"
              onClick={() => setStickyPadColorOpen((v) => !v)}
              title="Mudar cor do bloco"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f1115] text-white shadow-md hover:scale-105"
            >
              <Palette className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStickyPadOpen(false);
                setStickyPadColorOpen(false);
              }}
              title="Fechar bloco"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f1115] text-white shadow-md hover:bg-rose-600"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          {/* Seletor rápido de cor do bloco (com Cores recentes + paleta completa) */}
          {stickyPadColorOpen && (
            <div
              className={`absolute bottom-[126px] left-0 z-40 w-[200px] rounded-2xl border p-2.5 shadow-2xl ${
                isDark
                  ? "border-white/12 bg-[#14171e] text-white"
                  : "border-black/10 bg-white text-[#172b4d]"
              }`}
            >
              {recentStickySwatches.length > 0 && (
                <div className="mb-2">
                  <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide opacity-55">
                    Cores recentes
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentStickySwatches.map((sw) => (
                      <button
                        key={`pad-rec-${sw.bg}`}
                        type="button"
                        title={sw.label}
                        onClick={() => {
                          pickStickySwatch(sw);
                          setStickyPadColorOpen(false);
                        }}
                        style={{ backgroundColor: sw.bg, borderColor: sw.border }}
                        className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                          activeStickySwatch.bg === sw.bg ? "ring-2 ring-sky-400" : ""
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide opacity-55">
                Cor do bloco
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {STICKY_PALETTE.map((sw) => (
                  <button
                    key={`pad-col-${sw.bg}`}
                    type="button"
                    title={sw.label}
                    onClick={() => {
                      pickStickySwatch(sw);
                      setStickyPadColorOpen(false);
                    }}
                    style={{
                      backgroundColor: sw.bg,
                      borderColor: sw.border,
                      clipPath:
                        "polygon(0 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%)"
                    }}
                    className={`h-7 w-full rounded-[3px] border transition-transform hover:scale-105 ${
                      activeStickySwatch.bg === sw.bg ? "ring-2 ring-sky-400" : ""
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
          </>
        );
      })()}

      {/* Minimapa interativo no canto inferior esquerdo */}
      <BoardMinimap
        nodes={nodes}
        viewport={viewport}
        containerSize={containerSize}
        isDark={isDark}
        onJumpToWorld={(wx, wy) => {
          setViewport((vp) => ({
            ...vp,
            x: containerSize.w / 2 - wx * vp.zoom,
            y: containerSize.h / 2 - wy * vp.zoom
          }));
        }}
      />

      {/* Pill de Zoom + Enquadrar no canto inferior direito */}
      <div
        data-board-ui="true"
        onPointerDown={(e) => e.stopPropagation()}
        className={`absolute bottom-3.5 right-3.5 z-30 flex items-center gap-1 rounded-2xl border px-1.5 py-1 shadow-lg backdrop-blur-xl ${
          isDark
            ? "border-white/10 bg-[#141720]/90 text-white/85"
            : "border-black/10 bg-white/90 text-neutral-800"
        }`}
      >
        <button
          type="button"
          onClick={() => zoomBy(1 / 1.18)}
          title="Diminuir zoom"
          className={`rounded-xl p-1.5 transition-colors ${
            isDark ? "hover:bg-white/10" : "hover:bg-black/5"
          }`}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setViewport((vp) => ({ ...vp, zoom: 1 }))}
          title="Resetar zoom para 100%"
          className={`min-w-[46px] rounded-xl px-1.5 py-1 text-center text-[11px] font-semibold tabular-nums transition-colors ${
            isDark ? "hover:bg-white/10" : "hover:bg-black/5"
          }`}
        >
          {Math.round(viewport.zoom * 100)}%
        </button>

        <button
          type="button"
          onClick={() => zoomBy(1.18)}
          title="Aumentar zoom"
          className={`rounded-xl p-1.5 transition-colors ${
            isDark ? "hover:bg-white/10" : "hover:bg-black/5"
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <span className={`mx-0.5 h-4 w-px ${isDark ? "bg-white/12" : "bg-black/10"}`} />

        <button
          type="button"
          onClick={toggleBoardFullscreen}
          onDoubleClick={fitToScreen}
          title={
            isBoardFullscreen
              ? "Sair da tela cheia do Miro (Esc)"
              : "Tela cheia do Miro com todas as ferramentas"
          }
          className={`rounded-xl p-1.5 transition-colors ${
            isBoardFullscreen
              ? "bg-[var(--user-accent,#0a84ff)] text-white"
              : isDark
                ? "hover:bg-white/10"
                : "hover:bg-black/5"
          }`}
        >
          {isBoardFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}

function buildInitialBoards(state: BoardPersistedState): SavedBoard[] {
  // Se `state.boards` já existe como array (mesmo vazio []), respeita exatamente o que foi salvo!
  if (Array.isArray(state.boards)) {
    return state.boards;
  }
  const now = Date.now();
  const hasLegacy = Array.isArray(state.nodes) && state.nodes.length > 0;
  return [
    {
      id: "board-inicial",
      name: state.documentTitle && state.documentTitle !== "Quadro Infinito"
        ? state.documentTitle
        : "Espaço de Ideias",
      tag: { color: "#fbbf24", label: "Ideias" },
      nodes: hasLegacy ? state.nodes! : INITIAL_NODES,
      edges: hasLegacy && Array.isArray(state.edges) ? state.edges : INITIAL_EDGES,
      strokes: Array.isArray(state.strokes) ? state.strokes : [],
      viewport:
        state.viewport && typeof state.viewport.zoom === "number"
          ? state.viewport
          : { x: 40, y: 20, zoom: 1 },
      settings: { ...DEFAULT_BOARD_SETTINGS, ...(state.settings || {}) },
      createdAt: now,
      updatedAt: now
    }
  ];
}

export function App1({
  state,
  setState,
  theme = "light",
  userProfile
}: AppRuntimeContext<BoardPersistedState>) {
  const [boards, setBoards] = useState<SavedBoard[]>(() => buildInitialBoards(state));
  const [activeBoardId, setActiveBoardId] = useState<string | null>(() =>
    typeof state.activeBoardId === "string" ? state.activeBoardId : null
  );

  // Sincroniza quando o estado persistido hidratar (inclusive quando `boards` for [] após excluir todos)
  const hydratedBoardsRef = useRef(Array.isArray(state.boards));
  useEffect(() => {
    if (!hydratedBoardsRef.current && Array.isArray(state.boards)) {
      hydratedBoardsRef.current = true;
      setBoards(state.boards);
      if (state.activeBoardId !== undefined) {
        setActiveBoardId(state.activeBoardId ?? null);
      }
    }
  }, [state.boards, state.activeBoardId]);

  useEffect(() => {
    if (typeof state.activeBoardId === "string" && state.activeBoardId !== activeBoardId) {
      if (boards.some((b) => b.id === state.activeBoardId)) {
        setActiveBoardId(state.activeBoardId);
      }
    }
  }, [state.activeBoardId, activeBoardId, boards]);

  const activeBoard = useMemo(
    () => (activeBoardId ? boards.find((b) => b.id === activeBoardId) || null : null),
    [activeBoardId, boards]
  );

  const persistAll = useCallback(
    (nextBoards: SavedBoard[], nextActiveId: string | null) => {
      const active = nextActiveId ? nextBoards.find((b) => b.id === nextActiveId) : null;
      setState({
        boards: nextBoards,
        activeBoardId: nextActiveId,
        documentTitle: active ? active.name : "Meus Quadros",
        nodes: undefined,
        edges: undefined,
        strokes: undefined
      });
    },
    [setState]
  );

  const handleOpenBoard = useCallback(
    (boardId: string) => {
      setActiveBoardId(boardId);
      persistAll(boards, boardId);
    },
    [boards, persistAll]
  );

  const handleCreateBoard = useCallback(
    (name: string, tag: BoardTag | null) => {
      const now = Date.now();
      const fresh: SavedBoard = {
        id: makeId("board"),
        name,
        tag,
        nodes: [],
        edges: [],
        strokes: [],
        viewport: { x: 60, y: 40, zoom: 1 },
        settings: { ...DEFAULT_BOARD_SETTINGS },
        createdAt: now,
        updatedAt: now
      };
      const nextBoards = [fresh, ...boards];
      setBoards(nextBoards);
      setActiveBoardId(fresh.id);
      persistAll(nextBoards, fresh.id);
    },
    [boards, persistAll]
  );

  const handleDuplicateBoard = useCallback(
    (boardId: string) => {
      const orig = boards.find((b) => b.id === boardId);
      if (!orig) return;
      const now = Date.now();
      const copy: SavedBoard = {
        ...orig,
        id: makeId("board"),
        name: `${orig.name} (cópia)`,
        createdAt: now,
        updatedAt: now
      };
      const nextBoards = [copy, ...boards];
      setBoards(nextBoards);
      persistAll(nextBoards, activeBoardId);
    },
    [activeBoardId, boards, persistAll]
  );

  const handleDeleteBoard = useCallback(
    (boardId: string) => {
      const nextBoards = boards.filter((b) => b.id !== boardId);
      const nextActive = activeBoardId === boardId ? null : activeBoardId;
      setBoards(nextBoards);
      setActiveBoardId(nextActive);
      persistAll(nextBoards, nextActive);
    },
    [activeBoardId, boards, persistAll]
  );

  const handleChangeBoard = useCallback(
    (updated: SavedBoard) => {
      setBoards((prev) => {
        const nextBoards = prev.map((b) => (b.id === updated.id ? updated : b));
        persistAll(nextBoards, updated.id);
        return nextBoards;
      });
    },
    [persistAll]
  );

  const handleBackHome = useCallback(() => {
    setActiveBoardId(null);
    persistAll(boards, null);
  }, [boards, persistAll]);

  if (!activeBoard) {
    return (
      <BoardHomeView
        boards={boards}
        isDark={theme === "dark"}
        onOpenBoard={handleOpenBoard}
        onCreateBoard={handleCreateBoard}
        onDuplicateBoard={handleDuplicateBoard}
        onDeleteBoard={handleDeleteBoard}
      />
    );
  }

  return (
    <BoardCanvasEditor
      key={activeBoard.id}
      board={activeBoard}
      theme={theme}
      userProfile={userProfile}
      onChangeBoard={handleChangeBoard}
      onBackHome={handleBackHome}
    />
  );
}
