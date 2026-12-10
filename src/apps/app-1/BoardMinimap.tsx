"use client";

import React from "react";
import { NODE_COLORS, type BoardNode, type BoardViewport } from "./board-types";

interface BoardMinimapProps {
  nodes: BoardNode[];
  viewport: BoardViewport;
  containerSize: { w: number; h: number };
  isDark: boolean;
  onJumpToWorld: (worldX: number, worldY: number) => void;
}

const MAP_W = 148;
const MAP_H = 96;

export function BoardMinimap({
  nodes,
  viewport,
  containerSize,
  isDark,
  onJumpToWorld
}: BoardMinimapProps) {
  if (nodes.length === 0 || containerSize.w <= 0) return null;

  // Calcula bounding box englobando todos os nós + câmera atual
  const camWorldX = -viewport.x / viewport.zoom;
  const camWorldY = -viewport.y / viewport.zoom;
  const camWorldW = containerSize.w / viewport.zoom;
  const camWorldH = containerSize.h / viewport.zoom;

  let minX = camWorldX;
  let minY = camWorldY;
  let maxX = camWorldX + camWorldW;
  let maxY = camWorldY + camWorldH;

  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  const pad = 160;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);
  const scale = Math.min(MAP_W / spanW, MAP_H / spanH);

  const offsetX = (MAP_W - spanW * scale) / 2;
  const offsetY = (MAP_H - spanH * scale) / 2;

  const toMapX = (wx: number) => offsetX + (wx - minX) * scale;
  const toMapY = (wy: number) => offsetY + (wy - minY) * scale;

  const handlePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = minX + (mx - offsetX) / scale;
    const wy = minY + (my - offsetY) / scale;
    onJumpToWorld(wx, wy);
  };

  return (
    <div
      data-board-ui="true"
      onPointerDown={handlePointer}
      title="Minimapa — clique para navegar"
      style={{ width: MAP_W, height: MAP_H }}
      className={`absolute top-3.5 right-3.5 z-30 cursor-pointer overflow-hidden rounded-2xl border shadow-lg backdrop-blur-xl ${
        isDark
          ? "border-white/10 bg-[#141720]/88"
          : "border-black/10 bg-white/88"
      }`}
    >
      <svg width={MAP_W} height={MAP_H} className="block">
        {nodes.map((n) => {
          const c = NODE_COLORS[n.color]?.swatch || "#94a3b8";
          return (
            <rect
              key={n.id}
              x={toMapX(n.x)}
              y={toMapY(n.y)}
              width={Math.max(3, n.width * scale)}
              height={Math.max(2.5, n.height * scale)}
              rx={n.type === "frame" ? 2 : 1.5}
              fill={n.type === "frame" ? "transparent" : c}
              stroke={n.type === "frame" ? c : "none"}
              strokeWidth={n.type === "frame" ? 1 : 0}
              opacity={n.type === "frame" ? 0.55 : 0.85}
            />
          );
        })}

        {/* Retângulo da câmera atual */}
        <rect
          x={toMapX(camWorldX)}
          y={toMapY(camWorldY)}
          width={Math.max(8, camWorldW * scale)}
          height={Math.max(6, camWorldH * scale)}
          rx={2}
          fill="rgba(56, 189, 248, 0.14)"
          stroke="#38bdf8"
          strokeWidth={1.2}
        />
      </svg>
    </div>
  );
}
