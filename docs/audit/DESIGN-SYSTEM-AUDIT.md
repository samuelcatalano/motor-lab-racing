# Design system — diagnóstico e proposta

Pergunta da auditoria: existe um design system real ou apenas estilos independentes?

**Resposta curta:** existe uma base de variáveis CSS (25 declarações), mas o sistema real é a soma de valores soltos. As variáveis cobrem uma fração pequena do que está em uso. Não há escala tipográfica, de espaçamento, de raio, de elevação nem de movimento. Os componentes são estilizados por seletor de página, não por padrão reutilizável.

Fontes de dados: `src/style.css` (932 linhas), `src/menu.css` (614 linhas), `index.html` (177 linhas), medições no navegador e contagem por `grep`.

---

## 1. Números medidos

| Dimensão | Medida | Leitura |
|---|---|---|
| Declarações de custom property (`--`) | 25 | Base existe, mas pequena |
| Ocorrências de cor hexadecimal | **198** | Cores espalhadas |
| Valores hexadecimais distintos | **148** | Quase nenhum token de cor reutilizado |
| Valores de `font-size` distintos | **47** (incluindo `clamp`) | Sem escala |
| Valores de `border-radius` distintos | **8** (0, 2px, 3px, 4px, 6px, 8px, 999px, 50%) | Sem escala |
| Valores de `z-index` | 1, 2, 3, 5, 6, 9, 10 | Sem escala nomeada |
| Durações de transição distintas | **16** (60 ms a 1,8 s) | Sem motion tokens |
| Declarações de `box-shadow` | 16 | Sem níveis de elevação |
| Usos de `#000` | 3 ocorrências em 2 linhas (`text-shadow`) | Contraria a regra de cinza-ardósia da sua diretriz |
| Famílias de fonte declaradas via `font-family` | 1 explícita + 3 via `--display` e `--digits` | Pilha duplicada em 4+ lugares |

## 2. O que existe e funciona

- **Variáveis de domínio no `:root`.** As 25 variáveis incluem `--display` (`"Avenir Next Condensed", "Bahnschrift", "Arial Narrow"`) e `--digits` (`"SF Mono", "Menlo", "Consolas", monospace`). Já separam papel tipográfico de família, o que é o início certo.
- **Uso consistente de dígitos tabulares no cronômetro.** O HUD usa a família de dígitos com largura fixa, então o tempo não "dança" a cada centésimo. É uma decisão de design de dados bem feita.
- **Respeito a `prefers-reduced-motion`.** Há blocos em `style.css:921`, `menu.css:186` e `menu.css:204` que desligam transições e a entrada da garagem.
- **Estados de foco.** Existem quatro regras `:focus-visible`. A cobertura não foi medida por tabulação, mas a intenção está no código.

## 3. Achados

### DS-01 — Cores sem tokens de uso (P1, confiança Alta)
- **Evidência:** 198 ocorrências, 148 valores distintos. Os mais usados são `#ffd433` (12 vezes, o amarelo de acento), `#f5eee0` (11, creme de texto), `#c0ccd7` (5), `#ffe66e` (4, variante clara do amarelo), `#101d32` (3, navy de painel). Vários valores são quase iguais: `#ffd433`, `#ffd43380` e `#ffd4331a` são o mesmo amarelo com alfa diferente.
- **Impacto:** trocar a cor de acento exige editar dezenas de linhas, com risco de deixar uma antiga. A auditoria de cor fica impossível.
- **Causa:** tokens criados para alguns elementos e não aplicados ao resto.
- **Recomendação:** criar primitivos (`--ink-900`, `--ink-700`, `--paper-100`, `--signal-400`) e semânticos (`--surface-panel`, `--text-primary`, `--accent-action`, `--accent-state`). Substituir os 148 valores pelos semânticos em lote, com regex controlada e revisão visual por tela.
- **Critério de aceitação:** nenhum hexadecimal fora do arquivo de tokens; grep retorna zero resultados em `style.css` e `menu.css`.

