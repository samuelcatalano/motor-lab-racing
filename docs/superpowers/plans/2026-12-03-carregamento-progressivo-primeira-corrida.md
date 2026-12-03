# Carregamento progressivo da primeira corrida — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar o jogador preparar a sessão assim que a garagem estiver pronta e habilitar a largada somente quando a pista e as condições selecionadas estiverem prontas.

**Architecture:** Reaproveitar `onGarageReady` em `boot-world.js` como fronteira de prontidão da garagem. Separar esse estado da prontidão da pista em `main.js`, mantendo seletores ativos durante a preparação e atualizando a mensagem conforme a etapa. Guardar escolhas feitas antes de `world` existir; depois da preparação inicial, carregar a pista escolhida antes de habilitar a largada. Ajustar as regras responsivas existentes sem mudar a estrutura geral do menu.

**Tech Stack:** JavaScript ES modules, HTML, CSS, Vite, Three.js/WebGPU/WebGL 2, Browser Harness.

**Spec:** `docs/superpowers/specs/2026-12-03-carregamento-progressivo-primeira-corrida-design.md`

## Global Constraints

- Manter a garagem como tela inicial; não adicionar splash nem skeleton 3D.
- Downloads mostram porcentagem somente quando houver contagem confiável de bytes.
- Preparação sem progresso mensurável usa indicador contínuo e mensagem específica, sem estimativa inventada.
- Habilitar a largada somente quando a pista e as condições selecionadas estiverem prontas.
- Não alterar GLBs, piloto, geometria da pista, gráficos ou regra de cronometragem.
- Preservar mensagens de erro, recuperação e detalhes técnicos existentes.

## Review Focus

- Troca de pista durante o preparo inicial: a escolha precisa ser guardada e carregada após o primeiro boot; o botão não pode liberar a pista anterior. Verificar manualmente a troca e confirmar que a etapa reflete a seleção atual.
- Troca de clima/horário durante o preparo: o botão só pode liberar depois da condição atual estar pronta. Verificar manualmente os seletores e a largada.
- Falha de GPU ou de cena após a garagem aparecer: conservar opções indisponíveis quando necessário e expor a recuperação. Verificar manualmente um erro de inicialização e seu estado visual.
- Callback de garagem atrasado ou encerramento da inicialização: não reabilitar seletores nem largada depois de uma falha ou mudança de estado. Verificar o caminho de recuperação existente.
- Janela curta em paisagem: loading, escolhas e ação desabilitada precisam caber sem sobreposição nem rolagem inesperada. Verificar manualmente em 844 × 390.

---

### Task 1: Separar prontidão da garagem e da pista

**Files:**
- Modify: `src/main.js` (`showGarage`, `setConditionsBusy`, `startGame`, `showMenuReady`)
- Reference: `src/boot-world.js` (`onGarageReady` callback; keep the existing boundary)

**Interfaces:**
- Consumes: `createWorld(..., {onGarageReady})` calls the callback after the garage's first renderable frame; `world.prepareConditions(hour, wet, onProgress)` resolves when the selected race conditions are prepared.
- Produces: explicit UI state for garage availability and race readiness; one derived rule controls whether track/condition selectors and the start button are enabled.

- [ ] **Step 1: Define separate readiness state in `src/main.js`** — track whether the garage has rendered and whether the world has finished preparing the currently selected race conditions; do not infer either state from a shared busy flag.
- [ ] **Step 2: Release garage controls from `onGarageReady`** — reveal the live garage and allow session selections while track preparation continues; keep “Entrar na pista” disabled.
- [ ] **Step 3: Preserve settings changed before `world` exists** — update the pending `hour` and `wet` values, saved preferences and picker state; let `world.prepareConditions(hour, wet, startupProgress)` consume the latest values.
- [ ] **Step 4: Apply a track choice made during initial boot** — keep the selected track and record panel current; after the first world finishes loading, load the selected track before enabling start, and do not start driving automatically.
- [ ] **Step 5: Gate the start button by current selection readiness** — after a track or condition change, disable start until that selected track and conditions finish preparing; ignore stale completions when a newer selection supersedes them.
- [ ] **Step 6: Preserve failure and retry behavior** — on renderer, GPU, asset, or scene failure, avoid re-enabling unavailable controls and keep the existing recovery actions visible.

### Task 2: Communicate the active preparation stage

**Files:**
- Modify: `src/main.js` (`loadingProgress`, `updateLoading`, `setConditionsBusy`)
- Modify: `src/loading.css` (loading status and reserved menu slot)
- Modify: `src/menu.css` (desktop and short-window garage states)
- Modify: `src/pitlane.css` (responsive loading overrides)

**Interfaces:**
- Consumes: readiness state from Task 1 and the existing loading stage/progress callbacks.
- Produces: accessible stage copy and progress behavior for initial load, selected-track preparation, and recovery.

- [ ] **Step 1: Map progress events to player-facing stages** — distinguish garage availability, model/assets, and selected track preparation; use determinate progress only for measured bytes or known pipeline counts.
- [ ] **Step 2: Show the live garage and session choices during track preparation** — retain the existing status region without covering the choices or presenting disabled controls as active.
- [ ] **Step 3: Handle prolonged inactivity honestly** — after a reasonable idle threshold, change the copy to say that preparation continues and point to existing technical details/recovery; do not invent ETA or percentage.
- [ ] **Step 4: Check responsive layout rules** — ensure the loading status, selectable conditions, and disabled start action remain readable at desktop and 844 × 390 landscape sizes.

### Task 3: Build and inspect the first-run flow

**Files:**
- Inspect: startup, selected-track change, condition change, and recovery flows in the local browser.

**Interfaces:**
- Consumes: completed Tasks 1–2.
- Produces: a buildable implementation and recorded manual observations for the required states.

- [ ] **Step 1: Build the project** — run `npm run build`; expected result is a successful Vite production build.
- [ ] **Step 2: Inspect desktop startup** — use Browser Harness at 1440 × 900; verify the garage and session choices appear when the garage is ready while the start action stays disabled until the selected track is ready.
- [ ] **Step 3: Inspect selection changes and recovery** — change track and conditions during preparation; confirm no stale completion enables the start action and existing failure recovery remains available.
- [ ] **Step 4: Inspect short landscape startup** — use Browser Harness at 844 × 390; confirm the loading state and primary action do not overlap or disappear.

## Execution Handoff

The plan is small and its changes depend on the same readiness state, so native implementation in this session is the recommended execution method. Review the plan before implementation.
