import { makeId, type BoardEdge, type BoardNode } from "./board-types";

export type FormatTemplateId =
  | "prototype"
  | "diagram"
  | "table"
  | "timeline"
  | "kanban"
  | "matrix"
  | "journey"
  | "document"
  | "slides"
  | "engage"
  | "talktrack"
  | "flows";

export interface FormatMenuItem {
  id: FormatTemplateId;
  label: string;
  color: string;
  badge?: string;
  dividerBefore?: boolean;
}

export const FORMAT_MENU_ITEMS: FormatMenuItem[] = [
  { id: "prototype", label: "Protótipo", color: "#8b5cf6" },
  { id: "diagram", label: "Diagrama", color: "#ea580c" },
  { id: "table", label: "Tabelas", color: "#16a34a" },
  { id: "timeline", label: "Timeline", color: "#16a34a" },
  { id: "kanban", label: "Kanban", color: "#16a34a" },
  { id: "matrix", label: "Matriz", color: "#16a34a" },
  { id: "journey", label: "Mapa da jornada", color: "#16a34a" },
  { id: "document", label: "Documento", color: "#0284c7" },
  { id: "slides", label: "Slides", color: "#e11d48" },
  { id: "engage", label: "Atividades do Engage", color: "#e11d48" },
  { id: "talktrack", label: "Talktrack", color: "#0d9488" },
  { id: "flows", label: "Fluxos", color: "#7c3aed", badge: "Novidade", dividerBefore: true }
];

