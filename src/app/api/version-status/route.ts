import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

export type VersionSyncStatus = "pending" | "updated" | "synced";

interface ReleaseMeta {
  version: string;
  releasedAt: number;
  acknowledged?: boolean;
}

const RECENT_RELEASE_WINDOW_MS = 20 * 60 * 1000; // 20 minutos em verde ("Atualizado") antes de ficar azul ("Sem alterações")

function getRepoRoot(): string {
  return process.env.THISTAK_DATA_ROOT?.trim() || process.cwd();
}

function getReleaseMetaPath(): string {
  return path.join(getRepoRoot(), "data", "release-meta.json");
}

async function runGit(args: string[], cwd: string): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd,
    timeout: 3000,
    windowsHide: true
  });
  return stdout.trim();
}

async function readReleaseMeta(): Promise<ReleaseMeta | null> {
  try {
    const raw = await readFile(getReleaseMetaPath(), "utf-8");
    const parsed = JSON.parse(raw) as Partial<ReleaseMeta>;
    if (typeof parsed.version === "string" && typeof parsed.releasedAt === "number") {
      return {
        version: parsed.version,
        releasedAt: parsed.releasedAt,
        acknowledged: Boolean(parsed.acknowledged)
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET() {
  const root = getRepoRoot();
  const env = process.env.NEXT_PUBLIC_THISTAK_ENV === "test" ? "test" : "prod";

  let version = "v1.0.0";
  let branch = "dev";
  let dirtyFiles = 0;
  let commitsAhead = 0;

  try {
    const tag = await runGit(["describe", "--tags", "--abbrev=0", "main"], root);
    if (tag) version = tag;
  } catch {
    try {
      const anyTag = await runGit(["describe", "--tags", "--abbrev=0"], root);
      if (anyTag) version = anyTag;
    } catch {
      // mantém v1.0.0
    }
  }

  try {
    const b = await runGit(["rev-parse", "--abbrev-ref", "HEAD"], root);
    if (b) branch = b;
  } catch {
    // mantém dev
  }

  try {
    const porcelain = await runGit(["status", "--porcelain"], root);
    dirtyFiles = porcelain
      ? porcelain
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean).length
      : 0;
  } catch {
    dirtyFiles = 0;
  }

  try {
    const aheadStr = await runGit(["rev-list", "--count", "main..HEAD"], root);
    const parsed = Number.parseInt(aheadStr, 10);
    commitsAhead = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    commitsAhead = 0;
  }

  const meta = await readReleaseMeta();
  const hasChanges = dirtyFiles > 0 || commitsAhead > 0;

  let status: VersionSyncStatus;
  if (hasChanges) {
    // Qualquer edição ou commit em dev que ainda não foi liberado na main -> Amarelo (mantendo o mesmo número da versão!)
    status = "pending";
  } else if (
    meta &&
    meta.version === version &&
    !meta.acknowledged &&
    Date.now() - meta.releasedAt < RECENT_RELEASE_WINDOW_MS
  ) {
    // Recém-liberado e sem novas alterações -> Verde ("Atualizado")
    status = "updated";
  } else {
    // Já atualizado anteriormente e sem alterações -> Azul ("Sem alterações")
    status = "synced";
  }

  return NextResponse.json(
    {
      ok: true,
      env,
      version,
      branch,
      status,
      dirtyFiles,
      commitsAhead,
      releasedAt: meta?.releasedAt ?? null
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { action?: string };
    if (body.action === "ack") {
      const meta = await readReleaseMeta();
      if (meta) {
        const metaPath = getReleaseMetaPath();
        await mkdir(path.dirname(metaPath), { recursive: true });
        await writeFile(
          metaPath,
          JSON.stringify({ ...meta, acknowledged: true }, null, 2),
          "utf-8"
        );
      }
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false }, { status: 400 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
