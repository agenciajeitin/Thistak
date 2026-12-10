"use client";

import type { WorkspaceAppDefinition } from "@/lib/types";
import { App1 } from "./app-1";
import { App2 } from "./app-2";
import { App3 } from "./app-3";
import { App4 } from "./app-4";
import { createArtCraftAppComponent } from "./artcraft/ArtCraftLauncherApp";

const PhotoCraftApp = createArtCraftAppComponent("photocraft");
const EffectCraftApp = createArtCraftAppComponent("effectcraft");
const VectorCraftApp = createArtCraftAppComponent("vectorcraft");
const PdfCraftApp = createArtCraftAppComponent("pdfcraft");
const FigCraftApp = createArtCraftAppComponent("figcraft");

/**
 * Registro central de ferramentas do Hub.
 */
export const APPS_REGISTRY: WorkspaceAppDefinition[] = [
  { id: "app-1", name: "Miro", icon: "/icons/board-app.png", fullBleed: true, component: App1 },
  { id: "app-2", name: "Trello", icon: "/icons/trello-app.png", fullBleed: true, component: App2 },
  { id: "app-3", name: "Meet", icon: "/icons/meet-app.png", fullBleed: true, component: App3 },
  { id: "app-4", name: "Atlas", icon: "/icons/atlas-app.svg", fullBleed: true, component: App4 },
  {
    id: "artcraft-photocraft",
    name: "PhotoCraft",
    icon: "/icons/photocraft.png?v=hd",
    fullBleed: true,
    component: PhotoCraftApp
  },
  {
    id: "artcraft-effectcraft",
    name: "EffectCraft",
    icon: "/icons/effectcraft.png?v=hd",
    fullBleed: true,
    component: EffectCraftApp
  },
  {
    id: "artcraft-vectorcraft",
    name: "VectorCraft",
    icon: "/icons/vectorcraft.png?v=hd",
    fullBleed: true,
    component: VectorCraftApp
  },
  {
    id: "artcraft-pdfcraft",
    name: "PdfCraft",
    icon: "/icons/pdfcraft.png?v=hd",
    fullBleed: true,
    component: PdfCraftApp
  },
  {
    id: "artcraft-figcraft",
    name: "FigCraft",
    icon: "/icons/figcraft.png?v=hd",
    fullBleed: true,
    component: FigCraftApp
  }
];
