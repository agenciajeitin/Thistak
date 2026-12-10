import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ARTCRAFT_BINS: Record<string, { name: string; gui: string; cli: string }> = {
  photocraft: {
    name: "PhotoCraft",
    gui: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft.exe",
    cli: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft-cli.exe"
  },
  effectcraft: {
    name: "EffectCraft",
    gui: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft.exe",
    cli: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft-cli.exe"
  },
  vectorcraft: {
    name: "VectorCraft",
    gui: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft.exe",
    cli: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft-cli.exe"
  },
  pdfcraft: {
    name: "PdfCraft",
    gui: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft.exe",
    cli: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft-cli.exe"
  },
  figcraft: {
    name: "FigCraft",
    gui: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft.exe",
    cli: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft-cli.exe"
  }
};

function queryMcpTools(cliPath: string): Promise<Array<{ name: string; description?: string }>> {
  return new Promise((resolve) => {
    const child = spawn(cliPath, ["mcp"], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    let buffer = "";
    let settled = false;

    const finish = (tools: Array<{ name: string; description?: string }>) => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // ignora
      }
      resolve(tools);
    };

    const timer = setTimeout(() => finish([]), 6000);

    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) continue;
        try {
          const msg = JSON.parse(trimmed) as {
            id?: number;
            result?: { tools?: Array<{ name: string; description?: string }> };
          };
          if (msg.id === 2 && Array.isArray(msg.result?.tools)) {
            clearTimeout(timer);
            finish(
              msg.result.tools.map((t) => ({
                name: t.name,
                description: (t.description || "").slice(0, 140)
              }))
            );
            return;
          }
        } catch {
          // ignora linha parcial
        }
      }
    });

    child.on("error", () => {
      clearTimeout(timer);
      finish([]);
    });

    const initReq = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "thistakOS", version: "1.0.0" }
      }
    });
    const listReq = JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {}
    });

    try {
      child.stdin.write(initReq + "\n");
      child.stdin.write(listReq + "\n");
    } catch {
      clearTimeout(timer);
      finish([]);
    }
  });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const fsMode = searchParams.get("fs");

  if (fsMode === "roots") {
    const home = os.homedir();
    const candidates = [
      { label: "Início", path: home },
      { label: "Área de Trabalho", path: path.join(home, "Desktop") },
      { label: "Documentos", path: path.join(home, "Documents") },
      { label: "OneDrive · Documentos", path: path.join(home, "OneDrive", "Documentos") },
      { label: "Downloads", path: path.join(home, "Downloads") },
      { label: "Imagens", path: path.join(home, "Pictures") }
    ].filter((r) => fs.existsSync(r.path));

    return NextResponse.json({ ok: true, roots: candidates }, { headers: { "Cache-Control": "no-store" } });
  }

  if (fsMode === "list") {
    const dir = searchParams.get("dir") || os.homedir();
    if (!fs.existsSync(dir)) {
      return NextResponse.json({ ok: false, error: "Pasta não encontrada" }, { status: 404 });
    }
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 200);
      const items: Array<{
        name: string;
        path: string;
        isDir: boolean;
        ext: string;
        size: number;
        mtimeMs: number;
      }> = [];
      for (const ent of entries) {
        if (ent.name.startsWith(".")) continue;
        const full = path.join(dir, ent.name);
        try {
          const st = fs.statSync(full);
          items.push({
            name: ent.name,
            path: full,
            isDir: ent.isDirectory(),
            ext: ent.isDirectory() ? "" : path.extname(ent.name).toLowerCase(),
            size: ent.isDirectory() ? 0 : st.size,
            mtimeMs: st.mtimeMs
          });
        } catch {
          // sem permissão
        }
      }
      items.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
      return NextResponse.json(
        {
          ok: true,
          dir,
          parent: path.dirname(dir) !== dir ? path.dirname(dir) : null,
          items
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch {
      return NextResponse.json({ ok: false, error: "Sem permissão para listar esta pasta." }, { status: 403 });
    }
  }

  return NextResponse.json({ ok: true, apps: Object.keys(ARTCRAFT_BINS) });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "fs-open" | "mcp-tools" | "chat";
      path?: string;
      app?: string;
      provider?: "gemini" | "nano-banana" | "claude" | "ollama";
      apiKey?: string;
      ollamaUrl?: string;
      ollamaModel?: string;
      systemPrompt?: string;
      prompt?: string;
      imageBase64?: string;
      imageMime?: string;
    };

    if (body.action === "fs-open") {
      const filePath = String(body.path || "");
      const withApp = String(body.app || "").toLowerCase();
      if (!filePath || !fs.existsSync(filePath)) {
        return NextResponse.json({ ok: false, error: "Arquivo não encontrado" }, { status: 404 });
      }
      const bin = ARTCRAFT_BINS[withApp];
      if (bin && fs.existsSync(bin.gui)) {
        const child = spawn(bin.gui, [filePath], { detached: true, stdio: "ignore", windowsHide: false });
        child.unref();
        return NextResponse.json({ ok: true, openedWith: bin.name });
      }
      const child = spawn("cmd", ["/c", "start", "", filePath], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
      });
      child.unref();
      return NextResponse.json({ ok: true, openedWith: "sistema" });
    }

    if (body.action === "mcp-tools") {
      const slug = String(body.app || "photocraft").toLowerCase();
      const bin = ARTCRAFT_BINS[slug];
      if (!bin || !fs.existsSync(bin.cli)) {
        return NextResponse.json({ ok: false, error: `CLI de ${slug} não encontrado.` }, { status: 404 });
      }
      const tools = await queryMcpTools(bin.cli);
      return NextResponse.json({ ok: true, app: bin.name, count: tools.length, tools });
    }

    if (body.action === "chat") {
      const provider = body.provider || "gemini";
      const prompt = String(body.prompt || "").trim();
      const systemPrompt = String(
        body.systemPrompt ||
          "Você é um assistente criativo integrado ao thistakOS e à suíte ArtCraft (PhotoCraft, EffectCraft, VectorCraft, PdfCraft, FigCraft). Responda em português de forma clara e criativa."
      );

      if (!prompt) {
        return NextResponse.json({ ok: false, error: "Digite um pedido para o agente." }, { status: 400 });
      }

      // 1. Gemini / Nano Banana (Texto + Multimodal + Geração de Imagem!)
      if (provider === "gemini" || provider === "nano-banana") {
        const key = (body.apiKey || process.env.GEMINI_API_KEY || "").trim();
        if (!key) {
          return NextResponse.json({
            ok: false,
            needsKey: true,
            error: "Informe sua GEMINI_API_KEY nas configurações do agente para usar Gemini / Nano Banana."
          });
        }

        const isImageGen = provider === "nano-banana";
        const model = isImageGen ? "gemini-2.5-flash-image" : "gemini-2.5-flash";
        const parts: Array<Record<string, unknown>> = [];
        if (body.imageBase64 && body.imageMime) {
          parts.push({
            inlineData: { mimeType: body.imageMime, data: body.imageBase64 }
          });
        }
        parts.push({ text: isImageGen ? prompt : `${systemPrompt}\n\nPedido do usuário: ${prompt}` });

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            key
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              ...(isImageGen
                ? { generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }
                : {})
            })
          }
        );

        const data = (await res.json()) as {
          error?: { message?: string };
          candidates?: Array<{
            content?: {
              parts?: Array<{
                text?: string;
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }>;
        };

        if (!res.ok || data.error) {
          return NextResponse.json({
            ok: false,
            error: data.error?.message || `Erro Gemini (${res.status})`
          });
        }

        const outParts = data.candidates?.[0]?.content?.parts || [];
        const textOut = outParts
          .map((p) => p.text || "")
          .filter(Boolean)
          .join("\n\n");
        const imgPart = outParts.find((p) => p.inlineData?.data);

        return NextResponse.json({
          ok: true,
          reply: textOut || (imgPart ? "Arte gerada com Nano Banana!" : "Sem resposta."),
          generatedImageBase64: imgPart?.inlineData?.data || null,
          generatedImageMime: imgPart?.inlineData?.mimeType || null
        });
      }

      // 2. Claude (Anthropic API)
      if (provider === "claude") {
        const key = (body.apiKey || process.env.ANTHROPIC_API_KEY || "").trim();
        if (!key) {
          return NextResponse.json({
            ok: false,
            needsKey: true,
            error: "Informe sua chave da API do Claude (Anthropic) nas configurações do agente."
          });
        }

        const content: Array<Record<string, unknown>> = [];
        if (body.imageBase64 && body.imageMime) {
          content.push({
            type: "image",
            source: { type: "base64", media_type: body.imageMime, data: body.imageBase64 }
          });
        }
        content.push({ type: "text", text: prompt });

        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01"
          },
          body: JSON.stringify({
            model: "claude-3-5-sonnet-latest",
            max_tokens: 1500,
            system: systemPrompt,
            messages: [{ role: "user", content }]
          })
        });

        const data = (await res.json()) as {
          error?: { message?: string };
          content?: Array<{ text?: string }>;
        };
        if (!res.ok || data.error) {
          return NextResponse.json({
            ok: false,
            error: data.error?.message || `Erro Claude (${res.status})`
          });
        }
        const reply = (data.content || []).map((c) => c.text || "").join("\n\n");
        return NextResponse.json({ ok: true, reply });
      }

      // 3. Ollama Local (IA rodando 100% no computador!)
      if (provider === "ollama") {
        const baseUrl = (body.ollamaUrl || "http://127.0.0.1:11434").replace(/\/$/, "");
        const model = body.ollamaModel || "llama3.2";
        const res = await fetch(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            stream: false,
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: prompt,
                ...(body.imageBase64 ? { images: [body.imageBase64] } : {})
              }
            ]
          })
        });
        const data = (await res.json()) as { message?: { content?: string }; error?: string };
        if (!res.ok || data.error) {
          return NextResponse.json({
            ok: false,
            error: data.error || `Ollama indisponível em ${baseUrl}`
          });
        }
        return NextResponse.json({ ok: true, reply: data.message?.content || "" });
      }
    }

    return NextResponse.json({ ok: false, error: "Ação inválida" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Erro interno" },
      { status: 500 }
    );
  }
}
