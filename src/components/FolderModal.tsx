"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Pencil } from "lucide-react";
import type { DockEntry, ThemeMode, WorkspaceAppDefinition } from "@/lib/types";

type FolderEntry = Extract<DockEntry, { type: "folder" }>;

interface FolderModalProps {
  folder: FolderEntry | null;
  autoFocusRename?: boolean;
  appsById: Map<string, WorkspaceAppDefinition>;
  openAppIds: string[];
  theme: ThemeMode;
  onRename: (folderId: string, nextName: string) => void;
  onSelectApp: (appId: string) => void;
  onRemoveApp: (folderId: string, appId: string) => void;
  onClose: () => void;
}

export function FolderModal({
  folder,
  autoFocusRename = false,
  appsById,
  openAppIds,
  theme,
  onRename,
  onSelectApp,
  onRemoveApp,
  onClose
}: FolderModalProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!folder) {
      setEditing(false);
      return;
    }
    setDraftName(folder.name);
    if (autoFocusRename) {
      setEditing(true);
    }
  }, [folder, autoFocusRename]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  useEffect(() => {
    if (!folder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editing) {
          setEditing(false);
          setDraftName(folder.name);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [folder, editing, onClose]);

  if (!folder) return null;

  const isDark = theme === "dark";

  const commitName = () => {
    setEditing(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== folder.name) {
      onRename(folder.id, trimmed);
    } else {
      setDraftName(folder.name);
    }
  };

  return (
    <div
      className="app-content-area fixed inset-0 z-[75] flex items-center justify-center bg-black/40"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          if (editing) commitName();
          onClose();
        }
      }}
    >
      <div
        className={`w-[min(420px,calc(100%-32px))] rounded-3xl border p-6 shadow-2xl transition-all ${
          isDark
            ? "border-white/12 bg-[#12141a] text-white"
            : "border-black/10 bg-white text-neutral-950"
        }`}
      >
        {/* Título da pasta — clique para renomear inline */}
        <div className="mb-5 flex items-center justify-center">
          {editing ? (
            <input
              ref={inputRef}
              type="text"
              value={draftName}
              maxLength={28}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
              }}
              className={`w-full max-w-[260px] rounded-xl border px-3 py-1.5 text-center text-base font-semibold tracking-tight outline-none ${
                isDark
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-black/20 bg-black/[0.04] text-neutral-950"
              }`}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Clique para renomear a pasta"
              className={`group inline-flex items-center gap-2 rounded-xl px-3 py-1 text-base font-semibold tracking-tight transition-colors ${
                isDark ? "hover:bg-white/10" : "hover:bg-black/[0.05]"
              }`}
            >
              <span>{folder.name}</span>
              <Pencil className="h-3.5 w-3.5 opacity-35 transition-opacity group-hover:opacity-80" />
            </button>
          )}
        </div>

        {/* Grade com todos os apps dentro da pasta */}
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-4">
          {folder.appIds.map((appId) => {
            const app = appsById.get(appId);
            if (!app) return null;
            const isOpen = openAppIds.includes(app.id);

            return (
              <div
                key={app.id}
                className="group relative flex flex-col items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectApp(app.id);
                    onClose();
                  }}
                  className={`relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border transition-transform duration-150 hover:scale-105 ${
                    app.icon
                      ? "border-black/10 bg-transparent shadow-md"
                      : isDark
                        ? "border-white/15 bg-gradient-to-b from-[#2a2f3c] to-[#1a1d25] shadow-lg"
                        : "border-black/10 bg-gradient-to-b from-[#2b2f3a] to-[#171920] shadow-md"
                  }`}
                >
                  {app.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={app.icon}
                      alt={app.name}
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="h-5 w-5 rounded-[6px] bg-gradient-to-b from-white/25 to-white/10" />
                  )}
                  {isOpen && (
                    <span className="absolute -bottom-1.5 h-1.5 w-1.5 rounded-full bg-white shadow" />
                  )}
                </button>

                <span
                  className={`max-w-[78px] truncate text-[11px] font-medium ${
                    isDark ? "text-white/80" : "text-neutral-700"
                  }`}
                >
                  {app.name}
                </span>

                {/* Botão discreto para tirar o app da pasta de volta para o dock */}
                <button
                  type="button"
                  title="Tirar da pasta"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveApp(folder.id, app.id);
                  }}
                  className={`absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] opacity-0 shadow transition-opacity group-hover:opacity-100 ${
                    isDark
                      ? "border-white/15 bg-[#0b0c0e] text-white/80 hover:text-white"
                      : "border-black/10 bg-white text-neutral-700 hover:text-black"
                  }`}
                >
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
