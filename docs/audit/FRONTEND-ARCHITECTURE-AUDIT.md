# Frontend e arquitetura de sistema — Motor Lab Racing

Escopo: estrutura de módulos, separação de responsabilidades, ciclo de vida de recursos, estado, persistência, testabilidade e a fronteira entre UI e WebGPU.
Método: inventário de imports, contagem de listeners e de `dispose`, leitura dos pontos de entrada (`src/main.js`, `src/world.js`, `src/track.js`, `src/garage-view.js`), execução da suíte de testes (`node --test test/`). Nenhum arquivo de produção foi alterado.

Stack identificada (não presumida):
- JavaScript em módulos ES, **sem framework de UI**. A interface é HTML estático manipulado por `getElementById`-style (`get()` em `main.js`).
- **Vite 8.3.8** (dev e build) e **three 0.187.0** usando `three/webgpu` (renderer WebGPU, sem fallback WebGL).
- Dependências de runtime: só `three`. Dependências de desenvolvimento: só `vite`.
- Persistência em `localStorage`. Sem backend.

---

## 1. Diagnóstico em uma frase

A base é enxuta e o WebGPU está isolado em um módulo próprio, o que é bom. O risco está na concentração: `main.js` (667 linhas) é ao mesmo tempo composition root, controlador de UI, loop de animação e gerenciador de carregamento, e vários recursos (listeners, `resize`) não têm caminho de limpeza.

## 2. Arquitetura atual

```mermaid
flowchart LR
  HTML[index.html<br/>HTML estático + CSS] --> MAIN
  subgraph MAIN [main.js — 667 linhas]
    UI[Controle de UI<br/>picker, pausa, HUD, garagem]
    LOAD[Carregamento<br/>lâmpadas e progresso]
    LOOP[Loop rAF<br/>animate]
    STORE[Escolhas e recordes<br/>localStorage]
  end
  MAIN --> TRACK[track.js<br/>cronômetro, checkpoints, invalidação]
  MAIN --> DATA[kartodromo-tracks.js<br/>23 traçados, 621 linhas]
  MAIN --> DRIVE[drive.js<br/>física do kart]
  MAIN --> COND[conditions.js<br/>clima, hora]
  MAIN --> SOUND[sound.js<br/>grafo de áudio, 375 linhas]
  MAIN --> WORLD[world.js<br/>cena, 760 linhas]
  MAIN --> RENDER[webgpu-renderer.js<br/>Renderer + WebGPUBackend]
  WORLD --> GARAGE[garage-view.js<br/>840 linhas]
  WORLD --> KART[kart-view.js<br/>585 linhas]
  WORLD --> COCK[cockpit.js, driver-rig.js]
  WORLD --> ENV[weather-effects, woodland,<br/>track-lighting, surfaces, skid-marks]
  GARAGE --> KART
```

### Números que sustentam o diagnóstico

| Arquivo | Linhas | `addEventListener` | `removeEventListener` | Observação |
|---|---|---|---|---|
| `src/main.js` | 667 | **24** | **0** | Orquestração + UI + loop |
| `src/sound.js` | 375 | 5 | 2 | Listeners de documento com `{once}` |
| `src/world.js` | 760 | **1** | **0** | `window.resize` nunca removido |
| `src/garage-view.js` | 840 | — | — | Tem `dispose()` (linha 827) |
| `src/kart-view.js` | 585 | — | — | `dispose()` de geometrias (linhas 51–57, 140) |

## 3. Achados

### FE-01 — `main.js` como God module (P1, confiança Alta)
- **Evidência:** 667 linhas; importa `track`, `drive`, `world`, `webgpu-renderer`, `sound` e `conditions`; define o picker, o HUD, o carregamento (`updateLoading`, `showLoading`), a pausa, a persistência e o loop (`animate` em `main.js:172–174`).
- **Impacto:** qualquer mudança de UI passa pelo mesmo arquivo que o loop de simulação. Testar o HUD sem a cena não é possível hoje. Revisar a garagem exige ler o loop.
- **Recomendação (sem reescrever):** extrair três módulos com fronteira clara, mantendo o composition root em `main.js`:
  1. `ui/hud.js` — recebe um objeto de estado (`{lap, last, best, speed, status}`) e escreve no DOM. Não importa `world` nem `drive`.
  2. `ui/loading.js` — lâmpadas e progresso. Recebe eventos (`webgpu:ok`, `models:progress`, `track:ready`).
  3. `ui/picker.js` — seletores customizados (traçado, clima, período).
  `main.js` continua sendo o único lugar que liga simulação, cena e UI.
