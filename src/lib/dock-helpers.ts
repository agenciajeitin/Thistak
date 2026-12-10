import type { DockEntry, WorkspaceAppDefinition } from "./types";

export function reconcileDockItems(
  saved: DockEntry[],
  registry: WorkspaceAppDefinition[]
): DockEntry[] {
  const validIds = new Set(registry.map((a) => a.id));
  const seen = new Set<string>();
  const cleaned: DockEntry[] = [];

  for (const entry of saved) {
    if (entry.type === "app") {
      if (validIds.has(entry.id) && !seen.has(entry.id)) {
        seen.add(entry.id);
        cleaned.push({ type: "app", id: entry.id });
      }
    } else if (entry.type === "folder") {
      const uniqueApps = entry.appIds.filter((id) => {
        if (!validIds.has(id) || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      if (uniqueApps.length >= 2) {
        cleaned.push({
          type: "folder",
          id: entry.id,
          name: entry.name.trim() || "Pasta",
          appIds: uniqueApps
        });
      } else if (uniqueApps.length === 1) {
        cleaned.push({ type: "app", id: uniqueApps[0] });
      }
    }
  }

  for (const app of registry) {
    if (!seen.has(app.id)) {
      cleaned.push({ type: "app", id: app.id });
    }
  }

  return cleaned;
}

export function reorderDockItems(
  items: DockEntry[],
  fromId: string,
  toId: string
): DockEntry[] {
  if (fromId === toId) return items;
  const fromIdx = items.findIndex((i) => i.id === fromId);
  const toIdx = items.findIndex((i) => i.id === toId);
  if (fromIdx === -1 || toIdx === -1) return items;

  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function mergeAppIntoTarget(
  items: DockEntry[],
  draggedAppId: string,
  targetId: string
): { nextItems: DockEntry[]; folderId: string | null; createdNew: boolean } {
  if (draggedAppId === targetId) {
    return { nextItems: items, folderId: null, createdNew: false };
  }

  const draggedEntry = items.find((i) => i.id === draggedAppId);
  const targetEntry = items.find((i) => i.id === targetId);
  if (!draggedEntry || draggedEntry.type !== "app" || !targetEntry) {
    return { nextItems: items, folderId: null, createdNew: false };
  }

  // Se o alvo já é uma pasta, adiciona o app nela
  if (targetEntry.type === "folder") {
    const nextItems = items
      .filter((i) => i.id !== draggedAppId)
      .map((i) =>
        i.id === targetId && i.type === "folder"
          ? {
              ...i,
              appIds: i.appIds.includes(draggedAppId)
                ? i.appIds
                : [...i.appIds, draggedAppId]
            }
          : i
      );
    return { nextItems, folderId: targetId, createdNew: false };
  }

  // Se o alvo é outro app, cria uma nova pasta com os dois
  const folderId = `folder_${Date.now().toString(36)}`;
  const nextItems: DockEntry[] = [];

  for (const entry of items) {
    if (entry.id === draggedAppId) continue;
    if (entry.id === targetId) {
      nextItems.push({
        type: "folder",
        id: folderId,
        name: "Nova Pasta",
        appIds: [targetId, draggedAppId]
      });
    } else {
      nextItems.push(entry);
    }
  }

  return { nextItems, folderId, createdNew: true };
}

export function renameFolderEntry(
  items: DockEntry[],
  folderId: string,
  nextName: string
): DockEntry[] {
  const clean = nextName.trim() || "Pasta";
  return items.map((entry) =>
    entry.type === "folder" && entry.id === folderId
      ? { ...entry, name: clean }
      : entry
  );
}

export function removeAppFromFolderEntry(
  items: DockEntry[],
  folderId: string,
  appId: string
): DockEntry[] {
  const next: DockEntry[] = [];
  for (const entry of items) {
    if (entry.type === "folder" && entry.id === folderId) {
      const remaining = entry.appIds.filter((id) => id !== appId);
      if (remaining.length >= 2) {
        next.push({ ...entry, appIds: remaining });
      } else if (remaining.length === 1) {
        // Se restou só 1 app na pasta, dissolve automaticamente em app solto
        next.push({ type: "app", id: remaining[0] });
      }
      // Devolve o app removido logo ao lado
      next.push({ type: "app", id: appId });
    } else {
      next.push(entry);
    }
  }
  return next;
}
