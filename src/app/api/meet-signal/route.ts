import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface MeetParticipant {
  clientId: string;
  name: string;
  color: string;
  avatarDataUrl?: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  screenTrackId?: string | null;
  lastSeen: number;
}

interface MeetRoom {
  participants: Map<string, MeetParticipant>;
  listeners: Map<string, (chunk: string) => void>;
}

const globalMeet = globalThis as unknown as { __thistakMeetRooms?: Map<string, MeetRoom> };

function getRooms(): Map<string, MeetRoom> {
  if (!globalMeet.__thistakMeetRooms) {
    globalMeet.__thistakMeetRooms = new Map();
  }
  return globalMeet.__thistakMeetRooms;
}

function getRoom(roomId: string): MeetRoom {
  const rooms = getRooms();
  let room = rooms.get(roomId);
  if (!room) {
    room = { participants: new Map(), listeners: new Map() };
    rooms.set(roomId, room);
  }
  return room;
}

function pruneStale(room: MeetRoom) {
  const cutoff = Date.now() - 35_000;
  for (const [id, p] of room.participants.entries()) {
    if (p.lastSeen < cutoff && !room.listeners.has(id)) {
      room.participants.delete(id);
    }
  }
}

function sendEvent(room: MeetRoom, targetId: string, event: Record<string, unknown>) {
  const send = room.listeners.get(targetId);
  if (!send) return;
  try {
    send(`data: ${JSON.stringify(event)}\n\n`);
  } catch {
    room.listeners.delete(targetId);
  }
}

function broadcast(room: MeetRoom, event: Record<string, unknown>, excludeId?: string) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const [id, send] of room.listeners.entries()) {
    if (excludeId && id === excludeId) continue;
    try {
      send(line);
    } catch {
      room.listeners.delete(id);
    }
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const roomId = (searchParams.get("room") || "").trim().toLowerCase().slice(0, 40);
  const clientId = (searchParams.get("clientId") || "").trim().slice(0, 64);

  if (!roomId || !clientId) {
    return NextResponse.json({ ok: false, error: "room e clientId obrigatórios" }, { status: 400 });
  }

  const room = getRoom(roomId);
  pruneStale(room);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        controller.enqueue(encoder.encode(chunk));
      };
      room.listeners.set(clientId, send);

      const peers = Array.from(room.participants.values()).filter((p) => p.clientId !== clientId);
      send(`data: ${JSON.stringify({ type: "peers", peers })}\n\n`);

      const keepAlive = setInterval(() => {
        try {
          send(`: ping\n\n`);
        } catch {
          clearInterval(keepAlive);
          room.listeners.delete(clientId);
        }
      }, 15_000);

      req.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        room.listeners.delete(clientId);
        if (room.participants.delete(clientId)) {
          broadcast(room, { type: "leave", clientId }, clientId);
        }
        if (room.listeners.size === 0 && room.participants.size === 0) {
          getRooms().delete(roomId);
        }
        try {
          controller.close();
        } catch {
          // encerrado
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
      roomId?: string;
      clientId?: string;
      targetClientId?: string;
      type?: "join" | "state" | "leave" | "offer" | "answer" | "ice" | "chat";
      name?: string;
      color?: string;
      avatarDataUrl?: string;
      micOn?: boolean;
      camOn?: boolean;
      screenOn?: boolean;
      screenTrackId?: string | null;
      sdp?: unknown;
      candidate?: unknown;
      text?: string;
    };

    const roomId = (body.roomId || "").trim().toLowerCase().slice(0, 40);
    const clientId = (body.clientId || "").trim().slice(0, 64);
    if (!roomId || !clientId || !body.type) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const room = getRoom(roomId);
    pruneStale(room);

    if (body.type === "leave") {
      room.participants.delete(clientId);
      broadcast(room, { type: "leave", clientId }, clientId);
      return NextResponse.json({ ok: true });
    }

    if (body.type === "join" || body.type === "state") {
      const prev = room.participants.get(clientId);
      const participant: MeetParticipant = {
        clientId,
        name: (body.name || prev?.name || "Participante").slice(0, 24),
        color: body.color || prev?.color || "#38bdf8",
        avatarDataUrl:
          body.avatarDataUrl !== undefined
            ? typeof body.avatarDataUrl === "string" && body.avatarDataUrl.startsWith("data:image/")
              ? body.avatarDataUrl.slice(0, 120_000)
              : undefined
            : prev?.avatarDataUrl,
        micOn: typeof body.micOn === "boolean" ? body.micOn : (prev?.micOn ?? true),
        camOn: typeof body.camOn === "boolean" ? body.camOn : (prev?.camOn ?? true),
        screenOn: typeof body.screenOn === "boolean" ? body.screenOn : (prev?.screenOn ?? false),
        screenTrackId:
          body.screenTrackId !== undefined ? body.screenTrackId : (prev?.screenTrackId ?? null),
        lastSeen: Date.now()
      };
      room.participants.set(clientId, participant);
      broadcast(room, { type: body.type, participant }, clientId);
      return NextResponse.json({ ok: true });
    }

    if (body.type === "offer" || body.type === "answer" || body.type === "ice") {
      const payload = {
        type: body.type,
        fromClientId: clientId,
        sdp: body.sdp,
        candidate: body.candidate
      };
      if (body.targetClientId) {
        sendEvent(room, body.targetClientId, payload);
      } else {
        broadcast(room, payload, clientId);
      }
      return NextResponse.json({ ok: true });
    }

    if (body.type === "chat" && typeof body.text === "string" && body.text.trim()) {
      const sender = room.participants.get(clientId);
      broadcast(
        room,
        {
          type: "chat",
          id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          fromClientId: clientId,
          authorName: sender?.name || body.name || "Participante",
          authorColor: sender?.color || body.color || "#38bdf8",
          text: body.text.trim().slice(0, 500),
          createdAt: Date.now()
        },
        clientId
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
