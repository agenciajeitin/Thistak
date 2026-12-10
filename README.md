# thistakOS® (Next.js + React + TypeScript + Tailwind)

Sistema modular estilo macOS com dois ambientes isolados (**Original / Produção** e **Testes / Atualizações**), versionamento automático com Git e publicação/rollback em 1 comando.

## Ambientes

| Ambiente | Branch | Porta | Endereço | Dados |
| --- | --- | --- | --- | --- |
| **Sistema Original (Produção)** | `main` (`env-prod/`) | `4000` | `http://localhost:4000` e Tailscale (`https://notezin.tail35b4f7.ts.net`) | `data/workspace-state.json` |
| **Testes e Atualizações** | `dev` (raiz) | `4001` | `http://localhost:4001` (com selo `TESTE` na barra superior) | `data/workspace-state.test.json` |

## Como usar

Você pode usar os atalhos `.cmd` na pasta raiz (duplo clique) ou os comandos no terminal:

- **Abrir Sistema Original (porta 4000):** `Abrir-Original-4000.cmd` ou `npm run prod`
- **Abrir Versão de Testes (porta 4001):** `Abrir-Testes-4001.cmd` ou `npm run dev` (ou `npm run dev:test`)
- **Liberar atualização testada para o Original:** `Liberar-Atualizacao.cmd` ou `npm run release -- "Descrição da melhoria"`
- **Voltar versão anterior do Original (rollback):** `npm run rollback` (ou `npm run rollback -- v1.0.0`)
- **Listar versões salvas:** `npm run versions`
- **Copiar dados atuais do Original para os Testes:** `npm run sync:data`

## Fluxo seguro de atualizações

1. Desenvolva e teste todas as novidades na branch **`dev`** rodando na porta **`4001`** (`http://localhost:4001`), enquanto o **Sistema Original** segue rodando estável na porta **`4000`** (e no Tailscale da sua amiga) sem interrupções.
2. Quando aprovar os testes, rode `npm run release` (ou `Liberar-Atualizacao.cmd`):
   - Valida o TypeScript (`tsc --noEmit`).
   - Salva commit e cria uma nova tag de versão (`v1.0.1`, `v1.0.2`, ...).
   - Promove `dev` → `main` (`env-prod/`) e compila o build de produção.
   - Se algo falhar no build, reverte `main` automaticamente sem quebrar o original.
3. Reinicie o `Abrir-Original-4000.cmd` (ou `npm run prod`) para servir a versão recém-liberada na porta `4000`.
