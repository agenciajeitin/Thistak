export type BoardTool =
  | "select"
  | "hand"
  | "sticky"
  | "shape"
  | "text"
  | "list"
  | "frame"
  | "connect"
  | "draw";

export interface BoardStroke {
  id: string;
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

export type BoardNodeType = "sticky" | "box" | "shape" | "text" | "list" | "image" | "frame";

export type ShapeKind =
  | "square"
  | "rect"
  | "pill"
  | "circle"
  | "diamond"
  | "star"
  | "triangle"
  | "speech"
  | "arrowRight"
  | "hexagon";

export type ShapeFillStyle = "solid" | "outline";

export type StickyVariant = "classic" | "wide" | "minimal";

export type ListStyle = "check" | "bullet" | "number";

export type AnchorSide = "top" | "right" | "bottom" | "left";

export type NodeColorId =
  | "amber"
  | "sky"
  | "emerald"
  | "rose"
  | "violet"
  | "orange"
  | "teal"
  | "neutral";

export type FontFamilyId =
  | "poppins"
  | "montserrat"
  | "jakarta"
  | "playfair"
  | "mono"
  | "caveat";

export type FontSizeId = "sm" | "md" | "lg" | "xl";

export type TextAlignId = "left" | "center" | "right";

export type ImageRadiusId = "none" | "md" | "full";

export type GridStyleId = "dots" | "lines" | "none";

export type CanvasToneId = "auto" | "warm" | "slate" | "midnight";

export type ConnectorStyleId = "curved" | "straight" | "orthogonal" | "straight-plain";

export interface BoardListItem {
  id: string;
  text: string;
  done?: boolean;
}

export interface BoardNode {
  id: string;
  type: BoardNodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  title?: string;
  text: string;
  color: NodeColorId;
  // Tipografia
  fontFamily?: FontFamilyId;
  fontSize?: FontSizeId;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textAlign?: TextAlignId;
  // Formas
  shapeKind?: ShapeKind;
  shapeStyle?: ShapeFillStyle;
  // Post-it
  stickyVariant?: StickyVariant;
  stickyBg?: string;
  stickyBorder?: string;
  stickyTextColor?: string;
  // Lista
  listStyle?: ListStyle;
  listItems?: BoardListItem[];
  // Imagem
  imageUrl?: string;
  imageRadius?: ImageRadiusId;
  showCaption?: boolean;
  caption?: string;
  imageBorder?: boolean;
}

export interface BoardEdge {
  id: string;
  fromNodeId: string;
  fromSide: AnchorSide;
  toNodeId: string;
  toSide: AnchorSide;
  label?: string;
  style?: ConnectorStyleId;
}

export interface BoardViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface BoardSettings {
  gridStyle: GridStyleId;
  canvasTone: CanvasToneId;
  connectorStyle: ConnectorStyleId;
  snapToGrid: boolean;
}

export interface BoardTag {
  color: string;
  label: string;
}

export interface SavedBoard {
  id: string;
  name: string;
  tag?: BoardTag | null;
  nodes: BoardNode[];
  edges: BoardEdge[];
  strokes?: BoardStroke[];
  viewport: BoardViewport;
  settings: BoardSettings;
  createdAt: number;
  updatedAt: number;
}

export interface BoardPersistedState extends Record<string, unknown> {
  documentTitle?: string;
  activeBoardId?: string | null;
  boards?: SavedBoard[];
  // Campos legados mantidos para migração automática sem perda de dados
  nodes?: BoardNode[];
  edges?: BoardEdge[];
  strokes?: BoardStroke[];
  viewport?: BoardViewport;
  settings?: BoardSettings;
}

export const BOARD_TAG_PRESETS: Array<{ color: string; defaultLabel: string }> = [
  { color: "#38bdf8", defaultLabel: "Trabalho" },
  { color: "#fbbf24", defaultLabel: "Ideias" },
  { color: "#34d399", defaultLabel: "Projeto" },
  { color: "#a78bfa", defaultLabel: "Design" },
  { color: "#fb7185", defaultLabel: "Urgente" },
  { color: "#fb923c", defaultLabel: "Pessoal" },
  { color: "#2dd4bf", defaultLabel: "Estudo" }
];

export interface RemotePeer {
  clientId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  visible: boolean;
}

export const DEFAULT_BOARD_SETTINGS: BoardSettings = {
  gridStyle: "dots",
  canvasTone: "auto",
  connectorStyle: "curved",
  snapToGrid: false
};

export const FONT_OPTIONS: Array<{ id: FontFamilyId; label: string; cssVar: string }> = [
  { id: "poppins", label: "Poppins", cssVar: "var(--font-poppins), sans-serif" },
  { id: "montserrat", label: "Montserrat", cssVar: "var(--font-montserrat), sans-serif" },
  { id: "jakarta", label: "Jakarta", cssVar: "var(--font-jakarta), sans-serif" },
  { id: "playfair", label: "Playfair", cssVar: "var(--font-playfair), Georgia, serif" },
  { id: "mono", label: "Mono", cssVar: "var(--font-mono), monospace" },
  { id: "caveat", label: "Manuscrita", cssVar: "var(--font-caveat), cursive" }
];

export function getFontCss(id?: FontFamilyId): string {
  const found = FONT_OPTIONS.find((f) => f.id === id);
  return found ? found.cssVar : "var(--font-poppins), sans-serif";
}

export const NODE_COLORS: Record<
  NodeColorId,
  {
    label: string;
    swatch: string;
    fillLight: string;
    fillDark: string;
    stickyLight: string;
    stickyDark: string;
    boxLight: string;
    boxDark: string;
    accent: string;
    textLight: string;
    textDark: string;
  }
> = {
  amber: {
    label: "Amarelo",
    swatch: "#fbbf24",
    fillLight: "#fef3c7",
    fillDark: "#3b2f13",
    stickyLight: "bg-[#fef3c7] border-[#f59e0b]/40 text-[#451a03]",
    stickyDark: "bg-[#3b2f13] border-[#fbbf24]/35 text-[#fef3c7]",
    boxLight: "bg-white border-[#f59e0b]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#fbbf24]/45 text-white",
    accent: "#f59e0b",
    textLight: "text-[#92400e]",
    textDark: "text-[#fcd34d]"
  },
  orange: {
    label: "Laranja",
    swatch: "#fb923c",
    fillLight: "#ffedd5",
    fillDark: "#3c1f10",
    stickyLight: "bg-[#ffedd5] border-[#f97316]/40 text-[#431407]",
    stickyDark: "bg-[#3c1f10] border-[#fb923c]/35 text-[#ffedd5]",
    boxLight: "bg-white border-[#f97316]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#fb923c]/45 text-white",
    accent: "#f97316",
    textLight: "text-[#c2410c]",
    textDark: "text-[#fdba74]"
  },
  rose: {
    label: "Rosa",
    swatch: "#fb7185",
    fillLight: "#ffe4e6",
    fillDark: "#38141e",
    stickyLight: "bg-[#ffe4e6] border-[#f43f5e]/40 text-[#4c0519]",
    stickyDark: "bg-[#38141e] border-[#fb7185]/35 text-[#ffe4e6]",
    boxLight: "bg-white border-[#f43f5e]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#fb7185]/45 text-white",
    accent: "#f43f5e",
    textLight: "text-[#be123c]",
    textDark: "text-[#fda4af]"
  },
  violet: {
    label: "Roxo",
    swatch: "#a78bfa",
    fillLight: "#ede9fe",
    fillDark: "#23193b",
    stickyLight: "bg-[#ede9fe] border-[#8b5cf6]/40 text-[#2e1065]",
    stickyDark: "bg-[#23193b] border-[#a78bfa]/35 text-[#ede9fe]",
    boxLight: "bg-white border-[#8b5cf6]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#a78bfa]/45 text-white",
    accent: "#8b5cf6",
    textLight: "text-[#6d28d9]",
    textDark: "text-[#c4b5fd]"
  },
  sky: {
    label: "Azul",
    swatch: "#38bdf8",
    fillLight: "#e0f2fe",
    fillDark: "#102b3d",
    stickyLight: "bg-[#e0f2fe] border-[#0ea5e9]/40 text-[#082f49]",
    stickyDark: "bg-[#102b3d] border-[#38bdf8]/35 text-[#e0f2fe]",
    boxLight: "bg-white border-[#0ea5e9]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#38bdf8]/45 text-white",
    accent: "#0ea5e9",
    textLight: "text-[#0369a1]",
    textDark: "text-[#7dd3fc]"
  },
  teal: {
    label: "Turquesa",
    swatch: "#2dd4bf",
    fillLight: "#ccfbf1",
    fillDark: "#0f2e2c",
    stickyLight: "bg-[#ccfbf1] border-[#14b8a6]/40 text-[#134e4a]",
    stickyDark: "bg-[#0f2e2c] border-[#2dd4bf]/35 text-[#ccfbf1]",
    boxLight: "bg-white border-[#14b8a6]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#2dd4bf]/45 text-white",
    accent: "#14b8a6",
    textLight: "text-[#0f766e]",
    textDark: "text-[#5eead4]"
  },
  emerald: {
    label: "Verde",
    swatch: "#34d399",
    fillLight: "#d1fae5",
    fillDark: "#0e2e24",
    stickyLight: "bg-[#d1fae5] border-[#10b981]/40 text-[#064e3b]",
    stickyDark: "bg-[#0e2e24] border-[#34d399]/35 text-[#d1fae5]",
    boxLight: "bg-white border-[#10b981]/50 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-[#34d399]/45 text-white",
    accent: "#10b981",
    textLight: "text-[#047857]",
    textDark: "text-[#6ee7b7]"
  },
  neutral: {
    label: "Neutro",
    swatch: "#94a3b8",
    fillLight: "#f1f5f9",
    fillDark: "#1e222b",
    stickyLight: "bg-[#f3f4f6] border-black/15 text-neutral-900",
    stickyDark: "bg-[#20242d] border-white/15 text-white",
    boxLight: "bg-white border-black/15 text-neutral-900",
    boxDark: "bg-[#1a1d24] border-white/15 text-white",
    accent: "#64748b",
    textLight: "text-neutral-900",
    textDark: "text-white/95"
  }
};

export const COLOR_ORDER: NodeColorId[] = [
  "amber",
  "orange",
  "rose",
  "violet",
  "sky",
  "teal",
  "emerald",
  "neutral"
];

export interface StickyColorSwatch {
  bg: string;
  border: string;
  text: string;
  label: string;
}

/** Exatamente as 16 cores do Print 1 (2 colunas × 8 linhas) */
export const STICKY_PALETTE: StickyColorSwatch[] = [
  { bg: "#fff999", border: "#b89f2d", text: "#262109", label: "Amarelo claro" },
  { bg: "#fde047", border: "#b48a10", text: "#261f04", label: "Amarelo ouro" },
  { bg: "#ff9f5a", border: "#c7611c", text: "#2b1204", label: "Laranja" },
  { bg: "#ff8080", border: "#c94444", text: "#2d0707", label: "Coral" },
  { bg: "#ffcce7", border: "#c974a4", text: "#300d21", label: "Rosa claro" },
  { bg: "#f472d0", border: "#b53693", text: "#290720", label: "Magenta" },
  { bg: "#a6c8ff", border: "#5582cc", text: "#091b38", label: "Azul lavanda" },
  { bg: "#b39ddb", border: "#6d56a8", text: "#1a0f33", label: "Lilás" },
  { bg: "#80e5ff", border: "#2a9ec2", text: "#052630", label: "Ciano" },
  { bg: "#7aa7f7", border: "#3d6ec4", text: "#071836", label: "Azul celeste" },
  { bg: "#6ee7d8", border: "#1da393", text: "#042924", label: "Turquesa" },
  { bg: "#52d669", border: "#1f9434", text: "#06290d", label: "Verde" },
  { bg: "#c9eb92", border: "#7ca33b", text: "#182607", label: "Limão claro" },
  { bg: "#a6db58", border: "#669422", text: "#142404", label: "Limão" },
  { bg: "#f3f4f6", border: "#b8bcc4", text: "#18181b", label: "Branco" },
  { bg: "#141414", border: "#323236", text: "#f4f4f5", label: "Preto" }
];

export const SHAPE_OPTIONS: Array<{ id: ShapeKind; label: string }> = [
  { id: "square", label: "Quadrado" },
  { id: "rect", label: "Retângulo arredondado" },
  { id: "circle", label: "Círculo" },
  { id: "diamond", label: "Losango" },
  { id: "star", label: "Estrela" },
  { id: "triangle", label: "Triângulo" },
  { id: "speech", label: "Balão de fala" },
  { id: "arrowRight", label: "Seta direita" },
  { id: "pill", label: "Pílula" },
  { id: "hexagon", label: "Hexágono" }
];

export const INITIAL_NODES: BoardNode[] = [
  {
    id: "n-welcome",
    type: "text",
    x: 110,
    y: 56,
    width: 340,
    height: 52,
    text: "Espaço de Ideias",
    color: "neutral",
    fontFamily: "poppins",
    fontSize: "xl",
    bold: true
  },
  {
    id: "n-shape-1",
    type: "shape",
    shapeKind: "rect",
    shapeStyle: "solid",
    x: 110,
    y: 150,
    width: 240,
    height: 128,
    title: "Ideia Principal",
    text: "Clique duas vezes para editar. Arraste das bolinhas para linkar.",
    color: "sky",
    fontFamily: "poppins",
    fontSize: "sm"
  },
  {
    id: "n-list-1",
    type: "list",
    listStyle: "check",
    x: 440,
    y: 140,
    width: 248,
    height: 175,
    title: "Checklist do Projeto",
    text: "",
    color: "emerald",
    fontFamily: "poppins",
    fontSize: "sm",
    listItems: [
      { id: "li-1", text: "Definir fluxo principal", done: true },
      { id: "li-2", text: "Colar referências (Ctrl+V)", done: false },
      { id: "li-3", text: "Conectar próximos passos", done: false }
    ]
  },
  {
    id: "n-sticky-1",
    type: "sticky",
    stickyVariant: "classic",
    x: 440,
    y: 356,
    width: 215,
    height: 145,
    text: "Nota rápida\n\nSegure Espaço ou botão direito para navegar pelo quadro.",
    color: "amber",
    fontFamily: "caveat",
    fontSize: "md"
  }
];

export const INITIAL_EDGES: BoardEdge[] = [
  {
    id: "e-1",
    fromNodeId: "n-shape-1",
    fromSide: "right",
    toNodeId: "n-list-1",
    toSide: "left",
    label: "etapas"
  },
  {
    id: "e-2",
    fromNodeId: "n-shape-1",
    fromSide: "bottom",
    toNodeId: "n-sticky-1",
    toSide: "left"
  }
];

export function getAnchorPoint(node: BoardNode, side: AnchorSide): { x: number; y: number } {
  switch (side) {
    case "top":
      return { x: node.x + node.width / 2, y: node.y };
    case "right":
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    case "bottom":
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case "left":
      return { x: node.x, y: node.y + node.height / 2 };
  }
}

export function getSideVector(side: AnchorSide): { dx: number; dy: number } {
  switch (side) {
    case "top":
      return { dx: 0, dy: -1 };
    case "right":
      return { dx: 1, dy: 0 };
    case "bottom":
      return { dx: 0, dy: 1 };
    case "left":
      return { dx: -1, dy: 0 };
  }
}

export function buildConnectorPath(
  from: { x: number; y: number },
  fromSide: AnchorSide,
  to: { x: number; y: number },
  toSide: AnchorSide,
  style: ConnectorStyleId = "curved"
): { path: string; midX: number; midY: number } {
  if (style === "straight" || style === "straight-plain") {
    return {
      path: `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} L ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
      midX: (from.x + to.x) / 2,
      midY: (from.y + to.y) / 2
    };
  }

  if (style === "orthogonal") {
    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2;
    const isHoriz = fromSide === "left" || fromSide === "right";
    const path = isHoriz
      ? `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} L ${midX.toFixed(1)} ${from.y.toFixed(1)} L ${midX.toFixed(1)} ${to.y.toFixed(1)} L ${to.x.toFixed(1)} ${to.y.toFixed(1)}`
      : `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} L ${from.x.toFixed(1)} ${midY.toFixed(1)} L ${to.x.toFixed(1)} ${midY.toFixed(1)} L ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
    return { path, midX, midY };
  }

