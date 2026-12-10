"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Download,
  ExternalLink,
  File,
  Folder,
  FolderOpen,
  ImagePlus,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import type { AppRuntimeContext } from "@/lib/types";

type AiProvider = "nano-banana" | "gemini" | "claude" | "ollama";

interface CustomAiAgent {
  id: string;
  name: string;
  emoji: string;
  provider: AiProvider;
  targetApp: string;
  systemPrompt: string;
}

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachedImage?: string;
  generatedImage?: string;
  createdAt: number;
}

interface LocalFsItem {
  name: string;
  path: string;
  isDir: boolean;
  ext: string;
  size: number;
}

interface LocalKeys {
  geminiKey: string;
  claudeKey: string;
  ollamaUrl: string;
  ollamaModel: string;
}

const BRIDGE_URL = "http://127.0.0.1:4789";

const DEFAULT_AGENTS: CustomAiAgent[] = [
  {
    id: "ag-nanobanana",
    name: "Nano Banana",
    emoji: "🍌",
    provider: "nano-banana",
    targetApp: "PhotoCraft",
    systemPrompt: "Crie e edite artes visuais criativas em alta qualidade."
  },
  {
    id: "ag-claude",
    name: "Claude Criativo",
    emoji: "✨",
    provider: "claude",
    targetApp: "FigCraft",
    systemPrompt: "Você é um diretor de arte especialista em UI, design e fluxo criativo com ArtCraft."
  },
  {
    id: "ag-gemini",
    name: "Gemini Studio",
    emoji: "💎",
    provider: "gemini",
    targetApp: "Todos",
    systemPrompt: "Você ajuda a planejar artes, roteiros, prompts e automações nos apps ArtCraft."
  },
  {
    id: "ag-ollama",
    name: "IA Local (Ollama)",
    emoji: "🖥️",
    provider: "ollama",
    targetApp: "Todos",
    systemPrompt: "Você é um assistente local rápido rodando no computador do usuário."
  }
];

function buildMcpConfigJson(osType: "windows" | "mac"): string {
  if (osType === "mac") {
    return JSON.stringify(
      {
        mcpServers: {
          photocraft: {
            command: "/Applications/PhotoCraft.app/Contents/MacOS/photocraft-cli",
            args: ["mcp"]
          },
          pdfcraft: {
            command: "/Applications/PdfCraft.app/Contents/MacOS/pdfcraft-cli",
            args: ["mcp"]
          },
          figcraft: {
            command: "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli",
            args: ["mcp"]
          },
          effectcraft: {
            command: "/Applications/EffectCraft.app/Contents/MacOS/effectcraft-cli",
            args: ["mcp"]
          },
          vectorcraft: {
            command: "/Applications/VectorCraft.app/Contents/MacOS/vectorcraft-cli",
            args: ["mcp"]
          }
        }
      },
      null,
      2
    );
  }
  return JSON.stringify(
    {
      mcpServers: {
        photocraft: {
          command: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft-cli.exe",
          args: ["mcp"]
        },
        pdfcraft: {
          command: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft-cli.exe",
          args: ["mcp"]
        },
        figcraft: {
          command: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft-cli.exe",
          args: ["mcp"]
        },
        effectcraft: {
          command: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft-cli.exe",
          args: ["mcp"]
        },
        vectorcraft: {
          command: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft-cli.exe",
          args: ["mcp"]
        }
      }
    },
    null,
    2
  );
}

function guessArtCraftForExt(ext: string): string {
  if ([".psd", ".pcraft", ".png", ".jpg", ".jpeg", ".webp", ".tif", ".exr"].includes(ext)) {
    return "photocraft";
  }
  if (ext === ".pdf") return "pdfcraft";
  if ([".fig", ".figcraft", ".sketch", ".penpot"].includes(ext)) return "figcraft";
  if ([".svg", ".vcraft"].includes(ext)) return "vectorcraft";
  return "";
}

