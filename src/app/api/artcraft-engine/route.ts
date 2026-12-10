import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

const CLI_PATHS: Record<string, string> = {
  photocraft: "C:\\Program Files\\ArtCraft\\PhotoCraft\\photocraft-cli.exe",
  effectcraft: "C:\\Program Files\\ArtCraft\\EffectCraft\\effectcraft-cli.exe",
  vectorcraft: "C:\\Program Files\\ArtCraft\\VectorCraft\\vectorcraft-cli.exe",
  pdfcraft: "C:\\Program Files\\ArtCraft\\PdfCraft\\pdfcraft-cli.exe",
  figcraft: "C:\\Program Files\\ArtCraft\\FigCraft\\figcraft-cli.exe"
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  if (searchParams.get("download") === "bridge") {
    const bridgePath = path.join(process.cwd(), "scripts", "thistak-bridge.mjs");
    if (!fs.existsSync(bridgePath)) {
      return NextResponse.json({ ok: false, error: "Bridge script não encontrado" }, { status: 404 });
    }
    const content = fs.readFileSync(bridgePath, "utf8");
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Content-Disposition": 'attachment; filename="thistak-bridge.mjs"',
        "Cache-Control": "no-store"
      }
    });
  }

  const available: Record<string, boolean> = {};
  for (const [slug, cliPath] of Object.entries(CLI_PATHS)) {
    available[slug] = fs.existsSync(cliPath);
  }
  return NextResponse.json(
    {
      ok: true,
      engine: "host-rust-cli",
      cpus: os.cpus().length,
      memoryGb: Math.round(os.totalmem() / 1024 ** 3),
      available
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  let tmpDir: string | null = null;
  try {
    const body = (await req.json()) as {
      app?: string;
      action?: string;
      format?: string;
      page?: number;
      dpi?: number;
      files?: Array<{ name?: string; base64?: string }>;
    };

    const slug = String(body.app || "").toLowerCase();
    const action = String(body.action || "");
    const cli = CLI_PATHS[slug];

    if (!cli || !fs.existsSync(cli)) {
      return NextResponse.json(
        { ok: false, error: `Motor nativo ${slug}-cli não encontrado no servidor.` },
        { status: 404 }
      );
    }

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `thistak-srv-${slug}-`));
    const startedAt = Date.now();
    const writtenFiles: string[] = [];

    if (Array.isArray(body.files)) {
      for (let i = 0; i < body.files.length; i++) {
        const f = body.files[i];
        if (!f?.base64) continue;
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
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          text: stdout.trim()
        });
      }
      if (action === "convert" && firstFile) {
        const fmt = String(body.format || "webp")
          .replace(/[^a-z0-9]/gi, "")
          .toLowerCase();
        const outPath = path.join(tmpDir, `output.${fmt}`);
        await execFileAsync(cli, ["convert", firstFile, outPath], { timeout: 45_000 });
        const buf = fs.readFileSync(outPath);
        const origStem = path.parse(firstFile).name.replace(/^\d+-/, "");
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: `${origStem}.${fmt}`,
          outputMime: fmt === "jpg" || fmt === "jpeg" ? "image/jpeg" : `image/${fmt}`,
          outputBase64: buf.toString("base64")
        });
      }
      if (action === "commands") {
        const { stdout } = await execFileAsync(cli, ["commands"], { timeout: 15_000 });
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          text: stdout.trim()
        });
      }
    }

    if (slug === "pdfcraft") {
      if (action === "info" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["info", firstFile], { timeout: 30_000 });
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          text: stdout.trim()
        });
      }
      if (action === "text" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["text", firstFile], { timeout: 30_000 });
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          text: stdout.trim()
        });
      }
      if (action === "render" && firstFile) {
        const page = Math.max(1, Number(body.page || 1));
        const dpi = Math.max(72, Math.min(300, Number(body.dpi || 144)));
        const outPath = path.join(tmpDir, `page-${page}.png`);
        await execFileAsync(
          cli,
          ["render", firstFile, "--page", String(page), "--dpi", String(dpi), "--out", outPath],
          { timeout: 45_000 }
        );
        const buf = fs.readFileSync(outPath);
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: `pagina-${page}.png`,
          outputMime: "image/png",
          outputBase64: buf.toString("base64")
        });
      }
      if (action === "combine" && writtenFiles.length >= 2) {
        const outPath = path.join(tmpDir, "combinado.pdf");
        await execFileAsync(cli, ["combine", ...writtenFiles, "--out", outPath], {
          timeout: 45_000
        });
        const buf = fs.readFileSync(outPath);
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: "combinado.pdf",
          outputMime: "application/pdf",
          outputBase64: buf.toString("base64")
        });
      }
    }

    if (slug === "figcraft") {
      if (action === "info" && firstFile) {
        const { stdout } = await execFileAsync(cli, ["info", firstFile], { timeout: 30_000 });
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          text: stdout.trim()
        });
      }
      if (action === "render" && firstFile) {
        const outPath = path.join(tmpDir, "preview.png");
        await execFileAsync(cli, ["render", firstFile, "--out", outPath], { timeout: 45_000 });
        const buf = fs.readFileSync(outPath);
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          outputName: "figcraft-preview.png",
          outputMime: "image/png",
          outputBase64: buf.toString("base64")
        });
      }
      if (action === "commands") {
        const { stdout } = await execFileAsync(cli, ["commands"], { timeout: 15_000 });
        return NextResponse.json({
          ok: true,
          durationMs: Date.now() - startedAt,
          text: stdout.trim()
        });
      }
    }

    if (slug === "effectcraft" || slug === "vectorcraft") {
      const args = action === "info" ? ["info"] : ["commands"];
      const { stdout } = await execFileAsync(cli, args, { timeout: 20_000 });
      return NextResponse.json({
        ok: true,
        durationMs: Date.now() - startedAt,
        text: stdout.trim()
      });
    }

    return NextResponse.json(
      { ok: false, error: `Ação "${action}" inválida ou arquivo ausente para ${slug}.` },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Erro ao executar motor nativo" },
      { status: 500 }
    );
  } finally {
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignora
      }
    }
  }
}
