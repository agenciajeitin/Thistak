import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface GifStickerResult {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
}

const GIPHY_API_KEY = process.env.GIPHY_API_KEY || "sXpGFDGZs0Dv1mmNFvYaGUvYwKX0PWIh";

// Fallback caso a internet/GIPHY esteja momentaneamente indisponível
const CURATED_STICKERS: Array<GifStickerResult & { tags: string }> = [
  { id: "noto-sparkles", title: "Brilhos", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/2728/512.gif", previewUrl: "https://fonts.gstatic.com/s/e/notoemoji/latest/2728/512.gif", tags: "estrela brilho sparkles fofo star" },
  { id: "noto-fire", title: "Fogo", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif", previewUrl: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif", tags: "fogo fire quente top" },
  { id: "noto-heart", title: "Coração", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/2764_fe0f/512.gif", previewUrl: "https://fonts.gstatic.com/s/e/notoemoji/latest/2764_fe0f/512.gif", tags: "coracao amor heart love fofo" },
  { id: "noto-party", title: "Festa", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f389/512.gif", previewUrl: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f389/512.gif", tags: "festa party parabens" },
  { id: "noto-coffee", title: "Café", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/2615/512.gif", previewUrl: "https://fonts.gstatic.com/s/e/notoemoji/latest/2615/512.gif", tags: "cafe coffee trabalho" },
  { id: "noto-cat", title: "Gato fofo", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f63b/512.gif", previewUrl: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f63b/512.gif", tags: "gato cat fofo" }
];

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  // 1. GIPHY Stickers API oficial (GIFs transparentes em formato sticker)
  try {
    const endpoint = q
      ? `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(
          GIPHY_API_KEY
        )}&q=${encodeURIComponent(q)}&limit=24&rating=g&lang=pt`
      : `https://api.giphy.com/v1/stickers/trending?api_key=${encodeURIComponent(
          GIPHY_API_KEY
        )}&limit=24&rating=g`;

    const res = await fetch(endpoint, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000)
    });

    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{
          id?: string;
          title?: string;
          images?: {
            fixed_width?: { url?: string };
            fixed_width_small?: { url?: string };
            original?: { url?: string };
          };
        }>;
      };

      const items: GifStickerResult[] = [];
      for (const item of json.data || []) {
        const url =
          item.images?.fixed_width?.url ||
          item.images?.original?.url ||
          item.images?.fixed_width_small?.url;
        const previewUrl = item.images?.fixed_width_small?.url || url;
        if (url && previewUrl) {
          items.push({
            id: item.id || `giphy-${items.length}`,
            title: item.title || "Sticker GIPHY",
            url,
            previewUrl
          });
        }
      }

      if (items.length > 0) {
        return NextResponse.json(
          { ok: true, source: "giphy", stickers: items },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
    }
  } catch {
    // fallback abaixo
  }

  // 2. Fallback offline
  const lower = q.toLowerCase();
  const filtered = lower
    ? CURATED_STICKERS.filter(
        (s) => s.title.toLowerCase().includes(lower) || s.tags.includes(lower)
      )
    : CURATED_STICKERS;

  const list = (filtered.length > 0 ? filtered : CURATED_STICKERS).map(
    ({ id, title, url, previewUrl }) => ({ id, title, url, previewUrl })
  );

  return NextResponse.json(
    { ok: true, source: "fallback", stickers: list },
    { headers: { "Cache-Control": "no-store" } }
  );
}
