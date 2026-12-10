"use client";

import type { CSSProperties } from "react";

export interface TrelloLabel {
  id: string;
  name: string;
  color: string;
  textColor: string;
}

export interface TrelloChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TrelloChecklist {
  id: string;
  title: string;
  items: TrelloChecklistItem[];
}

export interface TrelloComment {
  id: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: number;
}

export interface TrelloMember {
  id: string;
  name: string;
  initials: string;
  color: string;
  avatarDataUrl?: string;
  isOnline?: boolean;
  clientId?: string;
}

export interface TrelloCard {
  id: string;
  title: string;
  description: string;
  labelIds: string[];
  memberIds: string[];
  dueDate: string | null; // YYYY-MM-DD
  dueComplete: boolean;
  coverColor: string | null;
  coverSize: "normal" | "full";
  checklists: TrelloChecklist[];
  comments: TrelloComment[];
  completed?: boolean;
  createdAt: number;
}

export interface TrelloList {
  id: string;
  title: string;
  color: string | null;
  cards: TrelloCard[];
}

export interface TrelloMemberSnapshot {
  name: string;
  color: string;
  avatarDataUrl?: string;
}

export interface TrelloBoard {
  id: string;
  title: string;
  starred: boolean;
  backgroundId: string;
  lists: TrelloList[];
  labels: TrelloLabel[];
  updatedAt: number;
  /** ID persistente de quem criou o quadro */
  createdById?: string;
  createdByName?: string;
  /** IDs persistentes das pessoas que fazem parte deste quadro */
  memberIds?: string[];
  /** Snapshot do último perfil conhecido de cada membro (fallback quando offline) */
  memberSnapshots?: Record<string, TrelloMemberSnapshot>;
}

export interface TrelloAppState extends Record<string, unknown> {
  boards: TrelloBoard[];
  activeBoardId: string;
  /** "home" exibe a página inicial de quadros; "board" exibe o quadro ativo */
  viewMode?: "home" | "board";
  expandLabels: boolean;
  sidebarOpen?: boolean;
}

export interface TrelloBackgroundOption {
  id: string;
  label: string;
  type: "gradient" | "solid" | "photo";
  tone: "light" | "dark" | "system";
  value: string;
  preview: string;
}

