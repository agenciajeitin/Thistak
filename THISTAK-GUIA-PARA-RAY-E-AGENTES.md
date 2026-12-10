# Thistak Ecosystem — Documento Mestre (Para a Ray & Criação de Agentes de IA)

> **Como usar este arquivo:**
> - **Para leitura humana (Ray):** traz a visão completa do negócio, o diferencial no mercado australiano, a divisão de papéis entre Kafu & Ray, o fluxo do cliente e o que já está construído.
> - **Para subir na sua IA / criar novos agentes:** funciona como *contexto mestre* (System Knowledge / Project Context). Basta anexar este arquivo na IA e pedir para ela planejar funcionalidades, gerar copy ou criar agentes especializados seguindo as regras e contratos abaixo.

---

## 1. Resumo Executivo — O que é a Thistak?

A **Thistak** é um ecossistema de criação, renderização multi-tenant, entrega e recorrência de **sites custom-coded** voltado ao mercado australiano (**AU**), construído por **Kafu & Ray**.

### O problema que resolvemos na Austrália
Pequenas e médias empresas australianas ficam presas entre dois extremos:
1. **DIY (Wix, Squarespace, Shopify cru):** o dono do negócio não tem tempo (*time-poor*), trava na tela em branco e acaba com um site genérico que não converte.
2. **Agências locais & planos com lock-in:** contratos de 12 meses (ex.: *Localsearch*), WordPress pesado e lento, reuniões longas antes de ver qualquer coisa visual, ou estúdios tradicionais cobrando **AUD \$4.000 a \$10.000+**.

### A proposta Thistak ("Fast-Food Gourmet" de Sites Custom-Coded)
- O cliente entra na plataforma **Thistak**, monta seu site **passo a passo** (identidade, logo SVG, cores extraídas automaticamente, navbar, páginas, seções e add-ons) vendo tudo ganhar vida **ao vivo em Desktop e Mobile**.
- Recebe um **protótipo responsivo vivo por 48h** (`marca.thistak.site`) na camada **Base**, sem custo humano nosso.
- Paga **50% de entrada (AUD via Stripe)** para destravar a produção.
- **Kafu & Ray** refinam o site com a camada **Signature Craft** (animações, scroll fluido, interações 3D/mouse, curadoria visual e copy) e entregam em poucos dias.
- Na aprovação final, o cliente paga os **50% restantes** e entra na recorrência **Thistak Care** (hospedagem Edge em Sydney, domínio `.com.au`, e-mail, segurança e crescimento).

### Modelo Financeiro & Filosofia Comercial
- **Setup (Site Custom-Coded):** alvo de **AUD \$990 a \$2.800** (transparente, com 10% GST claro, variando conforme páginas, seções e add-ons — ex.: vetorização de logo em SVG `+A$ 120` caso o cliente não tenha `.svg`).
- **Recorrência (Thistak Care):**
  - **Care Essentials (AUD \$69/mês):** hospedagem Edge em Sydney (`ap-southeast-2`), SSL, backups, DNS/domínio, 1 e-mail profissional.
  - **Care Growth (AUD \$129/mês — Recomendado):** tudo do Essentials + até 3 e-mails + 2 ajustes mensais via Portal + Google Reviews Booster + relatório mensal simplificado.
  - **Care Commerce & Scale (AUD \$189/mês):** tudo do Growth + sincronização contínua de catálogo **Instagram Shopping** + páginas de campanha/subúrbios + prioridade na fila.
- **Filosofia ("No BS & Fair Go"):** sem contrato de fidelidade forçada; o cliente é dono da marca, domínio e dados desde o dia 1.
- **Fuso horário como vantagem comercial:** diferença de ~13h–14h Brasil ↔ Sydney/Melbourne/Brisbane: *"Envie seus comentários às 17h AEST; construímos enquanto você dorme e amanhece pronto."*

---

## 2. Mercado Australiano (AU) — Adaptação Cultural & Legal

Todo texto voltado ao cliente final australiano deve seguir **Inglês Australiano nativo**:
- Vocabulário: *Colour, Customise, Organise, Enquire, Suburb, Postcode, Mobile, ABN, GST included*.
- **AU Trust & Compliance:** validação de **ABN** (*Australian Business Number*) para domínios `.com.au`, rodapé fiscal e políticas alinhadas ao *Australian Privacy Act (APPs)*, *Australian Consumer Law (ACL)* e *Spam Act*.
- **Nichos prioritários:**
  1. **Tradies & Home Services** (eletricistas, encanadores, builders, paisagismo — páginas por subúrbio, licenças/seguros, ServiceM8/Tradify).
  2. **Allied Health & Wellness** (fisio, odontologia, psicologia, estética — Cliniko/Splose, conformidade AHPRA).
  3. **Hospitality, Cafés & Local Retail** (Apple Pay, Afterpay, QR Code de balcão/cardápio, Instagram Shopping).