### DS-02 — Escala tipográfica inexistente (P1, confiança Alta)
- **Evidência:** 47 valores de `font-size`. Exemplos: `.5rem`, `.54rem`, `.56rem`, `.57rem`, `.66rem`, `.68rem`, `.7rem`, `.72rem`, `.75rem`, `.78rem`, `.84rem`, `.85rem`, e vários `clamp()` diferentes para títulos. Medido na garagem: 39 de 49 nós de texto visível abaixo de 12 px.
- **Impacto:** a leitura cai em telas de 1080p e em monitores grandes. O sistema não tem como passar em uma regra de tamanho mínimo.
- **Recomendação:** escala de 8 degraus com base 16 px e razão fixa, por exemplo: `--text-2xs 12px` (rótulo mínimo, caixa-alta permitida), `--text-xs 13px`, `--text-sm 14px`, `--text-md 16px`, `--text-lg 20px`, `--text-xl 28px`, `--text-2xl 40px`, `--text-3xl 56px`. Títulos de HUD usam `clamp` só entre dois degraus da escala.
- **Critério de aceitação:** nenhum texto visível abaixo de 12 px; `font-size` só usa tokens.

### DS-03 — Raios sem escala (P2, confiança Alta)
- **Evidência:** 8 valores, incluindo 2 px, 3 px, 6 px e 8 px no mesmo painel. Cartões, botões, chips e teclas usam raios diferentes sem regra.
- **Recomendação:** três raios e um pill: `--radius-sm 2px` (teclas e chips), `--radius-md 4px` (botões e campos), `--radius-lg 8px` (painéis), `--radius-pill 999px` (status). Remover `3px` e `6px`.
- **Nota:** a diretriz da sua skill pede cantos consistentes. Hoje há 8 valores, e a diretriz pede uma escala de 4 / 8 / 16 com o raio dependente do tamanho do elemento.

### DS-04 — Sombras sem níveis (P2, confiança Alta)
- **Evidência:** 16 declarações de `box-shadow` e `text-shadow` com blur e cor variados. Três ocorrências de `#000` puro em `text-shadow` (`style.css:80`, duas vezes na mesma linha; `style.css:655`), contra a regra de tons de cinza-ardósia.
- **Recomendação:** três níveis de elevação e um para texto sobre cena 3D: `--elev-1` (campos), `--elev-2` (painéis sobre a cena), `--elev-3` (modal e pausa), `--text-scrim` (sombra de texto sobre a cena, com cinza-ardósia e não preto).
- **Critério de aceitação:** `box-shadow` só referencia `--elev-*`; `#000` zero ocorrências.

### DS-05 — Z-index sem escala (P2, confiança Alta)
- **Evidência:** valores 1, 2, 3, 5, 6, 9 e 10, em 9 ocorrências. Não há valor nomeado. O cabeçalho usa `z-index: 3`, o painel de áudio é `auto` dentro de `details` (ver UI-06 no documento de UI).
- **Recomendação:** `--z-scene 0`, `--z-hud 10`, `--z-panel 20`, `--z-popover 30`, `--z-overlay 40`. O painel de áudio precisa estar em `--z-popover`.

### DS-06 — Motion sem tokens (P2, confiança Alta)
- **Evidência:** 16 durações distintas: `60ms`, `130ms`, `160ms`, `.16s`, `.18s`, `190ms`, `.2s`, `250ms`, `380ms`, `440ms`, `460ms`, `500ms`, `650ms`, `1.1s`, `1.15s`, `1.2s`, `1.8s`. Algumas são de HUD, outras de entrada de tela.
- **Impacto:** a sua diretriz pede 200–300 ms, ease-in-out. Há transições de 1,8 s e de 60 ms sem critério.
- **Recomendação:** tokens `--motion-micro 120ms` (estados de hover e foco), `--motion-ui 200ms` (painéis e seletores), `--motion-scene 320ms` (troca de tela), e `--ease-standard` (ease-in-out). Entrada de tela com 1,1 s a 1,8 s é permitida só no carregamento inicial.
- **Critério de aceitação:** nenhuma `transition` com duração fora dos tokens.

### DS-07 — Estilos por seletor de página, não por componente (P2, confiança Alta)
- **Evidência:** a pausa repete o painel de garagem (UI-08). O seletor de traçado, o de clima e o de período usam estilos próprios com nomes diferentes (`.picker-trigger`, `.picker-options`, `.picker-arrow`). Os botões têm pelo menos três variantes com nomes diferentes (`primary`, `pre-grid`, `audio`).
- **Recomendação:** inventário de componentes com variantes nomeadas. Proposta mínima: `Button (primary, secondary, ghost)`, `Select (trigger, options)`, `Keycap`, `Chip (status)`, `Lap card (current, last, best)`, `Panel (garage, pause, error)`, `Lamp (idle, active, done, error)`, `Slider`, `Toggle`.

