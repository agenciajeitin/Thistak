import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface PeerCursor {
  clientId: string;
  userId?: string;
  name: string;
  role?: string;
  color: string;
  status?: "online" | "focus" | "away";
  avatarDataUrl?: string;
  statusEmoji?: string;
  statusText?: string;
  activeApp?: string | null;
  activeBoardId?: string | null;
  activeBoardName?: string | null;
  x: number;
  y: number;
  visible: boolean;
  lastSeen: number;
}

export interface DirectMessageRecord {
  id: string;
  fromClientId: string;
  fromName: string;
  fromColor: string;
  fromAvatar?: string;
  text: string;
  createdAt: number;
}

interface BoardHub {
  peers: Map<string, PeerCursor>;
  listeners: Map<string, (payload: string) => void>;
  messages: DirectMessageRecord[];
}

const globalHub = globalThis as unknown as { __thistakBoardHub?: BoardHub };

function getHub(): BoardHub {
  if (!globalHub.__thistakBoardHub) {
    globalHub.__thistakBoardHub = {
      peers: new Map(),
      listeners: new Map(),
      messages: []
    };
  }
  if (!Array.isArray(globalHub.__thistakBoardHub.messages)) {
    globalHub.__thistakBoardHub.messages = [];
  }
  return globalHub.__thistakBoardHub;
}

function pruneStalePeers(hub: BoardHub) {
  const cutoff = Date.now() - 25_000;
  for (const [id, peer] of hub.peers.entries()) {
    if (peer.lastSeen < cutoff) {
      hub.peers.delete(id);
    }
  }
}

function broadcast(hub: BoardHub, event: Record<string, unknown>, excludeClientId?: string) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const [id, send] of hub.listeners.entries()) {
    if (excludeClientId && id === excludeClientId) continue;
    try {
      send(line);
    } catch {
      hub.listeners.delete(id);
    }
  }
}

