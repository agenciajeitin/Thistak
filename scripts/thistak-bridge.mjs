#!/usr/bin/env node
/**
 * thistakOS Local Bridge Agent (Windows & macOS)
 * ------------------------------------------------------------------
 * Roda localmente em http://127.0.0.1:4789 usando 100% do hardware
 * do seu computador (CPU/GPU), permitindo ao thistakOS no navegador:
 *  1. Abrir PhotoCraft, EffectCraft, VectorCraft, PdfCraft e FigCraft
 *     sem pedir autorização de protocolo no navegador.
 *  2. Executar os motores nativos em Rust (*-cli) localmente.
 *  3. Servir de base para agentes de IA via MCP e --control.
 *
 * Uso: node thistak-bridge.mjs
 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.THISTAK_BRIDGE_PORT || 4789);
const IS_MAC = process.platform === "darwin";
const IS_WIN = process.platform === "win32";

const APP_DEFS = {
  photocraft: {
    name: "PhotoCraft",
    winGui: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft.exe",
    winCli: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft-cli.exe",
    macApp: "PhotoCraft.app",
    macCliNames: ["photocraft-cli"]
  },
  effectcraft: {
    name: "EffectCraft",
    winGui: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft.exe",
    winCli: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft-cli.exe",
    macApp: "EffectCraft.app",
    macCliNames: ["effectcraft-cli"]
  },
  vectorcraft: {
    name: "VectorCraft",
    winGui: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft.exe",
    winCli: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft-cli.exe",
    macApp: "VectorCraft.app",
    macCliNames: ["vectorcraft-cli"]
  },
  pdfcraft: {
    name: "PdfCraft",
    winGui: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft.exe",
    winCli: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft-cli.exe",
    macApp: "PdfCraft.app",
    macCliNames: ["pdfcraft-cli"]
  },
  figcraft: {
    name: "FigCraft",
    winGui: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft.exe",
    winCli: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft-cli.exe",
    macApp: "FigCraft.app",
    macCliNames: ["figcraft-cli"]
  }
};

function resolveAppBinaries(slug) {
  const def = APP_DEFS[slug];
  if (!def) return { gui: null, cli: null };

  if (IS_WIN) {
    return {
      gui: fs.existsSync(def.winGui) ? def.winGui : null,
      cli: fs.existsSync(def.winCli) ? def.winCli : null
    };
  }

  if (IS_MAC) {
    const appCandidates = [
      path.join("/Applications", def.macApp),
      path.join("/Applications/ArtCraft", def.macApp),
      path.join(os.homedir(), "Applications", def.macApp)
    ];
    const gui = appCandidates.find((p) => fs.existsSync(p)) || null;
    let cli = null;
    if (gui) {
      for (const name of def.macCliNames) {
        const c1 = path.join(gui, "Contents/MacOS", name);
        const c2 = path.join(gui, "Contents/Resources", name);
        if (fs.existsSync(c1)) {
          cli = c1;
          break;
        }
        if (fs.existsSync(c2)) {
          cli = c2;
          break;
        }
      }
    }
    return { gui, cli };
  }

  return { gui: null, cli: null };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Private-Network": "true",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 64 * 1024 * 1024) throw new Error("Payload excede 64MB");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function runArtCraftTask(slug, action, payload) {
  const { cli } = resolveAppBinaries(slug);
  if (!cli) {
    throw new Error(`CLI nativo de ${slug} não encontrado neste computador.`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `thistak-${slug}-`));
  const startedAt = Date.now();

  try {
    const writtenFiles = [];
    if (Array.isArray(payload.files)) {
      for (let i = 0; i < payload.files.length; i++) {
        const f = payload.files[i];
        const safeName = path.basename(f.name || `input-${i}`);
        const full = path.join(tmpDir, `${i}-${safeName}`);
        fs.writeFileSync(full, Buffer.from(f.base64, "base64"));
        writtenFiles.push(full);
      }
    }

    const firstFile = writtenFiles[0];

    if (slug === "photocraft") {
      if (action === "info" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["info", firstFile], { timeout: 30_000 });
        return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
      }
      if (action === "convert" && firstFile) {
        const fmt = String(payload.format || "webp").replace(/[^a-z0-9]/gi, "").toLowerCase();
        const outPath = path.join(tmpDir, `output.${fmt}`);
        await execFileAsync(cli, ["convert", firstFile, outPath], { timeout: 45_000 });
        const buf = fs.readFileSync(outPath);
        return {
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: `${path.parse(firstFile).name.replace(/^\d+-/, "")}.${fmt}`,
          outputMime: fmt === "jpg" || fmt === "jpeg" ? "image/jpeg" : `image/${fmt}`,
          outputBase64: buf.toString("base64")
        };
      }
      if (action === "commands") {
        const { stdout } = await execFileAsync(cli, ["commands"], { timeout: 15_000 });
        return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
      }
    }

    if (slug === "pdfcraft") {
      if (action === "info" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["info", firstFile], { timeout: 30_000 });
        return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
      }
      if (action === "text" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["text", firstFile], { timeout: 30_000 });
        return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
      }
      if (action === "render" && firstFile) {
        const page = Math.max(1, Number(payload.page || 1));
        const dpi = Math.max(72, Math.min(300, Number(payload.dpi || 144)));
        const outPath = path.join(tmpDir, `page-${page}.png`);
        await execFileAsync(cli, ["render", firstFile, "--page", String(page), "--dpi", String(dpi), "--out", outPath], {
          timeout: 45_000
        });
        const buf = fs.readFileSync(outPath);
        return {
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: `pagina-${page}.png`,
          outputMime: "image/png",
          outputBase64: buf.toString("base64")
        };
      }
      if (action === "combine" && writtenFiles.length >= 2) {
        const outPath = path.join(tmpDir, "combinado.pdf");
        await execFileAsync(cli, ["combine", ...writtenFiles, "--out", outPath], { timeout: 45_000 });
        const buf = fs.readFileSync(outPath);
        return {
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: "combinado.pdf",
          outputMime: "application/pdf",
          outputBase64: buf.toString("base64")
        };
      }
    }

    if (slug === "figcraft") {
      if (action === "info" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["info", firstFile], { timeout: 30_000 });
        return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
      }
      if (action === "render" && firstFile) {
        const outPath = path.join(tmpDir, "preview.png");
        await execFileAsync(cli, ["render", firstFile, "--out", outPath], { timeout: 45_000 });
        const buf = fs.readFileSync(outPath);
        return {
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: "figcraft-preview.png",
          outputMime: "image/png",
          outputBase64: buf.toString("base64")
        };
      }
      if (action === "commands") {
        const { stdout } = await execFileAsync(cli, ["commands"], { timeout: 15_000 });
        return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
      }
    }

    if (slug === "effectcraft" || slug === "vectorcraft") {
      const args = action === "info" ? ["info"] : ["commands"];
      const { stdout } = await execFileAsync(cli, args, { timeout: 20_000 });
      return { ok: true, durationMs: Date.now() - startedAt, text: stdout.trim() };
    }

    throw new Error(`Ação "${action}" não suportada para ${slug}.`);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignora
    }
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Private-Network": "true"
    });
    res.end();
    return;
  }

  try {
    if (req.method === "GET" && req.url === "/health") {
      const installed = {};
      for (const slug of Object.keys(APP_DEFS)) {
        const bins = resolveAppBinaries(slug);
        installed[slug] = { gui: Boolean(bins.gui), cli: Boolean(bins.cli) };
      }
      sendJson(res, 200, {
        ok: true,
        bridge: "thistakOS Local Bridge",
        os: IS_MAC ? "mac" : IS_WIN ? "windows" : process.platform,
        hostname: os.hostname(),
        cpus: os.cpus().length,
        memoryGb: Math.round(os.totalmem() / (1024 ** 3)),
        installed
      });
      return;
    }

    if (req.method === "GET" && req.url === "/fs/roots") {
      const home = os.homedir();
      const candidates = [
        { label: "Início", path: home },
        { label: "Área de Trabalho", path: path.join(home, "Desktop") },
        { label: "Documentos", path: path.join(home, "Documents") },
        { label: "Downloads", path: path.join(home, "Downloads") },
        { label: "Imagens", path: path.join(home, "Pictures") }
      ].filter((r) => fs.existsSync(r.path));
      sendJson(res, 200, { ok: true, roots: candidates });
      return;
    }

    if (req.method === "GET" && req.url?.startsWith("/fs/list")) {
      const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
      const dir = u.searchParams.get("dir") || os.homedir();
      if (!fs.existsSync(dir)) {
        sendJson(res, 404, { ok: false, error: "Pasta não encontrada" });
        return;
      }
      const entries = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 200);
      const items = [];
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
          // ignora arquivos sem permissão
        }
      }
      items.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
      sendJson(res, 200, {
        ok: true,
        dir,
        parent: path.dirname(dir) !== dir ? path.dirname(dir) : null,
        items
      });
      return;
    }

    if (req.method === "POST" && req.url === "/fs/open") {
      const body = await readBody(req);
      const filePath = String(body.path || "");
      const withApp = String(body.app || "").toLowerCase();
      if (!filePath || !fs.existsSync(filePath)) {
        sendJson(res, 404, { ok: false, error: "Arquivo não encontrado" });
        return;
      }
      if (withApp && APP_DEFS[withApp]) {
        const { gui } = resolveAppBinaries(withApp);
        if (gui) {
          const child = IS_MAC
            ? spawn("open", ["-a", gui, filePath], { detached: true, stdio: "ignore" })
            : spawn(gui, [filePath], { detached: true, stdio: "ignore", windowsHide: false });
          child.unref();
          sendJson(res, 200, { ok: true, openedWith: APP_DEFS[withApp].name });
          return;
        }
      }
      const child = IS_MAC
        ? spawn("open", [filePath], { detached: true, stdio: "ignore" })
        : spawn("cmd", ["/c", "start", "", filePath], { detached: true, stdio: "ignore", windowsHide: true });
      child.unref();
      sendJson(res, 200, { ok: true, openedWith: "sistema" });
      return;
    }

    if (req.method === "POST" && req.url === "/launch") {
      const body = await readBody(req);
      const slug = String(body.app || "").toLowerCase();
      const { gui } = resolveAppBinaries(slug);
      if (!gui) {
        sendJson(res, 404, { ok: false, error: `${slug} não encontrado neste computador.` });
        return;
      }
      const child = IS_MAC
        ? spawn("open", ["-a", gui], { detached: true, stdio: "ignore" })
        : spawn(gui, [], { detached: true, stdio: "ignore", windowsHide: false });
      child.unref();
      sendJson(res, 200, { ok: true, launched: APP_DEFS[slug].name });
      return;
    }

    if (req.method === "POST" && req.url === "/run") {
      const body = await readBody(req);
      const slug = String(body.app || "").toLowerCase();
      const action = String(body.action || "");
      const result = await runArtCraftTask(slug, action, body);
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { ok: false, error: "Rota não encontrada" });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : "Erro interno no Bridge"
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`\n⚡ thistakOS Local Bridge ativo em http://127.0.0.1:${PORT}`);
  console.log(`   Sistema: ${IS_MAC ? "macOS" : IS_WIN ? "Windows" : process.platform} · ${os.cpus().length} cores · ${Math.round(os.totalmem() / (1024 ** 3))}GB RAM`);
  console.log("   Mantenha este terminal aberto para usar seu hardware local no thistakOS.\n");
});