- **Critério de aceitação:** `ui/hud.js` pode ser importado em um teste sem `three` nem `world`; `main.js` cai abaixo de 400 linhas.

### FE-02 — Listeners sem caminho de remoção (P3, confiança Alta para a contagem; Média para o impacto; rebaixado de P1)
- **Evidência:** 24 `addEventListener` em `main.js` e nenhum `removeEventListener`. Em `world.js`, `window.addEventListener('resize', resize)` na linha 679 e nenhuma remoção. `createWorld` é chamado em `main.js:629`, dentro de `startGame`, uma vez por carregamento de página.
- **Impacto:** o acúmulo só ocorreria se a cena fosse recriada na mesma página. Não encontrei esse caminho: trocar de traçado recarrega a página (`main.js:444–452`, ver UX-16), e reiniciar a sessão (`Nova sessão`) não chama `createWorld`. Portanto o risco é teórico no fluxo atual e vira real só se alguém introduzir recriação sem recarga. Por isso o item caiu para P3.
- **Causa provável:** `createWorld` não tem `dispose()` que remova o handler. Os dois `dispose()` de `garage-view.js` cuidam só de geometrias, texturas e sombras.
- **Recomendação:** `createWorld` retorna `{dispose()}` que chama `window.removeEventListener('resize', resize)` e libera recursos. `main.js` chama `dispose()` antes de recriar. Para os listeners de `main.js`, agrupar em uma função `bindUi()` que retorna um `unbind()`.
- **Critério de aceitação:** se a cena passar a ser recriada na mesma página, após 10 recriações a contagem de `resize` no `window` continua em 1. Hoje o critério é preventivo.
- **Nota de confiança:** a contagem é medida; o crescimento em runtime não foi reproduzido no navegador. Marcar como hipótese a confirmar com 10 trocas e medição de listeners.

### FE-03 — Suíte de testes com falhas e sem script (P1, confiança Alta)
- **Evidência:** `node --test test/` executou **35 testes: 33 passam, 2 falham**. As falhas são:
  1. "Blender garage gloves enclose the rim without crossing its surface during menu movement" (teste de pegada da garagem).
  2. "one shared audio graph starts menu audio, then ramps it out on race transition" (`test/sound.test.js:82`: esperava função, recebeu `undefined`).
  `package.json` não tem script `test` (scripts: `dev`, `build`, `preview`). O diretório `test/` tem 20 entradas.
- **Comparação com a auditoria anterior** (`.impeccable/audit/2026-11-28T02-43-40Z__project.md`): o relatório citava duas falhas, uma em `cockpit-view.test.js` e outra em `garage-grip.test.js`. Nesta execução, o teste de cockpit **passa**, a falha de pegada da garagem **continua**, e a falha de áudio **é nova** para o relatório anterior. A lista mudou; o achado de que a suíte não roda pelo `npm` se mantém.
- **Impacto:** nenhuma regressão de pegada ou de áudio é bloqueada no CI, porque não há CI nem script.
- **Recomendação:** (1) adicionar `"test": "node --test test/"` ao `package.json`; (2) corrigir ou marcar como pendente as duas falhas, com causa registrada; (3) rodar `npm test` antes de qualquer build.
- **Critério de aceitação:** `npm test` retorna exit 0, ou retorna exit 1 com as falhas explicitamente listadas como conhecidas.

### FE-04 — Persistência com dois prefixos e sem módulo central (P2, confiança Alta)
- **Evidência:**
  - Escolhas de traçado, clima e período: `saveChoice` com prefixo `mlr.` (`main.js:15–16`, `:562`).
  - Melhor volta: `motor-lab:best:<id>[:wet]` (`src/track.js:85`).
  - Áudio: `sound.js:70` lê `globalThis.localStorage`, com chave própria.
- **Impacto:** três convenções para o mesmo tipo de dado (preferência do usuário). Uma limpeza de dados ou migração precisa conhecer as três. A chave de recorde usa o nome do jogo completo, a de escolha usa sigla.
- **Recomendação:** um módulo `storage.js` com prefixo único (`mlr.v1.`), funções `readChoice/saveChoice/readBest/saveBest` e versão de esquema. A migração é trivial, porque os valores são pequenos.
- **Observação verificada:** a escolha de clima e período persiste após recarregar (testado no navegador). Isso é desejado, mas precisa ser documentado porque muda a primeira impressão do jogador que volta.

