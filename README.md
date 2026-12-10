# Workspace Hub (Next.js + React + TypeScript + Tailwind · Porta 4000)

Base completa de front-end e back-end para reunir e criar suas ferramentas:
- **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + Lucide Icons**
- **Backend API Routes** (`/api/state` salvando automaticamente em `data/workspace-state.json`)
- **Tela limpa com borda escura + notch compacto no bottom** + fonte local **Grift**
- **Box flutuante na mesma página** com cache de instâncias e trocas instantâneas (`/app/<id>`)
- **Persistência automática ("salva de onde parou")** via `localStorage` + `/api/state`

## Como iniciar

```powershell
npm run dev
```

Acesse `http://localhost:4000`.

## Estrutura

- `src/app/page.tsx` & `src/app/app/[id]/page.tsx` — Rotas da interface principal.
- `src/app/api/state/route.ts` — Backend de persistência (`GET`/`POST`).
- `src/components/WorkspaceShell.tsx` — Shell principal, router instantâneo e restauração de estado.
- `src/components/BottomNotch.tsx` — Notch estilo macOS Dock.
- `src/components/FloatingAppWindow.tsx` — Box flutuante com cache dos apps abertos.
- `src/lib/workspace-store.ts` — Hook de estado persistente.
- `src/apps/registry.ts` — Registro central de apps.
- `src/apps/_template.tsx` — Modelo padrão para criar novas ferramentas.
- `src/apps/app-1/index.tsx` … `app-6/index.tsx` — Slots prontos para construir.