### DS-08 — Dois arquivos de estilo com domínios sobrepostos (P2, confiança Média)
- **Evidência:** `style.css` cuida de HUD e pista; `menu.css` cuida de garagem e pausa. Ambos declaram cores, fontes e raios próprios e reaproveitam a mesma família de botão.
- **Recomendação:** `tokens.css` (primitivos e semânticos) importado primeiro; `hud.css`, `menu.css` e `loading.css` consomem apenas tokens. Não é necessário framework de CSS nem ferramenta de build nova: um arquivo de tokens e a convenção são suficientes.

### DS-09 — Tema único (P3, confiança Alta)
- **Evidência:** só há tema escuro. A cena 3D já é escura à noite; a interface de garagem é navy.
- **Recomendação:** não criar tema claro agora. O produto é de corrida noturna e de ambiente de cockpit. Se houver tema alternativo no futuro, ele entra como camada de semânticos.

## 4. Proposta de arquitetura de tokens (conceitual)

Três camadas, sem ferramentas novas:

1. **Primitivos** (valores brutos): ramos de cinza-ardósia (50–950), amarelo de telemetria (50–900), creme (50–100), verde de status, vermelho de alerta, escala de espaço (base 8 px), escala de tipo, escala de raio, escala de z-index, escala de movimento.
2. **Semânticos** (intenção): `surface.panel`, `surface.scrim`, `text.primary`, `text.secondary`, `text.disabled`, `accent.action`, `accent.state`, `status.ok`, `status.warn`, `status.error`, `focus.ring`.
3. **Componentes** (usados só quando há variação): `button.primary.bg`, `lapcard.best.fg`, `lamp.error.bg`. Só criar quando o componente tiver mais de uma variante.

### Escala proposta

| Token | Valor | Uso |
|---|---|---|
| `--space-1` | 4 px | Espaço interno de teclas |
| `--space-2` | 8 px | Espaço entre rótulo e campo |
| `--space-3` | 16 px | Padding de painel |
| `--space-4` | 24 px | Separação de seções |
| `--space-5` | 32 px | Separação de blocos |
| `--space-6` | 48 px | Margem de tela |
| `--target-min` | 44 px | Altura mínima de alvo interativo |

### Regras que a proposta protege
- Contraste de texto normal ≥ 4,5:1 (medido hoje: 9,7 a 16,1, acima do mínimo).
- Alvo interativo ≥ 44 px (hoje o botão Áudio tem 40 px).
- Texto visível ≥ 12 px (hoje 39 de 49 nós estão abaixo).
- Nenhum `#000` puro.
- Amarelo de acento só em uma função por tela (ver VIS-02).

## 5. Estados a cobrir por componente

Tratamento proposto para cada componente interativo (Default, Hover, Active, Disabled, Loading, Empty, Error, Focus):

- **Hover:** mudança de cor de fundo ou de borda, sem mover o layout (não usar `scale`).
- **Active:** fundo um degrau mais escuro, sem sombra extra.
- **Disabled:** opacidade de texto em 40% e cursor padrão. Hoje esse estado não aparece quando o jogo não inicia (UI-03).
- **Loading:** lâmpada em estado "em andamento" (o padrão já existe no carregamento).
- **Empty:** texto factual e curto (o padrão "SEM VOLTA REGISTRADA" está correto).
- **Error:** borda vermelha de status e texto de causa e ação.
- **Focus:** anel de 2 px usando `--focus-ring`, com offset de 2 px. Hoje há regras, mas não medi cobertura.

## 6. Plano de execução (sem reescrever)

1. Criar `tokens.css` com primitivos e semânticos (sem mudar valores visíveis ainda).
2. Substituir hexadecimais por semânticos em lote, por arquivo, com comparação visual de cada tela.
3. Trocar tamanhos de fonte pela escala, começando pelos 39 nós abaixo de 12 px.
4. Trocar raios, sombras, z-index e transições pelos tokens.
5. Revisar componentes duplicados (pausa x garagem) e unificar.
6. Grep de conformidade no fim: zero hexadecimais, zero `#000`, zero tamanho de fonte fora da escala.

## 7. O que não recomendo

- Não adotar biblioteca de componentes (o jogo é canvas + HTML simples; uma biblioteca adiciona peso e não resolve o problema de tokens).
- Não criar tema claro agora.
- Não criar sistema de geração de tokens (Style Dictionary ou similar) para um projeto com um único arquivo de estilo por domínio.