### FE-05 — Dados de traçado misturados com render e metadados (P2, confiança Alta)
- **Evidência:** `src/kartodromo-tracks.js` (621 linhas) contém, na mesma estrutura, `id`, `name`, `width`, `seed`, `referenceLength`, `approximate`, `gates`, `curbs`, `source` (URL do site da fonte) e `points` (coordenadas). Não há separação entre dado de referência e dado de simulação.
- **Impacto:** para revisar a metragem de um traçado é preciso ler coordenadas. Para corrigir um nome, o arquivo inteiro é tocado. Coordenadas e nomes não têm versionamento próprio.
- **Recomendação:** separar `data/tracks/<id>.json` (coordenadas e gates) de `data/catalog.json` (nomes, fonte, metragem de referência, status "provisório"). O catálogo é a única fonte da garagem. Assim as correções de VIS-05 viram edição de um campo.

### FE-06 — Dois sistemas de seed e de geração de traçado (P3, confiança Baixa)
- **Evidência:** cada traçado tem `seed` próprio (valores como `1238936777` e `-1899539371`). A geração de geometria usa `seed` e `points`.
- **Pergunta aberta:** o `seed` é usado para gerar a pista ou só para decoração? Não consegui confirmar sem ler `track.js` por completo. Deixo como pergunta para o time.

### FE-07 — UI acoplada ao loop de cena (P2, confiança Média)
- **Evidência:** `main.js` importa `createWorld` e `WebGPUUnavailableError`. A mensagem de erro de WebGPU (`webgpu-renderer.js:10–13`) é uma classe de erro própria, o que é positivo. Mas o tratamento (`main.js:657`, "Inicialização interrompida") vive em `main.js`, então o estado de erro depende do loop de inicialização.
- **Recomendação:** o contrato de erro fica no `webgpu-renderer.js` (`{code, message, cause}`), e a UI só traduz `code` em texto. Isso permite testar o estado de erro sem WebGPU.

### FE-08 — Frame loop e recursos do garage preview (P2, confiança Média)
- **Evidência:** há quatro pontos de `requestAnimationFrame` em `main.js` (`:172`, `:174`, `:619`, `:649`) e um em `world.js:655`, usado como espera de dois frames. `preview?.dispose()` em `main.js:181` libera a prévia.
- **Impacto:** há mais de um laço de quadros para a garagem e para a corrida. Não é necessariamente um erro, mas sem um escalonador único é difícil garantir que apenas um laço esteja ativo.
- **Recomendação:** um único `frameScheduler` com registro de callbacks e pausa explícita (usado pela pausa e pelo `visibilitychange`).

### FE-09 — Textos de interface dentro do código (P3, confiança Alta)
- **Evidência:** mensagens em português estão em strings de JS, por exemplo `'Volta inválida · passe pela linha para tentar de novo'` (`main.js:576`), `'Sem volta registrada'` (`main.js:208`), `'Traçado provisório de Nova Odessa · metragem não publicada'` (`main.js:550`).
- **Impacto:** qualquer revisão de texto exige editar lógica. Não há como oferecer outro idioma nem revisar copy por ferramenta.
- **Recomendação:** tabela de textos (`copy.js`) com chaves; `main.js` usa chaves. Não é prioridade enquanto o jogo é só em português, mas a mudança é barata agora.

### FE-10 — Pontos positivos de arquitetura (confiança Alta)
- **Isolamento do WebGPU:** `webgpu-renderer.js` concentra criação do renderer, do backend e a verificação de `isWebGPUBackend`, e lança erro tipado. A UI não sabe como o renderer foi criado.
- **Atualização de HUD com guarda:** `setText` (`main.js:191–193`) só escreve no DOM quando o texto muda. Isso evita reflow desnecessário a cada quadro, mesmo com o HUD atualizando velocidade e cronômetro.
- **Descarte de geometria e textura:** `garage-view.js:827–836` e `kart-view.js:51–57` chamam `dispose()` para geometrias, texturas e sombras. A intenção está clara, mesmo que a cobertura não esteja completa.
- **Dependências mínimas:** uma dependência de runtime (`three`), uma de build (`vite`).
- **Primeiro gesto para o áudio:** `sound.js:372–373` registra `pointerdown` e `keydown` com `{once: true}`. A intenção é respeitar a política de reprodução automática do navegador. Não verifiquei o restante do fluxo de criação do contexto.
- **Áudio reage à visibilidade da página:** `sound.js:309` escuta `visibilitychange`. Não li a ação tomada; a pausa do jogo ao perder o foco aparece em auditorias anteriores e não foi confirmada aqui.