export const TRELLO_BACKGROUNDS: TrelloBackgroundOption[] = [
  // Sistema
  {
    id: "trello-system",
    label: "Sistema (Claro/Escuro)",
    type: "solid",
    tone: "system",
    value: "system",
    preview: "linear-gradient(135deg, #f4f5f7 50%, #12141a 50%)"
  },
  // Cores Sólidas Claras / Pastéis (texto escuro automático)
  {
    id: "solid-snow",
    label: "Neve",
    type: "solid",
    tone: "light",
    value: "#f4f5f7",
    preview: "#f4f5f7"
  },
  {
    id: "solid-sand",
    label: "Areia",
    type: "solid",
    tone: "light",
    value: "#f3ede2",
    preview: "#f3ede2"
  },
  {
    id: "solid-sky",
    label: "Céu Suave",
    type: "solid",
    tone: "light",
    value: "#dbeafe",
    preview: "#dbeafe"
  },
  {
    id: "solid-mint",
    label: "Menta Suave",
    type: "solid",
    tone: "light",
    value: "#dcfce7",
    preview: "#dcfce7"
  },
  {
    id: "solid-lavender",
    label: "Lavanda",
    type: "solid",
    tone: "light",
    value: "#ede9fe",
    preview: "#ede9fe"
  },
  {
    id: "solid-peach",
    label: "Pêssego",
    type: "solid",
    tone: "light",
    value: "#ffedd5",
    preview: "#ffedd5"
  },
  // Cores Sólidas Intensas / Escuras (texto claro automático)
  {
    id: "solid-blue",
    label: "Azul Clássico",
    type: "solid",
    tone: "dark",
    value: "#0079bf",
    preview: "#0079bf"
  },
  {
    id: "solid-indigo",
    label: "Índigo",
    type: "solid",
    tone: "dark",
    value: "#3b4cca",
    preview: "#3b4cca"
  },
  {
    id: "solid-emerald",
    label: "Verde Mata",
    type: "solid",
    tone: "dark",
    value: "#1f845a",
    preview: "#1f845a"
  },
  {
    id: "solid-terracotta",
    label: "Terracota",
    type: "solid",
    tone: "dark",
    value: "#c94a38",
    preview: "#c94a38"
  },
  {
    id: "solid-plum",
    label: "Ameixa",
    type: "solid",
    tone: "dark",
    value: "#7e3af2",
    preview: "#7e3af2"
  },
  {
    id: "solid-charcoal",
    label: "Carvão",
    type: "solid",
    tone: "dark",
    value: "#1d2125",
    preview: "#1d2125"
  },
  // Degradês Vibrantes & Escuros
  {
    id: "trello-blue",
    label: "Azul Trello",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #0079bf 0%, #026aa7 55%, #055a8c 100%)",
    preview: "linear-gradient(135deg, #0079bf 0%, #055a8c 100%)"
  },
  {
    id: "trello-ocean",
    label: "Oceano",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #0c66e4 0%, #1d7afc 45%, #2898bd 100%)",
    preview: "linear-gradient(135deg, #0c66e4 0%, #2898bd 100%)"
  },
  {
    id: "trello-midnight",
    label: "Meia-Noite",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%)",
    preview: "linear-gradient(135deg, #1e1b4b 0%, #4338ca 100%)"
  },
  {
    id: "trello-aurora",
    label: "Aurora Boreal",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
    preview: "linear-gradient(135deg, #0f2027 0%, #2c5364 100%)"
  },
  {
    id: "trello-violet",
    label: "Violeta",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #6e5dc6 0%, #8f7ee7 50%, #da62ac 100%)",
    preview: "linear-gradient(135deg, #6e5dc6 0%, #da62ac 100%)"
  },
  {
    id: "trello-coral",
    label: "Coral Tropical",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #ff6b6b 0%, #f06595 50%, #cc5de8 100%)",
    preview: "linear-gradient(135deg, #ff6b6b 0%, #cc5de8 100%)"
  },
  {
    id: "trello-sunset",
    label: "Pôr do Sol",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #d946ef 0%, #f97316 55%, #eab308 100%)",
    preview: "linear-gradient(135deg, #d946ef 0%, #f97316 100%)"
  },
  {
    id: "trello-amber",
    label: "Âmbar Dourado",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #d97706 0%, #ea580c 55%, #b91c1c 100%)",
    preview: "linear-gradient(135deg, #d97706 0%, #b91c1c 100%)"
  },
  {
    id: "trello-emerald",
    label: "Esmeralda",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #1f845a 0%, #216e4e 55%, #164b35 100%)",
    preview: "linear-gradient(135deg, #1f845a 0%, #164b35 100%)"
  },
  {
    id: "trello-nordic",
    label: "Floresta Nórdica",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #064e3b 0%, #047857 50%, #0d9488 100%)",
    preview: "linear-gradient(135deg, #064e3b 0%, #0d9488 100%)"
  },
  {
    id: "trello-rose",
    label: "Framboesa",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #ae2e24 0%, #c9372c 50%, #e774bb 100%)",
    preview: "linear-gradient(135deg, #ae2e24 0%, #e774bb 100%)"
  },
  {
    id: "trello-slate",
    label: "Grafite",
    type: "gradient",
    tone: "dark",
    value: "linear-gradient(135deg, #1d2125 0%, #22272b 60%, #2c333a 100%)",
    preview: "linear-gradient(135deg, #1d2125 0%, #2c333a 100%)"
  },
  // Degradês Pastéis / Claros (texto escuro automático)
  {
    id: "grad-pastel-mist",
    label: "Névoa Pastel",
    type: "gradient",
    tone: "light",
    value: "linear-gradient(135deg, #e0e7ff 0%, #fce7f3 50%, #fef3c7 100%)",
    preview: "linear-gradient(135deg, #e0e7ff 0%, #fce7f3 50%, #fef3c7 100%)"
  },
  {
    id: "grad-pastel-morning",
    label: "Manhã Clara",
    type: "gradient",
    tone: "light",
    value: "linear-gradient(135deg, #dbeafe 0%, #cffafe 50%, #dcfce7 100%)",
    preview: "linear-gradient(135deg, #dbeafe 0%, #dcfce7 100%)"
  },
  {
    id: "grad-pastel-cotton",
    label: "Algodão Doce",
    type: "gradient",
    tone: "light",
    value: "linear-gradient(135deg, #fce7f3 0%, #ede9fe 50%, #dbeafe 100%)",
    preview: "linear-gradient(135deg, #fce7f3 0%, #dbeafe 100%)"
  },
  {
    id: "grad-pastel-citrus",
    label: "Brisa Citrino",
    type: "gradient",
    tone: "light",
    value: "linear-gradient(135deg, #fef9c3 0%, #ffedd5 50%, #ffe4e6 100%)",
    preview: "linear-gradient(135deg, #fef9c3 0%, #ffe4e6 100%)"
  },
  // Fotos
  {
    id: "photo-wp01",
    label: "Annapurna",
    type: "photo",
    tone: "dark",
    value: "/wallpapers/wp-01.jpg",
    preview: "url('/wallpapers/thumbs/wp-01.jpg') center/cover"
  },
  {
    id: "photo-wp02",
    label: "Dolomitas",
    type: "photo",
    tone: "dark",
    value: "/wallpapers/wp-02.jpg",
    preview: "url('/wallpapers/thumbs/wp-02.jpg') center/cover"
  },
  {
    id: "photo-wp09",
    label: "Dunas Rosé",
    type: "photo",
    tone: "dark",
    value: "/wallpapers/wp-09.jpg",
    preview: "url('/wallpapers/thumbs/wp-09.jpg') center/cover"
  },
  {
    id: "photo-wp10",
    label: "Serra Índigo",
    type: "photo",
    tone: "dark",
    value: "/wallpapers/wp-10.jpg",
    preview: "url('/wallpapers/thumbs/wp-10.jpg') center/cover"
  }
];