---

## 3. Divisão de Papéis — Kafu & Ray

- **Ray:** curadoria visual e de marca, direção de comunicação e experiência, relacionamento com clientes/parceiros na Austrália, revisão de copy/imagens, validação da jornada do cliente e criação/operação de agentes de apoio (marketing, onboarding, curadoria, vendas).
- **Kafu:** engenharia, arquitetura multi-tenant, biblioteca de componentes e animações (`Signature Craft` com GSAP/Motion/3D), integrações técnicas (Stripe, DNS, XML Meta, banco de dados) e calibração final dos sites.

---

## 4. Arquitetura Dual-Layer (`Base` vs. `Signature Craft`)

Regra central do produto: todo componente visual da Thistak existe em **2 níveis**:

| Dimensão | Nível 1: `Base Blueprint` (Preview Grátis 48h) | Nível 2: `Signature Craft` (Pós-pagamento 50%) |
| :--- | :--- | :--- |
| **Objetivo** | Clareza estrutural, responsividade real e sensação de posse em segundos (custo humano zero). | Acabamento de estúdio boutique (valor percebido de AUD \$8.000+) entregue em poucas horas. |
| **Tipografia & Entrada** | Limpa e estática. | Revelação coreografada de linhas/palavras, máscaras e entrada cinematográfica. |
| **Rolagem (Scroll)** | Scroll nativo. | Smooth scroll, parallax em profundidade, seções pinadas e scrub reveal. |
| **Mouse & 3D** | Hover limpo de CSS. | Botões magnéticos, cards com spotlight/tilt 3D, cursores contextuais e cenas 3D sutis. |
| **Logo & Preloader** | Preview simples. | Animação vetorial com o **logo SVG** (opacidade → preenchimento de cor da marca → abertura do site). |

---

## 5. Jornada Atual da Plataforma & Apresentação Interativa

Estamos refinando a experiência **por partes**, para ficar limpa, intuitiva e sem excesso de informação:

### Fluxo da Plataforma Thistak (Etapas já estruturadas)
1. **Home ("Iniciar a experiência"):** tela limpa, editorial, sem ruído visual, com tipografia **Grift** (18 pesos locais).
2. **Etapa 01 — Identidade da Marca + Preview Desktop & Mobile ao vivo desde o início:**
   - **Nome da marca**
   - **Logo Colorido** (PNG/JPG/WEBP)
   - **Logo Preto/Branco** (para versões monocromáticas)
   - **Logo em SVG (Principal):** usado para leitura exata das cores da marca e para a animação vetorial do preloader.
   - **Add-on automático se não tiver SVG:** checkbox *"Não tenho logo em SVG — a Thistak pode criar/vetorizar (+A$ 120)"*, que soma o adicional e gera um monograma SVG temporário para testar o fluxo.
   - **Janelas Desktop & Mobile sincronizadas:** tudo que a pessoa digita ou envia atualiza em tempo real nas duas janelas.
3. **Animação do Logo SVG → Preloader:**
   - Assim que o SVG é enviado, ele surge primeiro em **baixa opacidade**, depois **preenche gradualmente com as cores reais do logo**, exibe o nome da marca e abre automaticamente a próxima etapa.
4. **Etapa 02 — Escolha do Estilo de Navbar:**
   - 5 arquiteturas de navegação (*Pílula Flutuante*, *Minimalista Limpa*, *Marca Centralizada*, *Menu Editorial*, *Vitrine & Catálogo*), todas já vestidas com as **cores extraídas do logo do cliente**, com alternância `SVG / Color / P&B` e `Claro / Escuro`.
5. **Próximas etapas da jornada (em construção progressiva):**
   - Escolha de páginas & seções (Hero, Serviços, Vitrine, Prova Social, Contato) → Add-ons educativos (Instagram Shopping XML, Link-in-Bio `/links`, Google Reviews Booster, QR Codes) → Preview 48h + Checkout 50% Stripe AUD.

### Interface de Apresentação (App Dock estilo macOS)
Criamos também uma interface interativa em `presentation/` com **moldura escura responsiva** e um **notch compacto no bottom** que recolhe para uma setinha discreta e abre no hover revelando mini-apps estilo macOS Dock — onde o **App 1 (`T`)** é a própria plataforma Thistak, e os próximos espaços do notch receberão cada módulo do ecossistema conforme formos apresentando e validando juntos.

---

## 6. Arquitetura Técnica do Monorepo (Referência para IAs e Agentes)