export function CraftAiApp({ theme = "light" }: AppRuntimeContext) {
  const isDark = theme === "dark";
  const [section, setSection] = useState<"chat" | "files" | "mcp">("chat");

  // Agentes e chaves (salvos individualmente no localStorage do navegador)
  const [agents, setAgents] = useState<CustomAiAgent[]>(DEFAULT_AGENTS);
  const [activeAgentId, setActiveAgentId] = useState<string>(DEFAULT_AGENTS[0].id);
  const [keys, setKeys] = useState<LocalKeys>({
    geminiKey: "",
    claudeKey: "",
    ollamaUrl: "http://127.0.0.1:11434",
    ollamaModel: "llama3.2"
  });
  const [keysOpen, setKeysOpen] = useState(false);
  const [createAgentOpen, setCreateAgentOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentEmoji, setNewAgentEmoji] = useState("🎨");
  const [newAgentProvider, setNewAgentProvider] = useState<AiProvider>("nano-banana");
  const [newAgentTarget, setNewAgentTarget] = useState("PhotoCraft");
  const [newAgentPrompt, setNewAgentPrompt] = useState("");

  // Chat
  const [messagesByAgent, setMessagesByAgent] = useState<Record<string, ChatMsg[]>>({});
  const [draft, setDraft] = useState("");
  const [attachedImg, setAttachedImg] = useState<{ dataUrl: string; base64: string; mime: string } | null>(null);
  const [sending, setSending] = useState(false);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Navegador de arquivos local
  const [bridgeAvailable, setBridgeAvailable] = useState(false);
  const [fsRoots, setFsRoots] = useState<Array<{ label: string; path: string }>>([]);
  const [currentDir, setCurrentDir] = useState("");
  const [parentDir, setParentDir] = useState<string | null>(null);
  const [fsItems, setFsItems] = useState<LocalFsItem[]>([]);
  const [fsLoading, setFsLoading] = useState(false);
  const [fsToast, setFsToast] = useState<string | null>(null);

  // MCP Hub
  const [mcpOs, setMcpOs] = useState<"windows" | "mac">("windows");
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [mcpInspectApp, setMcpInspectApp] = useState("photocraft");
  const [mcpTools, setMcpTools] = useState<Array<{ name: string; description?: string }>>([]);
  const [mcpLoading, setMcpLoading] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.userAgent.toLowerCase().includes("mac")) {
      setMcpOs("mac");
    }
    try {
      const savedAgents = window.localStorage.getItem("thistak_ai_agents_v1");
      if (savedAgents) {
        const parsed = JSON.parse(savedAgents);
        if (Array.isArray(parsed) && parsed.length > 0) setAgents(parsed);
      }
      const savedKeys = window.localStorage.getItem("thistak_ai_keys_v1");
      if (savedKeys) setKeys((prev) => ({ ...prev, ...JSON.parse(savedKeys) }));
    } catch {
      // ignora
    }
  }, []);

  const activeAgent = agents.find((a) => a.id === activeAgentId) || agents[0];
  const currentMessages = messagesByAgent[activeAgent.id] || [];

  const saveKeys = (next: LocalKeys) => {
    setKeys(next);
    try {
      window.localStorage.setItem("thistak_ai_keys_v1", JSON.stringify(next));
    } catch {
      // ignora
    }
  };

  const handleCreateAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim()) return;
    const created: CustomAiAgent = {
      id: `ag-${Date.now().toString(36)}`,
      name: newAgentName.trim(),
      emoji: newAgentEmoji.trim() || "🤖",
      provider: newAgentProvider,
      targetApp: newAgentTarget,
      systemPrompt:
        newAgentPrompt.trim() || `Você é um agente criativo especialista em ${newAgentTarget}.`
    };
    const next = [...agents, created];
    setAgents(next);
    setActiveAgentId(created.id);
    setCreateAgentOpen(false);
    setNewAgentName("");
    setNewAgentPrompt("");
    try {
      window.localStorage.setItem("thistak_ai_agents_v1", JSON.stringify(next));
    } catch {
      // ignora
    }
  };

  const handleDeleteAgent = (id: string) => {
    if (agents.length <= 1) return;
    const next = agents.filter((a) => a.id !== id);
    setAgents(next);
    if (activeAgentId === id) setActiveAgentId(next[0].id);
    try {
      window.localStorage.setItem("thistak_ai_agents_v1", JSON.stringify(next));
    } catch {
      // ignora
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = draft.trim();
    if (!prompt || sending) return;

    const userMsg: ChatMsg = {
      id: `m-${Date.now()}`,
      role: "user",
      text: prompt,
      attachedImage: attachedImg?.dataUrl,
      createdAt: Date.now()
    };

    setMessagesByAgent((prev) => ({
      ...prev,
      [activeAgent.id]: [...(prev[activeAgent.id] || []), userMsg]
    }));
    setDraft("");
    const imgToSend = attachedImg;
    setAttachedImg(null);
    setSending(true);

    try {
      const res = await fetch("/api/craft-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          provider: activeAgent.provider,
          apiKey:
            activeAgent.provider === "claude" ? keys.claudeKey : keys.geminiKey,
          ollamaUrl: keys.ollamaUrl,
          ollamaModel: keys.ollamaModel,
          systemPrompt: activeAgent.systemPrompt,
          prompt,
          imageBase64: imgToSend?.base64,
          imageMime: imgToSend?.mime
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        error?: string;
        needsKey?: boolean;
        generatedImageBase64?: string | null;
        generatedImageMime?: string | null;
      };

      if (data.needsKey) setKeysOpen(true);

      const botMsg: ChatMsg = {
        id: `m-${Date.now()}-bot`,
        role: "assistant",
        text: data.ok ? data.reply || "Pronto!" : `⚠️ ${data.error || "Não foi possível responder."}`,
        generatedImage:
          data.generatedImageBase64 && data.generatedImageMime
            ? `data:${data.generatedImageMime};base64,${data.generatedImageBase64}`
            : undefined,
        createdAt: Date.now()
      };

      setMessagesByAgent((prev) => ({
        ...prev,
        [activeAgent.id]: [...(prev[activeAgent.id] || []), botMsg]
      }));
    } catch {
      setMessagesByAgent((prev) => ({
        ...prev,
        [activeAgent.id]: [
          ...(prev[activeAgent.id] || []),
          {
            id: `m-${Date.now()}-err`,
            role: "assistant",
            text: "⚠️ Erro de conexão ao falar com o agente.",
            createdAt: Date.now()
          }
        ]
      }));
    } finally {
      setSending(false);
      window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    }
  };

  // Carrega arquivos locais (prioriza Bridge local 127.0.0.1:4789 do PC/Mac do visitante; fallback host)
  const loadDirectory = useCallback(async (dir?: string) => {
    setFsLoading(true);
    let useBridge = false;
    try {
      const h = await fetch(`${BRIDGE_URL}/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(900)
      });
      if (h.ok) useBridge = true;
    } catch {
      useBridge = false;
    }
    setBridgeAvailable(useBridge);

    try {
      if (!dir) {
        const rootsRes = await fetch(
          useBridge ? `${BRIDGE_URL}/fs/roots` : "/api/craft-ai?fs=roots",
          { cache: "no-store" }
        );
        if (rootsRes.ok) {
          const rData = (await rootsRes.json()) as { roots?: Array<{ label: string; path: string }> };
          const roots = rData.roots || [];
          setFsRoots(roots);
          if (roots[0]) dir = roots[0].path;
        }
      }

      const listUrl = useBridge
        ? `${BRIDGE_URL}/fs/list?dir=${encodeURIComponent(dir || "")}`
        : `/api/craft-ai?fs=list&dir=${encodeURIComponent(dir || "")}`;

      const res = await fetch(listUrl, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          dir?: string;
          parent?: string | null;
          items?: LocalFsItem[];
        };
        setCurrentDir(data.dir || "");
        setParentDir(data.parent || null);
        setFsItems(data.items || []);
      }
    } catch {
      setFsItems([]);
    } finally {
      setFsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === "files") {
      void loadDirectory(currentDir || undefined);
    }
  }, [section, loadDirectory, currentDir]);

  const openFileOnComputer = async (item: LocalFsItem) => {
    const artApp = guessArtCraftForExt(item.ext);
    try {
      const url = bridgeAvailable ? `${BRIDGE_URL}/fs/open` : "/api/craft-ai";
      const body = bridgeAvailable
        ? { path: item.path, app: artApp }
        : { action: "fs-open", path: item.path, app: artApp };
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = (await res.json()) as { ok?: boolean; openedWith?: string; error?: string };
      setFsToast(
        data.ok
          ? `Aberto "${item.name}" direto no seu computador (${data.openedWith || "app padrão"})!`
          : data.error || "Não foi possível abrir o arquivo."
      );
      window.setTimeout(() => setFsToast(null), 3200);
    } catch {
      setFsToast("Erro ao abrir arquivo no computador.");
    }
  };

  const inspectMcp = async (slug: string) => {
    setMcpInspectApp(slug);
    setMcpLoading(true);
    try {
      const res = await fetch("/api/craft-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mcp-tools", app: slug })
      });
      const data = (await res.json()) as { tools?: Array<{ name: string; description?: string }> };
      setMcpTools(data.tools || []);
    } catch {
      setMcpTools([]);
    } finally {
      setMcpLoading(false);
    }
  };

  const mcpJson = buildMcpConfigJson(mcpOs);

  return (
    <div
      className={`flex h-full w-full overflow-hidden select-none ${
        isDark ? "bg-[#0e1016] text-white" : "bg-[#f4f5f7] text-[#172b4d]"
      }`}
    >
      {/* Sidebar esquerda sólida */}
      <aside
        className={`flex w-[240px] shrink-0 flex-col border-r ${
          isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.08] bg-white"
        }`}
      >
        <div className="p-3">
          <div className="mb-3 flex items-center gap-2.5 px-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/ai-agent-app.svg" alt="Craft AI" className="h-7 w-7 rounded-lg" />
            <div>
              <div className="text-[13px] font-bold leading-tight">Craft AI Studio</div>
              <div className="text-[10px] opacity-55">Agentes · Arquivos · MCP</div>
            </div>
          </div>

          <div className="space-y-1">
            {[
              { id: "chat" as const, label: "Agentes & Chat", icon: Bot },
              { id: "files" as const, label: "Arquivos do PC/Mac", icon: FolderOpen },
              { id: "mcp" as const, label: "Conectar MCP", icon: Plug }
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  style={
                    active ? { backgroundColor: "var(--user-accent, #0a84ff)" } : undefined
                  }
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12px] font-semibold transition-colors ${
                    active
                      ? "text-white"
                      : isDark
                        ? "text-white/75 hover:bg-white/[0.07]"
                        : "text-[#172b4d]/80 hover:bg-black/[0.05]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista de Agentes */}
        {section === "chat" && (
          <div className="flex-1 overflow-y-auto border-t border-current/10 px-3 py-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wide opacity-55">
                Seus Agentes
              </span>
              <button
                type="button"
                onClick={() => setCreateAgentOpen(true)}
                title="Criar novo agente"
                className={`flex h-6 w-6 items-center justify-center rounded-md ${
                  isDark ? "hover:bg-white/10" : "hover:bg-black/5"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {agents.map((ag) => {
                const active = ag.id === activeAgent.id;
                return (
                  <div
                    key={ag.id}
                    onClick={() => setActiveAgentId(ag.id)}
                    role="button"
                    tabIndex={0}
                    className={`group flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-[12px] transition-colors ${
                      active
                        ? isDark
                          ? "bg-white/12 font-semibold text-white"
                          : "bg-black/[0.07] font-semibold text-[#172b4d]"
                        : "opacity-75 hover:opacity-100"
                    }`}
                  >
                    <span className="text-[15px]">{ag.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{ag.name}</div>
                      <div className="truncate text-[10px] opacity-55">{ag.targetApp}</div>
                    </div>
                    {agents.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAgent(ag.id);
                        }}
                        className="rounded p-0.5 opacity-0 group-hover:opacity-65 hover:text-rose-500 hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Botão Chaves de IA */}
        <div className="border-t border-current/10 p-3">
          <button
            type="button"
            onClick={() => setKeysOpen((v) => !v)}
            className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] font-semibold ${
              isDark
                ? "border-white/12 bg-white/[0.04] hover:bg-white/[0.08]"
                : "border-black/10 bg-[#f4f5f7] hover:bg-[#e8eaef]"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Chaves & IAs (Gemini/Claude/Local)</span>
          </button>
        </div>
      </aside>

      {/* Área Principal */}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* 1. CHAT COM AGENTES */}
        {section === "chat" && (
          <>
            <header
              className={`flex items-center justify-between border-b px-5 py-3 ${
                isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.08] bg-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xl">{activeAgent.emoji}</span>
                <div>
                  <div className="text-[14px] font-bold">{activeAgent.name}</div>
                  <div className="text-[11px] opacity-55">
                    Provedor: {activeAgent.provider} · Foco: {activeAgent.targetApp}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKeysOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold ${
                  isDark ? "border-white/12 hover:bg-white/10" : "border-black/10 hover:bg-black/5"
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Configurar IA</span>
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {currentMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center opacity-70">
                  <Sparkles
                    className="mb-3 h-10 w-10"
                    style={{ color: "var(--user-accent, #0a84ff)" }}
                  />
                  <h2 className="text-[16px] font-bold">Peça qualquer arte ou ideia para {activeAgent.name}</h2>
                  <p className="mt-1 max-w-md text-[12px] opacity-75">
                    Envie fotos de referência, peça criações com Nano Banana, roteiros com Claude/Gemini ou use IA local (Ollama).
                  </p>
                </div>
              ) : (
                currentMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      style={
                        m.role === "user"
                          ? { backgroundColor: "var(--user-accent, #0a84ff)" }
                          : undefined
                      }
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed select-text ${
                        m.role === "user"
                          ? "text-white"
                          : isDark
                            ? "border border-white/10 bg-[#151821] text-white"
                            : "border border-black/10 bg-white text-[#172b4d]"
                      }`}
                    >
                      {m.attachedImage && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.attachedImage}
                          alt="Referência"
                          className="mb-2 max-h-48 rounded-xl object-contain"
                        />
                      )}
                      <div className="whitespace-pre-wrap">{m.text}</div>
                      {m.generatedImage && (
                        <div className="mt-3 space-y-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.generatedImage}
                            alt="Arte gerada"
                            className="max-h-72 rounded-xl object-contain shadow-md"
                          />
                          <a
                            href={m.generatedImage}
                            download={`arte-nanobanana-${m.id}.png`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-black/75 px-3 py-1 text-[11px] font-semibold text-white hover:bg-black"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Baixar Arte</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer com anexo de foto */}
            <form
              onSubmit={handleSend}
              className={`border-t p-3.5 ${
                isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.08] bg-white"
              }`}
            >
              {attachedImg && (
                <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-current/15 px-2 py-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={attachedImg.dataUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
                  <span className="text-[11px] font-medium">Foto anexada</span>
                  <button
                    type="button"
                    onClick={() => setAttachedImg(null)}
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => {
                      const dataUrl = String(r.result || "");
                      const comma = dataUrl.indexOf(",");
                      setAttachedImg({
                        dataUrl,
                        base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
                        mime: f.type || "image/png"
                      });
                    };
                    r.readAsDataURL(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  title="Enviar foto de referência"
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    isDark
                      ? "border-white/12 bg-white/[0.04] hover:bg-white/10"
                      : "border-black/10 bg-[#f4f5f7] hover:bg-[#e8eaef]"
                  }`}
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Peça algo para ${activeAgent.name}...`}
                  className={`h-10 flex-1 rounded-xl border px-3.5 text-[13px] outline-none ${
                    isDark
                      ? "border-white/12 bg-[#0e1016] text-white placeholder:text-white/40"
                      : "border-black/10 bg-[#f4f5f7] text-[#172b4d] placeholder:text-black/40"
                  }`}
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold text-white disabled:opacity-45"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>Enviar</span>
                </button>
              </div>
            </form>
          </>
        )}

        {/* 2. NAVEGADOR DE ARQUIVOS DO COMPUTADOR */}
        {section === "files" && (
          <div className="flex h-full flex-col overflow-hidden">
            <header
              className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 ${
                isDark ? "border-white/[0.08] bg-[#14171e]" : "border-black/[0.08] bg-white"
              }`}
            >
              <div>
                <h2 className="text-[14px] font-bold">
                  Arquivos do seu computador ({bridgeAvailable ? "Bridge Local Ativo" : "Host Local"})
                </h2>
                <p className="truncate font-mono text-[10.5px] opacity-55">{currentDir || "Carregando..."}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {parentDir && (
                  <button
                    type="button"
                    onClick={() => void loadDirectory(parentDir)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      isDark ? "border-white/15 hover:bg-white/10" : "border-black/10 hover:bg-black/5"
                    }`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar</span>
                  </button>
                )}
                {fsRoots.map((r) => (
                  <button
                    key={r.path}
                    type="button"
                    onClick={() => void loadDirectory(r.path)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      currentDir === r.path
                        ? "bg-[var(--user-accent,#0a84ff)] text-white"
                        : isDark
                          ? "bg-white/[0.06] hover:bg-white/12"
                          : "bg-black/[0.05] hover:bg-black/10"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </header>

            {fsToast && (
              <div className="bg-emerald-500/15 px-5 py-2 text-[12px] font-semibold text-emerald-500">
                {fsToast}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4">
              {fsLoading ? (
                <div className="py-12 text-center text-[12px] opacity-60">Lendo pasta...</div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {fsItems.map((item) => (
                    <div
                      key={item.path}
                      onClick={() => {
                        if (item.isDir) void loadDirectory(item.path);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                        item.isDir ? "cursor-pointer" : ""
                      } ${
                        isDark
                          ? "border-white/[0.08] bg-[#151821] hover:border-white/20"
                          : "border-black/[0.08] bg-white hover:border-black/20"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {item.isDir ? (
                          <Folder className="h-4 w-4 shrink-0 text-amber-400" />
                        ) : (
                          <File className="h-4 w-4 shrink-0 text-sky-400" />
                        )}
                        <span className="truncate text-[12px] font-medium">{item.name}</span>
                      </div>
                      {!item.isDir && (
                        <button
                          type="button"
                          onClick={() => void openFileOnComputer(item)}
                          title="Abrir este arquivo direto no seu computador"
                          style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-semibold text-white hover:opacity-90"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Abrir</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. MCP HUB (CLAUDE / ANTIGRAVITY / CURSOR) */}
        {section === "mcp" && (
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div
              className={`rounded-2xl border p-4 ${
                isDark ? "border-white/[0.08] bg-[#151821]" : "border-black/[0.08] bg-white"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h2 className="text-[15px] font-bold">Conectar Claude Desktop / Antigravity / Cursor via MCP</h2>
                  <p className="text-[11.5px] opacity-65">
                    Os 5 apps ArtCraft já têm servidor MCP nativo! Cole o JSON abaixo no seu Claude Desktop (`claude_desktop_config.json`) ou IDE para a IA criar e editar arquivos direto nos apps.
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setMcpOs("windows")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      mcpOs === "windows" ? "bg-[var(--user-accent,#0a84ff)] text-white" : "opacity-60"
                    }`}
                  >
                    Windows
                  </button>
                  <button
                    type="button"
                    onClick={() => setMcpOs("mac")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      mcpOs === "mac" ? "bg-[var(--user-accent,#0a84ff)] text-white" : "opacity-60"
                    }`}
                  >
                    macOS
                  </button>
                </div>
              </div>

              <pre
                className={`max-h-[260px] overflow-auto rounded-xl p-3 font-mono text-[11px] select-text ${
                  isDark ? "bg-[#0b0c0e] text-emerald-300" : "bg-[#f4f5f7] text-[#172b4d]"
                }`}
              >
                {mcpJson}
              </pre>

              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(mcpJson);
                  setCopiedMcp(true);
                  window.setTimeout(() => setCopiedMcp(false), 2400);
                }}
                style={{ backgroundColor: copiedMcp ? "#10b981" : "var(--user-accent, #0a84ff)" }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-semibold text-white"
              >
                {copiedMcp ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedMcp ? "Configuração MCP copiada!" : "Copiar JSON do MCP"}</span>
              </button>
            </div>

            {/* Inspetor ao vivo das ferramentas MCP reais */}
            <div
              className={`rounded-2xl border p-4 ${
                isDark ? "border-white/[0.08] bg-[#151821]" : "border-black/[0.08] bg-white"
              }`}
            >
              <div className="mb-3 text-[13px] font-bold">
                Testar & Inspecionar ferramentas MCP reais instaladas
              </div>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {["photocraft", "pdfcraft", "figcraft", "effectcraft", "vectorcraft"].map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => void inspectMcp(slug)}
                    className={`rounded-xl px-3 py-1.5 text-[11.5px] font-semibold capitalize transition-colors ${
                      mcpInspectApp === slug && mcpTools.length > 0
                        ? "bg-[var(--user-accent,#0a84ff)] text-white"
                        : isDark
                          ? "bg-white/[0.07] hover:bg-white/15"
                          : "bg-black/[0.06] hover:bg-black/10"
                    }`}
                  >
                    {slug}
                  </button>
                ))}
              </div>

              {mcpLoading ? (
                <div className="flex items-center gap-2 py-4 text-[12px] opacity-65">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Consultando servidor MCP nativo...</span>
                </div>
              ) : mcpTools.length > 0 ? (
                <div className="grid max-h-[240px] grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {mcpTools.map((t) => (
                    <div
                      key={t.name}
                      className={`rounded-xl border px-3 py-2 ${
                        isDark ? "border-white/10 bg-[#0e1016]" : "border-black/10 bg-[#f4f5f7]"
                      }`}
                    >
                      <div className="font-mono text-[11px] font-bold text-sky-400">{t.name}</div>
                      {t.description && (
                        <div className="mt-0.5 text-[10.5px] opacity-65">{t.description}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11.5px] opacity-60">
                  Clique em um dos apps acima para listar em tempo real todas as ferramentas MCP que o Claude/Gemini pode chamar nele.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Modal Criar Novo Agente */}
        {createAgentOpen && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setCreateAgentOpen(false)}
          >
            <form
              onSubmit={handleCreateAgent}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-[400px] space-y-3 rounded-2xl border p-5 shadow-2xl ${
                isDark ? "border-white/15 bg-[#151821] text-white" : "border-black/10 bg-white text-[#172b4d]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold">Criar Novo Agente</span>
                <button type="button" onClick={() => setCreateAgentOpen(false)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={newAgentEmoji}
                  onChange={(e) => setNewAgentEmoji(e.target.value)}
                  className={`w-12 rounded-xl border text-center text-lg ${
                    isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                  }`}
                />
                <input
                  type="text"
                  autoFocus
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="Nome do agente..."
                  className={`flex-1 rounded-xl border px-3 py-2 text-[12.5px] ${
                    isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                  }`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newAgentProvider}
                  onChange={(e) => setNewAgentProvider(e.target.value as AiProvider)}
                  className={`rounded-xl border px-2.5 py-2 text-[12px] ${
                    isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                  }`}
                >
                  <option value="nano-banana">Nano Banana (Imagem)</option>
                  <option value="gemini">Gemini</option>
                  <option value="claude">Claude</option>
                  <option value="ollama">Ollama Local</option>
                </select>
                <select
                  value={newAgentTarget}
                  onChange={(e) => setNewAgentTarget(e.target.value)}
                  className={`rounded-xl border px-2.5 py-2 text-[12px] ${
                    isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                  }`}
                >
                  <option value="PhotoCraft">PhotoCraft</option>
                  <option value="FigCraft">FigCraft</option>
                  <option value="PdfCraft">PdfCraft</option>
                  <option value="VectorCraft">VectorCraft</option>
                  <option value="EffectCraft">EffectCraft</option>
                  <option value="Todos">Todos os Apps</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={newAgentPrompt}
                onChange={(e) => setNewAgentPrompt(e.target.value)}
                placeholder="Instruções do agente (estilo, função, foco)..."
                className={`w-full rounded-xl border p-2.5 text-[12px] ${
                  isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                }`}
              />
              <button
                type="submit"
                style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                className="w-full rounded-xl py-2 text-[12.5px] font-semibold text-white"
              >
                Salvar Agente
              </button>
            </form>
          </div>
        )}

        {/* Modal Configurar Chaves de IA (local por navegador) */}
        {keysOpen && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setKeysOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-[420px] space-y-3 rounded-2xl border p-5 shadow-2xl ${
                isDark ? "border-white/15 bg-[#151821] text-white" : "border-black/10 bg-white text-[#172b4d]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold">Chaves & IA Local (salvo só no seu navegador)</span>
                <button type="button" onClick={() => setKeysOpen(false)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold opacity-70">
                  Gemini / Nano Banana API Key
                </label>
                <input
                  type="password"
                  value={keys.geminiKey}
                  onChange={(e) => saveKeys({ ...keys, geminiKey: e.target.value })}
                  placeholder="AIza..."
                  className={`w-full rounded-xl border px-3 py-1.5 text-[12px] ${
                    isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                  }`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold opacity-70">
                  Claude (Anthropic) API Key
                </label>
                <input
                  type="password"
                  value={keys.claudeKey}
                  onChange={(e) => saveKeys({ ...keys, claudeKey: e.target.value })}
                  placeholder="sk-ant-..."
                  className={`w-full rounded-xl border px-3 py-1.5 text-[12px] ${
                    isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                  }`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold opacity-70">Ollama URL</label>
                  <input
                    type="text"
                    value={keys.ollamaUrl}
                    onChange={(e) => saveKeys({ ...keys, ollamaUrl: e.target.value })}
                    className={`w-full rounded-xl border px-3 py-1.5 text-[12px] ${
                      isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold opacity-70">Modelo Ollama</label>
                  <input
                    type="text"
                    value={keys.ollamaModel}
                    onChange={(e) => saveKeys({ ...keys, ollamaModel: e.target.value })}
                    className={`w-full rounded-xl border px-3 py-1.5 text-[12px] ${
                      isDark ? "border-white/15 bg-[#0e1016]" : "border-black/15 bg-[#f4f5f7]"
                    }`}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKeysOpen(false)}
                style={{ backgroundColor: "var(--user-accent, #0a84ff)" }}
                className="w-full rounded-xl py-2 text-[12.5px] font-semibold text-white"
              >
                Concluir
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