export interface TrelloBoardTemplate {
  id: string;
  title: string;
  description: string;
  backgroundId: string;
  lists: string[];
}

export const TRELLO_BOARD_TEMPLATES: TrelloBoardTemplate[] = [
  {
    id: "tpl-kanban",
    title: "Kanban Clássico",
    description: "A fazer, Em andamento e Concluído",
    backgroundId: "trello-ocean",
    lists: ["A fazer", "Em andamento", "Concluído"]
  },
  {
    id: "tpl-sprint",
    title: "Sprint & Projeto",
    description: "Backlog, Prioridades, Fazendo, Revisão e Feito",
    backgroundId: "trello-midnight",
    lists: ["Backlog", "Prioridades", "Em andamento", "Revisão", "Concluído"]
  },
  {
    id: "tpl-content",
    title: "Conteúdo & Ideias",
    description: "Ideias, Roteiro, Produção e Publicado",
    backgroundId: "grad-pastel-cotton",
    lists: ["Ideias", "Roteiro", "Em produção", "Publicado"]
  },
  {
    id: "tpl-weekly",
    title: "Planejamento Semanal",
    description: "Segunda a Sexta organizados em colunas",
    backgroundId: "grad-pastel-morning",
    lists: ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
  }
];

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return 0;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 0;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function resolveTrelloBackground(backgroundId: string, isDarkSystem: boolean): {
  isSystem: boolean;
  isPhoto: boolean;
  isLightBg: boolean;
  preview: string;
  label: string;
  style?: CSSProperties;
} {
  if (backgroundId.startsWith("custom:#")) {
    const hex = backgroundId.slice("custom:".length);
    const isLightBg = hexLuminance(hex) > 160;
    return {
      isSystem: false,
      isPhoto: false,
      isLightBg,
      preview: hex,
      label: `Cor ${hex.toUpperCase()}`,
      style: { backgroundColor: hex }
    };
  }
  if (backgroundId.startsWith("custom-grad:")) {
    const [c1 = "#0c66e4", c2 = "#6e5dc6"] = backgroundId.slice("custom-grad:".length).split(",");
    const avgLum = (hexLuminance(c1) + hexLuminance(c2)) / 2;
    const grad = `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
    return {
      isSystem: false,
      isPhoto: false,
      isLightBg: avgLum > 165,
      preview: grad,
      label: "Degradê personalizado",
      style: { background: grad }
    };
  }

  const found = TRELLO_BACKGROUNDS.find((b) => b.id === backgroundId) || TRELLO_BACKGROUNDS[0];
  if (found.id === "trello-system" || found.tone === "system") {
    return {
      isSystem: true,
      isPhoto: false,
      isLightBg: !isDarkSystem,
      preview: isDarkSystem ? "#12141a" : "#f4f5f7",
      label: found.label
    };
  }
  if (found.type === "photo") {
    return {
      isSystem: false,
      isPhoto: true,
      isLightBg: false,
      preview: found.preview,
      label: found.label,
      style: {
        backgroundImage: `url("${found.value}")`,
        backgroundSize: "cover",
        backgroundPosition: "center"
      }
    };
  }
  return {
    isSystem: false,
    isPhoto: false,
    isLightBg: found.tone === "light",
    preview: found.preview,
    label: found.label,
    style: { background: found.value }
  };
}

export const TRELLO_COVER_COLORS = [
  "#4bce97",
  "#f5cd47",
  "#fea362",
  "#f87168",
  "#9f8fef",
  "#579dff",
  "#6cc3e0",
  "#94c748",
  "#e774bb",
  "#8590a2"
];

export const TRELLO_LIST_COLORS: Array<{ id: string | null; label: string; swatch: string; lightBg: string; darkBg: string }> = [
  { id: null, label: "Padrão", swatch: "#dfe1e6", lightBg: "#f4f4f1", darkBg: "#14171e" },
  { id: "green", label: "Verde", swatch: "#4bce97", lightBg: "#dcfff1", darkBg: "#164b35" },
  { id: "yellow", label: "Amarelo", swatch: "#f5cd47", lightBg: "#fff7d6", darkBg: "#533f04" },
  { id: "orange", label: "Laranja", swatch: "#fea362", lightBg: "#fff3eb", darkBg: "#5f3811" },
  { id: "red", label: "Vermelho", swatch: "#f87168", lightBg: "#ffeceb", darkBg: "#5d1f1a" },
  { id: "purple", label: "Roxo", swatch: "#9f8fef", lightBg: "#f3f0ff", darkBg: "#352c63" },
  { id: "blue", label: "Azul", swatch: "#579dff", lightBg: "#e9f2ff", darkBg: "#09326c" }
];

export const DEFAULT_TRELLO_LABELS: TrelloLabel[] = [
  { id: "lbl-green", name: "Feature", color: "#4bce97", textColor: "#164b35" },
  { id: "lbl-yellow", name: "Design", color: "#f5cd47", textColor: "#533f04" },
  { id: "lbl-orange", name: "Prioridade", color: "#fea362", textColor: "#5f3811" },
  { id: "lbl-red", name: "Urgente", color: "#f87168", textColor: "#5d1f1a" },
  { id: "lbl-purple", name: "Produto", color: "#9f8fef", textColor: "#352c63" },
  { id: "lbl-blue", name: "Dev", color: "#579dff", textColor: "#09326c" }
];

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getDueStatus(dueDate: string | null, dueComplete: boolean): "none" | "complete" | "overdue" | "soon" | "normal" {
  if (!dueDate) return "none";
  if (dueComplete) return "complete";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = dueDate.split("-").map(Number);
  if (!y || !m || !d) return "normal";
  const target = new Date(y, m - 1, d).getTime();
  const diffDays = (target - today) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return "overdue";
  if (diffDays <= 1) return "soon";
  return "normal";
}

export function formatShortDueDate(dueDate: string): string {
  const [y, m, d] = dueDate.split("-").map(Number);
  if (!y || !m || !d) return dueDate;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" })
    .format(date)
    .replace(".", "");
}

export function createDefaultBoard(title = "Projeto thistakOS®", backgroundId = "trello-blue"): TrelloBoard {
  const now = Date.now();
  const tomorrow = new Date(now + 86400000).toISOString().slice(0, 10);
  const inThreeDays = new Date(now + 3 * 86400000).toISOString().slice(0, 10);

  return {
    id: uid("board"),
    title,
    starred: true,
    backgroundId,
    labels: DEFAULT_TRELLO_LABELS.map((l) => ({ ...l })),
    updatedAt: now,
    lists: [
      {
        id: uid("list"),
        title: "Backlog",
        color: null,
        cards: [
          {
            id: uid("card"),
            title: "Definir roadmap de novos apps do sistema",
            description: "Listar prioridades para o próximo ciclo e alinhar escopo visual.",
            labelIds: ["lbl-purple"],
            memberIds: ["me"],
            dueDate: null,
            dueComplete: false,
            coverColor: null,
            coverSize: "normal",
            checklists: [],
            comments: [],
            createdAt: now - 5000
          },
          {
            id: uid("card"),
            title: "Criar biblioteca de templates Kanban",
            description: "",
            labelIds: ["lbl-yellow"],
            memberIds: [],
            dueDate: null,
            dueComplete: false,
            coverColor: null,
            coverSize: "normal",
            checklists: [],
            comments: [],
            createdAt: now - 4000
          }
        ]
      },
      {
        id: uid("list"),
        title: "A fazer",
        color: null,
        cards: [
          {
            id: uid("card"),
            title: "Revisar fluxo de arrastar e soltar entre listas",
            description: "Garantir que cartões e listas possam ser reordenados com suavidade.",
            labelIds: ["lbl-blue", "lbl-orange"],
            memberIds: ["me"],
            dueDate: inThreeDays,
            dueComplete: false,
            coverColor: "#579dff",
            coverSize: "normal",
            checklists: [
              {
                id: uid("chk"),
                title: "Critérios de aceite",
                items: [
                  { id: uid("ci"), text: "Arrastar cartão entre colunas", done: true },
                  { id: uid("ci"), text: "Reordenar cartão na mesma coluna", done: true },
                  { id: uid("ci"), text: "Reordenar listas horizontais", done: false }
                ]
              }
            ],
            comments: [
              {
                id: uid("cmt"),
                authorName: "Você",
                authorColor: "#38bdf8",
                text: "Validar também no modo escuro.",
                createdAt: now - 3600000
              }
            ],
            createdAt: now - 3000
          }
        ]
      },
      {
        id: uid("list"),
        title: "Em andamento",
        color: null,
        cards: [
          {
            id: uid("card"),
            title: "Polimento da engine de profundidade dos wallpapers",
            description: "Ajustar contraste automático do relógio e pré-visualização 1:1.",
            labelIds: ["lbl-green", "lbl-yellow"],
            memberIds: ["me"],
            dueDate: tomorrow,
            dueComplete: false,
            coverColor: null,
            coverSize: "normal",
            checklists: [
              {
                id: uid("chk"),
                title: "Checklist",
                items: [
                  { id: uid("ci"), text: "Segmentação IA com Guided Filter", done: true },
                  { id: uid("ci"), text: "Paleta automática do relógio", done: true }
                ]
              }
            ],
            comments: [],
            createdAt: now - 2000
          }
        ]
      },
      {
        id: uid("list"),
        title: "Concluído",
        color: null,
        cards: [
          {
            id: uid("card"),
            title: "Estrutura base do thistakOS® e dock flutuante",
            description: "Janelas redimensionáveis, temas Claro/Escuro e persistência automática.",
            labelIds: ["lbl-green"],
            memberIds: ["me"],
            dueDate: tomorrow,
            dueComplete: true,
            coverColor: "#4bce97",
            coverSize: "normal",
            checklists: [],
            comments: [],
            completed: true,
            createdAt: now - 1000
          }
        ]
      }
    ]
  };
}

export function createInitialTrelloState(): TrelloAppState {
  const first = createDefaultBoard();
  return {
    boards: [first],
    activeBoardId: first.id,
    expandLabels: false,
    sidebarOpen: true
  };
}