O projeto é um **Monorepo** (`npm workspaces` + `Turborepo` + `Next.js 15` + `TypeScript` + `Tailwind CSS`):

### 4 Aplicações (`apps/`)
1. **`apps/web` (porta `3000` · `thistak.com`):** vitrine e configurador passo a passo do cliente.
2. **`apps/engine` (porta `3001` · `*.thistak.site` e domínios `.com.au`):** motor multi-tenant que renderiza os sites a partir do `SiteManifest`, serve a página nativa `/links` (Link-in-Bio) e o feed oficial XML do Instagram Shopping (`/api/feeds/[slug]/meta-catalog.xml`).
3. **`apps/portal` (porta `3002` · `app.thistak.com`):** portal do cliente com tracker de etapas, upload de materiais, validação de ABN/compliance AU e **Comentários Pinados** diretamente nas seções do site.
4. **`apps/ops` (porta `3003` · `ops.thistak.com`):** cockpit interno de Kafu & Ray com pipeline Kanban 50/50, visualização dos comentários pinados, controle de MRR e painel de ativação do **Signature Craft**.

### 6 Pacotes Compartilhados (`packages/`)
- **`packages/schema`:** contrato TypeScript central (`SiteManifest`, `DesignDNA`, `NavigationConfig`, `CraftConfig`, `AUComplianceProfile`, `PipelineStage`).
- **`packages/sections`:** biblioteca Dual-Layer (`base` + `craft`) e `SiteManifestRenderer`.
- **`packages/motion`:** efeitos de interação (spotlight, tilt 3D, transições, cenas).
- **`packages/db`:** schema PostgreSQL em Drizzle ORM (`src/schema.ts`) + store local em JSON (`src/local-store.ts`) para rodar os 4 sistemas sincronizados localmente.
- **`packages/integrations`:** calculadora AUD + 10% GST, validador de ABN e gerador de XML Meta Commerce.
- **`packages/ui`:** componentes compartilhados entre os apps.

### Contrato Central (`SiteManifest` — Resumo Estrutural)
Qualquer agente que gere conteúdo, layout, paleta ou configuração para um cliente deve respeitar os conceitos do `SiteManifest`:
- `tenantSlug`: slug único do cliente (`marca.thistak.site`).
- `pipelineStage`: `preview_48h` | `deposit_50_paid` | `in_studio_craft` | `client_review` | `live_on_care`.
- `mode`: `blueprint_preview` | `studio_staging` | `production`.
- `diagnosis`: nicho AU (`tradies_home_services`, `allied_health_wellness`, `hospitality_retail`, `professional_services`, `creative_brand`), meta (`capture_leads`, `sell_products`, `book_appointments`, `brand_authority`) e apetite de movimento.
- `complianceAU`: `abn`, `legalEntityName`, `tradingName`, `state` (`NSW`, `VIC`, `QLD`, `WA`, `SA`, `TAS`, `ACT`, `NT`), `suburb`, `postcode`, `gstRegistered`, `tradeLicenceNumber`, `ahpraCompliant`.
- `designDNA`: paleta (`primary`, `secondary`, `background`, `surface`, `ink`, `muted`), par tipográfico, densidade de espaçamento, estilo de cantos e transição de página.
- `navigation`: `floating-pill` | `minimal-sticky` | `split-center-brand` | `fullscreen-editorial-drawer` | `commerce-mega-bar`.
- `pages[]` → `sections[]`: cada seção tem `componentId`, `tier` (`base` | `craft`), `content` e `craftConfig`.
- `addons` & `care`: Instagram Shopping XML, `/links`, Google Reviews Booster, QR Codes, plano Thistak Care e estratégia de domínio `.com.au`.

---

## 7. Fluxo Ponta a Ponta (Ciclo 50/50)

1. **Montagem & Preview 48h:** cliente monta na plataforma → gera `marca.thistak.site` (camada `Base`).
2. **Entrada de 50% (Stripe AUD):** dispara criação da conta no Portal (`app.thistak.com`), card no Cockpit (`ops.thistak.com`) e rascunho da fatura dos 50% finais.
3. **Onboarding no Portal:** cliente confirma logo oficial/SVG, fotos, ABN e textos.
4. **Produção Kafu & Ray:** Ray faz curadoria visual/comunicação; Kafu ativa e calibra `Signature Craft`.
5. **Revisão Visual com Pins:** cliente clica direto nas seções para pedir ajustes pontuais (sem caos no WhatsApp).
6. **Aprovação Final + 50% Restantes + Thistak Care:** pagamento final libera apontamento DNS do domínio `.com.au`, SSL, feed do Instagram e publicação.

---

