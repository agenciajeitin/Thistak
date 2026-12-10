import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg"
};

const MAX_BYTES = 12 * 1024 * 1024; // 12MB

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Arquivo de imagem ausente." }, { status: 400 });
    }

    const ext = ALLOWED_EXT[file.type] || "png";
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Imagem excede o limite de 12MB." }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const dataRoot = process.env.THISTAK_DATA_ROOT?.trim() || process.cwd();
    const uploadDir = path.join(dataRoot, "public", "uploads", "board");
    await mkdir(uploadDir, { recursive: true });

    const filename = `img-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
    const fullPath = path.join(uploadDir, filename);
    await writeFile(fullPath, buffer);

    return NextResponse.json({
      url: `/uploads/board/${filename}`,
      name: file.name || filename
    });
  } catch {
    return NextResponse.json({ error: "Falha ao salvar imagem." }, { status: 500 });
  }
}