function sendToClient(hub: BoardHub, targetClientId: string, event: Record<string, unknown>) {
  const send = hub.listeners.get(targetClientId);
  if (!send) return;
  try {
    send(`data: ${JSON.stringify(event)}\n\n`);
  } catch {
    hub.listeners.delete(targetClientId);
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId") || `anon-${Date.now()}`;
  const hub = getHub();
  pruneStalePeers(hub);

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        controller.enqueue(encoder.encode(chunk));
      };

      hub.listeners.set(clientId, send);

      const initialPeers = Array.from(hub.peers.values()).filter((p) => p.clientId !== clientId);
      send(`data: ${JSON.stringify({ type: "peers", peers: initialPeers })}\n\n`);
      if (hub.messages.length > 0) {
        send(`data: ${JSON.stringify({ type: "dm_history", messages: hub.messages })}\n\n`);
      }

      const keepAlive = setInterval(() => {
        try {
          send(`: ping\n\n`);
        } catch {
          clearInterval(keepAlive);
          hub.listeners.delete(clientId);
        }
      }, 15_000);

      req.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        hub.listeners.delete(clientId);
        if (hub.peers.delete(clientId)) {
          broadcast(hub, { type: "leave", clientId }, clientId);
        }
        try {
          controller.close();
        } catch {
          // stream já encerrado
        }
      });
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      type?: "cursor" | "leave" | "sync" | "invite" | "dm";
      clientId?: string;
      userId?: string;
      targetClientId?: string;
      name?: string;
      role?: string;
      color?: string;
      status?: "online" | "focus" | "away";
      avatarDataUrl?: string;
      statusEmoji?: string;
      statusText?: string;
      activeApp?: string | null;
      activeBoardId?: string | null;
      activeBoardName?: string | null;
      x?: number;
      y?: number;
      visible?: boolean;
      boardId?: string;
      boardName?: string;
      appId?: string;
      text?: string;
      nodes?: unknown[];
      edges?: unknown[];
      strokes?: unknown[];
    };

    const clientId = typeof body.clientId === "string" ? body.clientId : "";
    if (!clientId) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const hub = getHub();
    pruneStalePeers(hub);

    if (body.type === "leave") {
      hub.peers.delete(clientId);
      broadcast(hub, { type: "leave", clientId }, clientId);
      return NextResponse.json({ ok: true });
    }

    if (body.type === "dm" && typeof body.text === "string" && body.text.trim()) {
      const sender = hub.peers.get(clientId);
      const msg: DirectMessageRecord = {
        id: `dm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        fromClientId: clientId,
        fromName: (body.name || sender?.name || "Alguém").slice(0, 24),
        fromColor: body.color || sender?.color || "#38bdf8",
        fromAvatar: body.avatarDataUrl || sender?.avatarDataUrl,
        text: body.text.trim().slice(0, 500),
        createdAt: Date.now()
      };
      hub.messages.push(msg);
      if (hub.messages.length > 60) hub.messages.shift();
      broadcast(hub, { type: "dm", message: msg }, clientId);
      return NextResponse.json({ ok: true, message: msg });
    }

    if (body.type === "invite") {
      const invitePayload = {
        type: "invite",
        fromClientId: clientId,
        fromName: (body.name || "Alguém").slice(0, 24),
        fromColor: body.color || "#38bdf8",
        appId: body.appId || "app-1",
        boardId: body.boardId || null,
        boardName: body.boardName || "Quadro compartilhado",
        createdAt: Date.now()
      };
      if (body.targetClientId) {
        sendToClient(hub, body.targetClientId, invitePayload);
      } else {
        broadcast(hub, invitePayload, clientId);
      }
      return NextResponse.json({ ok: true });
    }

    if (body.type === "sync" && Array.isArray(body.nodes) && Array.isArray(body.edges)) {
      broadcast(
        hub,
        {
          type: "sync",
          clientId,
          boardId: body.boardId || null,
          nodes: body.nodes,
          edges: body.edges,
          strokes: Array.isArray(body.strokes) ? body.strokes : []
        },
        clientId
      );
      return NextResponse.json({ ok: true });
    }

    const prev = hub.peers.get(clientId);
    const peer: PeerCursor = {
      clientId,
      userId: body.userId ? String(body.userId).slice(0, 48) : prev?.userId,
      name: (body.name || prev?.name || "Visitante").slice(0, 24),
      role: (body.role ?? prev?.role ?? "Criador").slice(0, 32),
      color: body.color || prev?.color || "#38bdf8",
      status: body.status || prev?.status || "online",
      avatarDataUrl:
        body.avatarDataUrl !== undefined
          ? typeof body.avatarDataUrl === "string" && body.avatarDataUrl.startsWith("data:image/")
            ? body.avatarDataUrl.slice(0, 120_000)
            : undefined
          : prev?.avatarDataUrl,
      statusEmoji:
        body.statusEmoji !== undefined ? String(body.statusEmoji || "").slice(0, 8) : prev?.statusEmoji,
      statusText:
        body.statusText !== undefined ? String(body.statusText || "").slice(0, 48) : prev?.statusText,
      activeApp: body.activeApp !== undefined ? body.activeApp : (prev?.activeApp ?? null),
      activeBoardId: body.activeBoardId !== undefined ? body.activeBoardId : (prev?.activeBoardId ?? null),
      activeBoardName:
        body.activeBoardName !== undefined ? body.activeBoardName : (prev?.activeBoardName ?? null),
      x: typeof body.x === "number" ? body.x : (prev?.x ?? 0),
      y: typeof body.y === "number" ? body.y : (prev?.y ?? 0),
      visible: body.visible !== undefined ? body.visible : (prev?.visible ?? false),
      lastSeen: Date.now()
    };
    hub.peers.set(clientId, peer);
    broadcast(hub, { type: "cursor", peer }, clientId);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