## 8. Roadmap em 3 Fases

- **Fase 1 (Foco Atual — Motor de Vendas & Biblioteca V1):** finalizar a jornada limpa do configurador passo a passo, biblioteca V1 de seções `Base` + `Signature Craft`, renderizador multi-tenant e checkout 50/50 AUD.
- **Fase 2 (Pós-Compra, Studio Visual & Pack AU):** Portal com comentários pinados, Studio Enhancer visual para a Ray testar copy/cores/presets sem código, ABN Lookup automático, XML Instagram Shopping e `/links`.
- **Fase 3 (Infra Automatizada & Escala):** API de domínios `.com.au` (Synergy Wholesale + Cloudflare), provisionamento automático de e-mails, Portal de Embaixadores AU e Diagnóstico Gratuito de Site Atual (Lead Magnet).

---

## 9. Guia para Criar Novos Agentes de IA para a Thistak

Ao usar este documento na sua IA para criar novos agentes, siga estas **Regras de Ouro**:
1. **Zero "Frankenstein":** nunca invente layouts caóticos; trabalhe sempre dentro dos blocos e Design Tokens da Thistak.
2. **Simplicidade na interface do cliente:** pouca informação por tela, linguagem clara e visual ao vivo (o cliente não precisa saber jargão técnico).
3. **Respeito ao mercado AU:** todo material externo para clientes australianos usa *Australian English*, AUD com GST transparente e tom direto (*"No BS & Fair Go"*).
4. **Zero trabalho humano antes dos 50%:** agentes voltados ao pré-venda devem automatizar diagnóstico, copy inicial e clareza de proposta sem depender de reuniões manuais.

### Sugestões de Agentes que a Ray pode criar com este contexto

1. **Agente de Copy & Posicionamento AU (`Thistak Copywriter AU`)**
   - **Missão:** gerar headlines, descrições, CTAs, FAQs e textos de seções em Inglês Australiano natural, adaptados ao nicho (`Tradies`, `Allied Health`, `Hospitality/Retail`, `Creative`) e ao subúrbio do cliente.
   - **Entrada:** nome da marca, nicho, subúrbio/estado AU, objetivo principal e tom de voz.
   - **Saída:** JSON pronto para preencher `pages[].sections[].content` do `SiteManifest`.

2. **Agente de Direção Criativa & Design DNA (`Thistak Brand Curator`)**
   - **Missão:** a partir da logo e das cores extraídas do cliente, sugerir a melhor combinação de paleta (contraste WCAG), estilo de navbar, tipografia, densidade de espaçamento e presets `Signature Craft` adequados à personalidade da marca.
   - **Entrada:** nome da marca, paleta extraída da logo, nicho e referências.
   - **Saída:** recomendação estruturada de `designDNA`, `navigation` e `craftConfig`.

3. **Agente Comercial & Prospecção Austrália (`Thistak AU Outreach & Closer`)**
   - **Missão:** criar abordagens curtas e naturais (Instagram DM, e-mail, WhatsApp/SMS ou roteiro para parceiros na Austrália) mostrando um mini-diagnóstico do site atual do prospect e convidando-o a montar seu preview gratuito de 48h na Thistak.
   - **Regras:** zero tom de spam, foco em velocidade, mobile, Google Reviews, Instagram Shopping e transparência 50/50 sem lock-in.

4. **Agente de Onboarding & Compliance AU (`Thistak Onboarding Concierge`)**
   - **Missão:** guiar o cliente após o pagamento dos 50% para coletar rapidamente logo SVG (ou oferecer vetorização `+A$ 120`), fotos, ABN, licenças (ex.: tradie licence / AHPRA) e preferências de domínio `.com.au`, sem fricção.

5. **Agente de Revisão & Triagem de Pins (`Thistak QA & Pin Triager`)**
   - **Missão:** organizar os comentários pinados pelo cliente no Portal, separando o que é ajuste rápido de conteúdo/imagem (Ray) do que é ajuste de código/animação `Signature Craft` (Kafu), estimando tempo e garantindo zero retrabalho fora de escopo.

---

### Prompt pronto para colar na sua IA ao anexar este arquivo

> *"Leia o arquivo `THISTAK-GUIA-PARA-RAY-E-AGENTES.md` em anexo como contexto oficial do nosso projeto Thistak. A partir dele, me ajude a entender qualquer parte da arquitetura ou do negócio, e quando eu pedir para criar um novo agente (ex.: Copy AU, Curadoria Visual, Comercial ou Onboarding), gere o System Prompt completo, as entradas esperadas, o formato de saída e exemplos práticos já 100% alinhados com o `SiteManifest`, o mercado australiano e o modelo 50/50 da Thistak."*
