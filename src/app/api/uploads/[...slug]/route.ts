import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml"
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  try {
    const { slug } = await context.params;
    if (!Array.isArray(slug) || slug.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const dataRoot = process.env.THISTAK_DATA_ROOT?.trim() || process.cwd();
    const baseDir = path.resolve(dataRoot, "public", "uploads");
    const targetPath = path.resolve(baseDir, ...slug);

    if (!targetPath.startsWith(baseDir + path.sep)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const fileBuf = await readFile(targetPath);
    const ext = path.extname(targetPath).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || "application/octet-stream";

    return new NextResponse(fileBuf, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
