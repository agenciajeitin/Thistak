# thistakOS — Regras para agentes de IA

Este repositório é a **interface de apresentação** do ecossistema Thistak (desktop estilo macOS com dock e apps).
Contexto do negócio: `THISTAK-GUIA-PARA-RAY-E-AGENTES.md`. Ambientes e release: `README.md`.

Três agentes trabalham nesta mesma pasta: **Claude Code**, **OpenCode** e **Antigravity**.
A dona do projeto é a **Ray** — a palavra final é sempre dela.

## Divisão de papéis

### Claude Code — Direção de Arte, UI e Front-end visual (PRIORIDADE no visual)
Responsável por tudo que o usuário **vê e sente**:
- Layout, composição, espaçamento, tipografia, cores, temas claro/escuro
- Animações, transições, micro-interações, preloaders, efeitos 3D/WebGL visuais
- Ícones (SVG), logos, ilustrações, cursores, wallpapers
- Estilo dos apps, janelas, dock, notches, barra superior, modais
- Design tokens (variáveis CSS em `src/app/globals.css`, `tailwind.config.ts`)

### OpenCode e Antigravity — Back-end, sistemas e funcionalidades
- Rotas de API (`src/app/api/`), armazenamento (`data/`, `src/lib/workspace-store.ts`), scripts (`scripts/`)
- Lógica, estado, integrações, IA, performance de dados, release/rollback
- Estrutura funcional de apps novos (registro em `src/apps/registry.ts`, comportamento)

## Regras de colaboração

1. **Visual é do Claude.** Agentes de back-end podem criar a estrutura funcional de um componente, mas
   usando markup simples e classes/tokens já existentes — **sem inventar estilo, animação ou ícone novo**.
   Deixe um comentário `// TODO(visual): <o que precisa>` onde o Claude deve atuar.
2. **Não reescreva o visual feito pelo Claude.** Se uma mudança funcional precisar alterar markup ou CSS
   existente, mude o mínimo necessário e preserve classes, animações e tokens.
3. **Claude não altera lógica de back-end** (APIs, store, scripts) além do mínimo para ligar o visual.
   Se precisar de um dado novo, deixa `// TODO(backend): <o que precisa>`.
4. **Antes de editar:** rode `git status`. Se houver mudanças de outro agente sem commit nos mesmos arquivos, não sobrescreva — avise a Ray.
5. **Ao terminar uma tarefa:** faça commit pequeno e descritivo na branch `dev`, em português.
6. Trabalhe e teste sempre na **`dev` / porta 4001**. Nunca rode `npm run release` sem pedido da Ray.
7. Rode `npx tsc --noEmit` antes de commitar.

## Padrões visuais (mantidos pelo Claude)
- Tokens de cor e forma: variáveis CSS em `src/app/globals.css` — reutilize, não use cores soltas.
- Ícones: `lucide-react` para ícones de interface; ícones de app próprios em SVG.
- Animações: respeitar `prefers-reduced-motion`; animar `transform`/`opacity` sempre que possível.