export function buildFormatTemplate(
  id: FormatTemplateId,
  cx: number,
  cy: number
): { nodes: BoardNode[]; edges: BoardEdge[] } {
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);

  switch (id) {
    case "prototype": {
      const frame: BoardNode = {
        id: makeId("frame"),
        type: "frame",
        x: x0 - 150,
        y: y0 - 250,
        width: 300,
        height: 500,
        title: "Protótipo Mobile",
        text: "",
        color: "violet",
        fontFamily: "poppins",
        bold: true
      };
      const header: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "solid",
        x: x0 - 130,
        y: y0 - 226,
        width: 260,
        height: 64,
        title: "Header / App Bar",
        text: "Logo · Menu",
        color: "neutral",
        fontFamily: "poppins",
        fontSize: "sm"
      };
      const hero: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "outline",
        x: x0 - 130,
        y: y0 - 144,
        width: 260,
        height: 180,
        title: "Hero / Conteúdo",
        text: "Área principal da tela",
        color: "violet",
        fontFamily: "poppins",
        fontSize: "sm"
      };
      const cta: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "pill",
        shapeStyle: "solid",
        x: x0 - 110,
        y: y0 + 60,
        width: 220,
        height: 52,
        text: "Botão Principal",
        color: "violet",
        fontFamily: "poppins",
        fontSize: "sm",
        bold: true,
        textAlign: "center"
      };
      return { nodes: [frame, header, hero, cta], edges: [] };
    }

    case "diagram": {
      const start: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "pill",
        shapeStyle: "solid",
        x: x0 - 290,
        y: y0 - 34,
        width: 150,
        height: 68,
        text: "Início",
        color: "orange",
        fontFamily: "poppins",
        fontSize: "sm",
        bold: true,
        textAlign: "center"
      };
      const decision: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "diamond",
        shapeStyle: "solid",
        x: x0 - 75,
        y: y0 - 74,
        width: 150,
        height: 148,
        text: "Decisão?",
        color: "amber",
        fontFamily: "poppins",
        fontSize: "sm",
        bold: true,
        textAlign: "center"
      };
      const yesNode: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "solid",
        x: x0 + 155,
        y: y0 - 118,
        width: 185,
        height: 92,
        title: "Caminho Sim",
        text: "Executar ação principal",
        color: "emerald",
        fontFamily: "poppins",
        fontSize: "sm"
      };
      const noNode: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "solid",
        x: x0 + 155,
        y: y0 + 26,
        width: 185,
        height: 92,
        title: "Caminho Não",
        text: "Revisar alternativa",
        color: "rose",
        fontFamily: "poppins",
        fontSize: "sm"
      };
      return {
        nodes: [start, decision, yesNode, noNode],
        edges: [
          { id: makeId("edge"), fromNodeId: start.id, fromSide: "right", toNodeId: decision.id, toSide: "left" },
          { id: makeId("edge"), fromNodeId: decision.id, fromSide: "right", toNodeId: yesNode.id, toSide: "left", label: "Sim" },
          { id: makeId("edge"), fromNodeId: decision.id, fromSide: "right", toNodeId: noNode.id, toSide: "left", label: "Não" }
        ]
      };
    }

    case "table": {
      const frame: BoardNode = {
        id: makeId("frame"),
        type: "frame",
        x: x0 - 300,
        y: y0 - 150,
        width: 600,
        height: 300,
        title: "Tabela",
        text: "",
        color: "emerald",
        fontFamily: "poppins",
        bold: true
      };
      const cols = ["Item", "Responsável", "Status"];
      const nodes: BoardNode[] = [frame];
      cols.forEach((col, i) => {
        nodes.push({
          id: makeId("list"),
          type: "list",
          listStyle: "bullet",
          x: x0 - 280 + i * 192,
          y: y0 - 122,
          width: 180,
          height: 244,
          title: col,
          text: "",
          color: i === 2 ? "emerald" : "neutral",
          fontFamily: "poppins",
          fontSize: "sm",
          listItems: [
            { id: makeId("li"), text: i === 0 ? "Tarefa 01" : i === 1 ? "Time" : "Em andamento" },
            { id: makeId("li"), text: i === 0 ? "Tarefa 02" : i === 1 ? "Design" : "Concluído" },
            { id: makeId("li"), text: i === 0 ? "Tarefa 03" : i === 1 ? "Dev" : "Planejado" }
          ]
        });
      });
      return { nodes, edges: [] };
    }

    case "timeline": {
      const steps = [
        { title: "Fase 1 · Descoberta", text: "Pesquisa e escopo inicial", color: "emerald" as const },
        { title: "Fase 2 · Construção", text: "Design, protótipo e dev", color: "sky" as const },
        { title: "Fase 3 · Lançamento", text: "Testes finais e entrega", color: "violet" as const }
      ];
      const nodes: BoardNode[] = steps.map((st, idx) => ({
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "solid",
        x: x0 - 350 + idx * 255,
        y: y0 - 58,
        width: 205,
        height: 116,
        title: st.title,
        text: st.text,
        color: st.color,
        fontFamily: "poppins",
        fontSize: "sm"
      }));
      const edges: BoardEdge[] = [
        { id: makeId("edge"), fromNodeId: nodes[0].id, fromSide: "right", toNodeId: nodes[1].id, toSide: "left", label: "Semana 1" },
        { id: makeId("edge"), fromNodeId: nodes[1].id, fromSide: "right", toNodeId: nodes[2].id, toSide: "left", label: "Semana 2" }
      ];
      return { nodes, edges };
    }

    case "kanban": {
      const frame: BoardNode = {
        id: makeId("frame"),
        type: "frame",
        x: x0 - 380,
        y: y0 - 175,
        width: 760,
        height: 350,
        title: "Kanban",
        text: "",
        color: "emerald",
        fontFamily: "poppins",
        bold: true
      };
      const cols = [
        { title: "A Fazer", color: "amber" as const, items: ["Mapear requisitos", "Criar wireframes"] },
        { title: "Em Progresso", color: "sky" as const, items: ["Implementar layout"] },
        { title: "Concluído", color: "emerald" as const, items: ["Setup do projeto"] }
      ];
      const nodes: BoardNode[] = [frame];
      cols.forEach((col, i) => {
        nodes.push({
          id: makeId("list"),
          type: "list",
          listStyle: "check",
          x: x0 - 360 + i * 246,
          y: y0 - 148,
          width: 230,
          height: 296,
          title: col.title,
          text: "",
          color: col.color,
          fontFamily: "poppins",
          fontSize: "sm",
          listItems: col.items.map((t) => ({ id: makeId("li"), text: t, done: i === 2 }))
        });
      });
      return { nodes, edges: [] };
    }

    case "matrix": {
      const frame: BoardNode = {
        id: makeId("frame"),
        type: "frame",
        x: x0 - 275,
        y: y0 - 205,
        width: 550,
        height: 410,
        title: "Matriz 2×2 (Impacto × Esforço)",
        text: "",
        color: "emerald",
        fontFamily: "poppins",
        bold: true
      };
      const quads = [
        { title: "Fazer Agora", text: "Alto impacto · Baixo esforço", color: "emerald" as const, dx: -255, dy: -178 },
        { title: "Planejar", text: "Alto impacto · Alto esforço", color: "sky" as const, dx: 10, dy: -178 },
        { title: "Delegar", text: "Baixo impacto · Baixo esforço", color: "amber" as const, dx: -255, dy: 12 },
        { title: "Evitar", text: "Baixo impacto · Alto esforço", color: "rose" as const, dx: 10, dy: 12 }
      ];
      const nodes: BoardNode[] = [
        frame,
        ...quads.map((q) => ({
          id: makeId("shape"),
          type: "shape" as const,
          shapeKind: "rect" as const,
          shapeStyle: "solid" as const,
          x: x0 + q.dx,
          y: y0 + q.dy,
          width: 245,
          height: 170,
          title: q.title,
          text: q.text,
          color: q.color,
          fontFamily: "poppins" as const,
          fontSize: "sm" as const
        }))
      ];
      return { nodes, edges: [] };
    }

    case "journey": {
      const stages = [
        { title: "1. Descoberta", text: "Como o usuário encontra o produto", color: "emerald" as const },
        { title: "2. Experiência", text: "Primeiro uso e momento aha!", color: "teal" as const },
        { title: "3. Retenção", text: "Uso recorrente e indicação", color: "sky" as const }
      ];
      const nodes: BoardNode[] = stages.map((st, idx) => ({
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "solid",
        x: x0 - 350 + idx * 250,
        y: y0 - 70,
        width: 210,
        height: 140,
        title: st.title,
        text: st.text,
        color: st.color,
        fontFamily: "poppins",
        fontSize: "sm"
      }));
      return {
        nodes,
        edges: [
          { id: makeId("edge"), fromNodeId: nodes[0].id, fromSide: "right", toNodeId: nodes[1].id, toSide: "left" },
          { id: makeId("edge"), fromNodeId: nodes[1].id, fromSide: "right", toNodeId: nodes[2].id, toSide: "left" }
        ]
      };
    }

    case "document": {
      const doc: BoardNode = {
        id: makeId("list"),
        type: "list",
        listStyle: "check",
        x: x0 - 150,
        y: y0 - 120,
        width: 300,
        height: 240,
        title: "Documento",
        text: "",
        color: "sky",
        fontFamily: "poppins",
        fontSize: "sm",
        listItems: [
          { id: makeId("li"), text: "Resumo e objetivo", done: false },
          { id: makeId("li"), text: "Pontos principais", done: false },
          { id: makeId("li"), text: "Próximos passos", done: false }
        ]
      };
      return { nodes: [doc], edges: [] };
    }

    case "slides": {
      const frame: BoardNode = {
        id: makeId("frame"),
        type: "frame",
        x: x0 - 280,
        y: y0 - 165,
        width: 560,
        height: 330,
        title: "Slide 01",
        text: "",
        color: "rose",
        fontFamily: "poppins",
        bold: true
      };
      const heading: BoardNode = {
        id: makeId("text"),
        type: "text",
        x: x0 - 245,
        y: y0 - 125,
        width: 490,
        height: 54,
        text: "Título da Apresentação",
        color: "neutral",
        fontFamily: "poppins",
        fontSize: "xl",
        bold: true
      };
      const body: BoardNode = {
        id: makeId("text"),
        type: "text",
        x: x0 - 245,
        y: y0 - 52,
        width: 460,
        height: 110,
        text: "Adicione aqui os principais destaques, imagens ou gráficos deste slide.",
        color: "neutral",
        fontFamily: "poppins",
        fontSize: "md"
      };
      return { nodes: [frame, heading, body], edges: [] };
    }

    case "engage": {
      const frame: BoardNode = {
        id: makeId("frame"),
        type: "frame",
        x: x0 - 270,
        y: y0 - 150,
        width: 540,
        height: 300,
        title: "Atividade · Brainstorm & Votação",
        text: "",
        color: "rose",
        fontFamily: "poppins",
        bold: true
      };
      const s1: BoardNode = {
        id: makeId("sticky"),
        type: "sticky",
        stickyVariant: "classic",
        x: x0 - 245,
        y: y0 - 95,
        width: 155,
        height: 145,
        text: "Ideia 1\n\n👍 Votos: 0",
        color: "amber",
        fontFamily: "caveat",
        fontSize: "md"
      };
      const s2: BoardNode = {
        id: makeId("sticky"),
        type: "sticky",
        stickyVariant: "classic",
        x: x0 - 75,
        y: y0 - 95,
        width: 155,
        height: 145,
        text: "Ideia 2\n\n👍 Votos: 0",
        color: "rose",
        fontFamily: "caveat",
        fontSize: "md"
      };
      const s3: BoardNode = {
        id: makeId("sticky"),
        type: "sticky",
        stickyVariant: "classic",
        x: x0 + 95,
        y: y0 - 95,
        width: 155,
        height: 145,
        text: "Ideia 3\n\n👍 Votos: 0",
        color: "sky",
        fontFamily: "caveat",
        fontSize: "md"
      };
      return { nodes: [frame, s1, s2, s3], edges: [] };
    }

    case "talktrack": {
      const card: BoardNode = {
        id: makeId("list"),
        type: "list",
        listStyle: "number",
        x: x0 - 155,
        y: y0 - 115,
        width: 310,
        height: 230,
        title: "Talktrack · Roteiro de Apresentação",
        text: "",
        color: "teal",
        fontFamily: "poppins",
        fontSize: "sm",
        listItems: [
          { id: makeId("li"), text: "Contexto e objetivo do quadro" },
          { id: makeId("li"), text: "Explicar decisões principais" },
          { id: makeId("li"), text: "Fechamento e próximos passos" }
        ]
      };
      return { nodes: [card], edges: [] };
    }

    case "flows": {
      const trigger: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "pill",
        shapeStyle: "solid",
        x: x0 - 330,
        y: y0 - 34,
        width: 170,
        height: 68,
        text: "Gatilho / Entrada",
        color: "violet",
        fontFamily: "poppins",
        fontSize: "sm",
        bold: true,
        textAlign: "center"
      };
      const step: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "rect",
        shapeStyle: "solid",
        x: x0 - 105,
        y: y0 - 54,
        width: 210,
        height: 108,
        title: "Etapa Automática",
        text: "Processa dados e gera resultado",
        color: "sky",
        fontFamily: "poppins",
        fontSize: "sm"
      };
      const out: BoardNode = {
        id: makeId("shape"),
        type: "shape",
        shapeKind: "pill",
        shapeStyle: "solid",
        x: x0 + 160,
        y: y0 - 34,
        width: 170,
        height: 68,
        text: "Saída / Ação",
        color: "emerald",
        fontFamily: "poppins",
        fontSize: "sm",
        bold: true,
        textAlign: "center"
      };
      return {
        nodes: [trigger, step, out],
        edges: [
          { id: makeId("edge"), fromNodeId: trigger.id, fromSide: "right", toNodeId: step.id, toSide: "left" },
          { id: makeId("edge"), fromNodeId: step.id, fromSide: "right", toNodeId: out.id, toSide: "left" }
        ]
      };
    }
  }
}