## 4. Riscos, por categoria pedida

| Risco | Situação | Evidência |
|---|---|---|
| God objects | Sim | FE-01 |
| Componentes grandes | Sim | `main.js` 667, `garage-view.js` 840, `world.js` 760 |
| Acoplamento forte | Parcial | UI importa `world` e `webgpu-renderer` diretamente (FE-07) |
| Estado duplicado | Parcial | Escolhas em `mlr.*` e recordes em `motor-lab:*` (FE-04) |
| Race conditions | Não confirmado | Não há evidência observada; `await createWorld` em `main.js:629` sem guarda de reentrância é candidato a revisar |
| Memory leaks | Sim (provável) | FE-02 |
| Listeners não removidos | Sim, sem efeito observável no fluxo atual (troca de traçado recarrega a página) | 24 em `main.js`, 1 em `world.js` (FE-02, P3) |
| Renderizações desnecessárias | Não | `setText` com guarda (FE-10) |
| Dependências circulares | Não observado | Grafo de imports acima é acíclico nas partes lidas |
| Código morto | Não verificado | Não rodei análise de cobertura |
| Duplicação | Sim, leve | Dois `dispose()` com padrões parecidos; dois CSS com botões parecidos |
| Abstrações prematuras | Não | Não encontrei fábricas ou interfaces sem uso |

## 5. Arquitetura proposta (conceitual)

```mermaid
flowchart LR
  HTML[index.html] --> MAIN[main.js<br/>composition root]
  MAIN --> UI[ui/<br/>hud, loading, picker, pause]
  MAIN --> SIM[simulação<br/>drive, track, conditions]
  MAIN --> SCENE[cena<br/>world, garage-view, kart-view]
  MAIN --> AUDIO[sound.js]
  UI --> STATE[(estado observável<br/>lap, speed, status)]
  SIM --> STATE
  SCENE --> RENDER[webgpu-renderer.js<br/>erro tipado]
  MAIN --> STORE[storage.js<br/>mlr.v1.*]
  DATA[(data/catalog.json<br/>data/tracks/*.json)] --> SIM
  DATA --> UI
```

Ganho esperado: a UI passa a depender de um estado observável, não do loop. O HUD pode ser testado sem `three`. A persistência e os dados de traçado têm um lugar cada.

## 6. Ordem de execução sugerida (pré-requisito do redesign)

1. **FE-02** (rebaixado a P3): `dispose()` em `createWorld` e remoção do `resize`. Não é pré-requisito do fluxo atual, porque trocar de traçado recarrega a página. Vira pré-requisito se a troca passar a ser feita sem recarga (UX-16).
2. **FE-03**: script `npm test` e decisão sobre as duas falhas. É pré-requisito de qualquer refatoração depois.
3. **FE-04**: `storage.js` com prefixo único. Barato e reduz risco de migração.
4. **FE-01**: extração de `ui/hud.js` primeiro, porque o redesign do HUD depende dele.
5. **FE-05**: separação de dados de traçado, antes de corrigir VIS-05.
6. **FE-08**: escalonador de quadros, depois que a UI estiver separada.

## 7. O que não recomendo agora

- Reescrever em framework de componentes (React, Vue ou similar). O HUD é pequeno e o ganho não compensa o custo nem o risco sobre a cena WebGPU.
- Trocar o renderer ou introduzir fallback WebGL. O README e o código deixam claro que WebGPU é requisito; mudar isso é decisão de produto.
- Criar camada de eventos genérica antes de haver dois consumidores reais.

## 8. Limitações

- Li `main.js`, `world.js`, `track.js` e `garage-view.js` em trechos dirigidos por busca, não integralmente. Afirmações sobre o restante do fluxo são de nível médio.
- Não medi cobertura de código nem rodei análise de dependências circulares de ferramenta; a avaliação é por inspeção de imports.
- Não reproduzi o crescimento de listeners em runtime (FE-02 é hipótese com contagem medida).
- O arquivo `src/world.js` tem uma alteração não commitada que pertence ao usuário. A auditoria foi feita sobre essa árvore de trabalho e não a alterou.
