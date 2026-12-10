"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import type { AppRuntimeContext } from "@/lib/types";

/**
 * Modelo padrão para criar um novo app React + Tailwind no Hub.
 *
 * Props recebidas automaticamente:
 * - appId: id da rota (/app/<appId>)
 * - appName: nome do app
 * - state: estado salvo automaticamente (restaura de onde parou)
 * - setState(partial): salva automaticamente no localStorage e em data/workspace-state.json
 * - openContextMenu(req): abre o menu de botão direito próprio deste app
 */
export function AppTemplate({ appId, appName, openContextMenu }: AppRuntimeContext) {
  const handleContextMenu = (e: React.MouseEvent) => {
    if (!openContextMenu) return;
    e.preventDefault();
    e.stopPropagation();
    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: appName,
      items: [
        {
          id: "copy-route",
          label: `Copiar rota (/app/${appId})`,
          icon: <RotateCcw className="h-3.5 w-3.5" />,
          onClick: () => {
            void navigator.clipboard?.writeText(`/app/${appId}`);
          }
        }
      ]
    });
  };

  return (
    <div
      onContextMenu={handleContextMenu}
      className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-center"
    >
      <span className="rounded-full bg-current/[0.06] px-2.5 py-1 text-[11px] font-semibold opacity-60">
        /app/{appId}
      </span>
      <h2 className="text-2xl font-semibold tracking-tight">{appName}</h2>
      <p className="text-xs opacity-60">
        Pronto para construir em{" "}
        <code className="rounded-md bg-current/[0.08] px-1.5 py-0.5 text-[11px]">
          src/apps/{appId}/index.tsx
        </code>
      </p>
    </div>
  );
}