  // Curva cúbica de Bézier suave (padrão Miro)
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const offset = Math.max(44, Math.min(180, dist * 0.42));
  const fv = getSideVector(fromSide);
  const tv = getSideVector(toSide);

  const c1x = from.x + fv.dx * offset;
  const c1y = from.y + fv.dy * offset;
  const c2x = to.x + tv.dx * offset;
  const c2y = to.y + tv.dy * offset;

  const midX = 0.125 * from.x + 0.375 * c1x + 0.375 * c2x + 0.125 * to.x;
  const midY = 0.125 * from.y + 0.375 * c1y + 0.375 * c2y + 0.125 * to.y;

  const path = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
  return { path, midX, midY };
}

export function pickNearestAnchorSide(
  node: BoardNode,
  point: { x: number; y: number }
): AnchorSide {
  const sides: AnchorSide[] = ["top", "right", "bottom", "left"];
  let best: AnchorSide = "left";
  let bestDist = Infinity;
  for (const s of sides) {
    const p = getAnchorPoint(node, s);
    const d = Math.hypot(p.x - point.x, p.y - point.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Detecta se um texto colado é uma lista (linhas começando com -, *, •, 1., [ ]) */
export function parsePastedList(raw: string): { isList: boolean; style: ListStyle; items: BoardListItem[] } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { isList: false, style: "bullet", items: [] };

  const checkRe = /^([-*•]\s*)?\[([ xX])\]\s+(.+)$/;
  const bulletRe = /^[-*•]\s+(.+)$/;
  const numRe = /^\d+[.)]\s+(.+)$/;

  let checkMatches = 0;
  let bulletMatches = 0;
  let numMatches = 0;

  for (const l of lines) {
    if (checkRe.test(l)) checkMatches++;
    else if (bulletRe.test(l)) bulletMatches++;
    else if (numRe.test(l)) numMatches++;
  }

  const totalMatches = checkMatches + bulletMatches + numMatches;
  if (totalMatches < Math.ceil(lines.length * 0.6)) {
    return { isList: false, style: "bullet", items: [] };
  }

  const style: ListStyle =
    checkMatches >= bulletMatches && checkMatches >= numMatches
      ? "check"
      : numMatches > bulletMatches
        ? "number"
        : "bullet";

  const items: BoardListItem[] = lines.map((l) => {
    const cm = l.match(checkRe);
    if (cm) return { id: makeId("li"), text: cm[3].trim(), done: cm[2].toLowerCase() === "x" };
    const bm = l.match(bulletRe);
    if (bm) return { id: makeId("li"), text: bm[1].trim(), done: false };
    const nm = l.match(numRe);
    if (nm) return { id: makeId("li"), text: nm[1].trim(), done: false };
    return { id: makeId("li"), text: l, done: false };
  });

  return { isList: true, style, items };
}
