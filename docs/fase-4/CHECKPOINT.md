# Checkpoint · Fase 4 · Abertura, transições e áudio

Data: 2026-12-01. Sem commits, sem push, sem publicação. Status: **implementada; revisão independente consolidada abaixo. Critérios 4 e 8 permanecem PARTIAL**.

Pré-requisito: a Fase 2 consta como NÃO aprovada no próprio checkpoint (`docs/fase-2/CHECKPOINT.md`). Não foi corrigida nesta fase. A instrução do usuário mandou seguir mesmo assim; registrado aqui.

Ambiente: medições iniciais em `http://localhost:5174`; na retomada, Vite já ativo em `http://localhost:5173`. Viewport 1920×1080, DPR 1. Retomada com Browser Harness; capturas e leituras anteriores de frame time e heap preservadas.

## Medidas: antes × depois

| Medida | Antes | Depois |
|---|---|---|
| Clique → modo "drive", mesmo traçado (animação completa) | 855 ms (sem animação; a câmera já corria) | 1670 ms (animação de 1,4 s + crossfade) |
| Clique → kart acelera, mesmo traçado, animação pulada (Enter 50 ms após o clique) | 2716 ms (fim da contagem de 2,7 s) | 2712,9 ms (3,1 ms mais rápido; a contagem governa) |
| Clique → modo "drive", traçado escolhido em outro momento | 8578 ms (carregava na hora) | 532 ms (pré-carga na garagem; Entrar só habilita pronto) |
| Clique → modo "drive", versão curta (após a primeira largada) | — | 510,7 ms (≤ 0,8 s) |
| "Voltar à garagem" → "Entrar na pista" habilitado | 2492 ms (recarrega a página) | 308 ms (sem recarregar) |
| Frame time durante a transição (mesmo traçado, 6 s, inclui condução) | mediana 8,3 ms, p95 9,2 ms, máximo 108 ms, 4 quadros > 16,7 ms | mediana 8,3 ms, p95 9,2 ms, máximo 9,4 ms, 0 quadros > 16,7 ms |
| Memória JS (`performance.memory`) | ~81 MB (uma amostra) | 10 ciclos garagem↔pista: 79,5 → 79,3–80,8 MB após GC (picos de 104 MB antes do GC) |
| Revelação da garagem (primeira visita) | não existia | 2,40 s (limite 3 s) |
| Revelação da garagem (visitas seguintes) | não existia | 0,89 s (limite 1 s) |
| Revelação com movimento reduzido | não existia | fade de canvas de 300 ms, sem câmera |
| Transição com movimento reduzido | troca seca | fade de 300 ms; drive em 327 ms; acelera em 2724 ms |
| Altura do painel durante o carregamento | 560 px (carregando) → 603 px (pronto) | 603 px do primeiro quadro visível ao fim |
| Altura do painel na revisita, perfil com recorde | — | 664,33 px durante a carga e pronto |
| Volta à garagem, medição limpa | 2492 ms, recarregando | Menu pronto em 304,5 ms; recuo da câmera ≈ 1 s; mediana 8,3 ms, p95 9,1 ms, máximo 9,4 ms, 0 quadros > 16,7 ms |
| Termos técnicos na tela de carregamento | "WEBGPU", "KART + PILOTO", "PISTA", "pipelines", "WebGPU ativo" | "Garagem", "Motor", "Pista"; técnico só em "Detalhes técnicos" |

Medidas de áudio (navegador, gesto real): canal Música 0,35 na garagem; cai a 0 entre a partida do motor (~0,9 s) e o modo "drive" (fade de 0,6 s); contexto `none` antes de qualquer gesto.

Verificação na retomada: `npm test` → 76 testes, 75 passando, 0 falhando, 1 `todo` conhecido (GX-08: rig/skinning Blender; tenta usar `document` no Node). `npm run build` concluiu; aviso de bundle grande, 1.016,57 kB (>500 kB). Navegação normal: 0 erros e 0 exceções; 2 avisos (propriedade Three.js `iridescenceThicknessRange` obsoleta e logger padrão).

## Implementado

**Abertura e carregamento** (`index.html`, `src/main.js`, `src/copy.js`, `src/loading.css`)
- Mensagens para o jogador: "Preparando a garagem…", "Aquecendo o motor…", "Motor pronto. Preparando a pista…", "Preparando a pista…", com barra de progresso real ligada às etapas existentes.
- Detalhes técnicos (WebGPU, pipelines, arquivos) só dentro de "Detalhes técnicos". Badge "WebGPU ativo" saiu da barra superior.
- Espaço final reservado: controles presentes e invisíveis durante o carregamento; o status vira overlay sobre essa área. O painel fica invisível até o boot preencher recorde e traçado, então o primeiro quadro visível já tem a altura final.
- Aviso de WebGPU só para `WebGPUUnavailableError`.
- Falha: nomeia a etapa ("Falhou ao preparar a pista"), botão "Tentar de novo" (refaz a inicialização na mesma página, com canvas novos) e "Recarregar jogo".
- Barra parada por mais de 4 s mostra "Ainda carregando…".
- Falha simulada só em desenvolvimento: `?falha=carregamento` (uma vez). Não existe no build de produção (verificado no bundle).

**Revelação da garagem** (`src/garage-view.js`, `src/main.js`)
- Câmera começa num plano afastado (visível sob o carregamento) e desliza até o enquadramento padrão quando a cena fica pronta. Primeira visita 2,4 s; depois 0,9 s; flag em `localStorage` (`mlr.v1.garagem-vista`).
- Clique ou tecla pula para o fim. Movimento reduzido: só fade de 300 ms.

**Transição garagem → pista** (`src/main.js`, `src/loading.css`, `src/garage-view.js`)
- Ordem: painel e barra superior saem (280 ms) → câmera aproxima do cockpit (`enterTrack`, 1,4 s) → motor dá partida (`sound.startEngine`, canal Motor) → crossfade garagem→pista (350 ms) → modo "drive".
- Clique, Enter, Espaço ou Esc pulam para o fim. Na retomada, Esc concluiu uma revelação ativa; clique e Esc foram aceitos nos testes de pulo. Os tempos medidos variaram conforme o caminho de entrada.
- Depois da primeira largada da sessão (`sessionStorage`): versão curta (~0,5 s).
- Movimento reduzido: só fade de 300 ms.
- Nenhum quadro preto apareceu nas amostras. Não foi criado o "plano de cockpit com indicador" para pista não pronta: o botão fica desabilitado até a pista estar pronta (pré-carga), então a situação não ocorre.
- Enter inicia a pista só na garagem, com foco fora de controles interativos e sem seletor aberto. O botão mostra a tecla ENTER.
- O listener de teclado não quebra mais com alvo `window` (`e.target instanceof Node`).

**Pré-carga da pista escolhida** (`src/main.js`)
- Escolher outro traçado no seletor já dispara a construção da pista na garagem (reaproveita `switchTrack`). "Entrar na pista" fica desabilitado até pronto.
- Consequência aceita: a garagem mostra o overlay de carregamento durante a troca, mas a transição em si não espera mais.

**Volta à garagem sem recarregar** (`src/main.js`, `src/garage-view.js`, `src/loading.css`)
- Garagem fica viva durante a pista (laço parado, não destruído). Voltar é um crossfade de 300 ms; a câmera recua do cockpit em 1 s (`returnTrack`); rótulo "Entrar na pista" restaurado; painel de recorde recalculado antes de o menu reaparecer.
- Memória estável em 10 ciclos (ver medidas).

**Áudio** (`src/sound.js`, `src/music.js` novo, `test/sound.test.js`, `public/audio/SOURCES.md`, `index.html`, `src/main.js`)
- Canal **Música** no mixer (entre Motor e Efeitos), salvo como os outros (chave `song`). Padrão 1.
- A chave `music` continua sendo o slider "Motor" (áudio ocioso da garagem). Não foi renomeada, para não perder configurações salvas.
- Trilha: procedural, original, gerada em código (`src/music.js`): progressão em Lam (Am–F–C–G), 96 BPM, baixo pulsante, arpejo leve, chiado de hi-hat. Sem material de terceiros. Nenhum arquivo baixado.
- Cues (`playUiCue`, sintetizados, todos < 200 ms, dedupe de 80 ms): `click` (abrir/fechar seletor e picker), `favorite`, `confirm` (escolher traçado; clima e hora já tinham), `start` (Entrar na pista, antes do motor), `record` (novo recorde, sem fanfarra). Sem cue de hover.
- Nenhum som antes do primeiro gesto (verificado: contexto `none` até o clique real).
- Hook de depuração `globalThis.__mlrAudio` só em DEV (ausente no build).

**Microinterações** (`src/menu.css`, `src/track-selector.css`, `src/style.css`, `src/ui/picker.js`, `src/ui/track-selector.js`)
- Estados consistentes em botões, pickers, seletor, favoritos e áudio: hover (borda de destaque), foco visível (anel de acento com anel escuro interno), pressionado, desabilitado (`not-allowed`).
- Transições de cor e opacidade em 120 ms; com movimento reduzido, sem deslocamento nem escala.
- Verificado no navegador: contraste dos 44 textos visíveis do painel ≥ 4,5:1 após a correção do ENTER (1,24:1 antes). Capturas de hover, foco, pressionado e desativado: `07`, `08`, `23` e `24`.

## Decisões (com motivo)

1. **Visor fora.** No modelo de corrida o visor é material do capacete, não peça separada. O modelo da garagem não tem visor separado. Pelo prompt, o passo é pulado e nada foi modelado.
2. **Trilha procedural em vez de arquivo licenciado.** Nenhum download sem autorização. Lacuna de música licenciada registrada; o canal aceita a troca depois.
3. **Garagem viva na pista.** Recriar a garagem a cada volta recompilaria pipelines. Mantê-la custa memória, mas o boot já mantém as duas em memória, e o teste de 10 ciclos ficou estável.
4. **Pré-carga por seleção.** Carregar só no "Entrar" deixaria a transição esperar o carregamento. A garagem mostra overlay durante a troca, mas o clique em "Entrar" não espera.
5. **Painel invisível até o boot.** O HTML estático tinha o bloco de recorde em outra altura (164 px contra 97 px) até o JavaScript preencher o estado final. Esconder o painel nesse intervalo evita o salto.
6. **Falha simulada só em DEV.** `?falha=carregamento` existe apenas com `import.meta.env.DEV`. Verificado: o build de produção não contém a string.
7. **"Recarregar jogo" continua só no erro.** Hoje ele só aparece em erro, e o prompt pedia que o menu de pausa ficasse como está. Não foi alterado.

## Não feito ou não verificado

- **Recorde novo ao voltar:** a animação da Fase 3 é chamada no mesmo caminho (`celebrateNewRecord` ao entrar no menu), mas não foi produzida uma volta que batesse o recorde. O painel mostrou recorde existente `00:52.390` e última volta `00:54.910`; critério 8 fica PARTIAL.
- **Memória:** `performance.memory` sem GC forçado. A evidência prévia cobre 10 ciclos e heap após GC; não foi repetida na retomada. Não há contagem de recursos do renderer (`renderer.info`), que não é exposta.
- **Revelação:** agora há captura intermediária com `data-reveal="camera"` ativo e captura após Esc; tempos documentados continuam 2,40 s na primeira visita e 0,89 s nas seguintes.
- **Transição contínua:** início/meio/fim capturados para transição completa, curta e volta; não há gravação contínua de todos os frames, portanto ausência de preto é validada só nos quadros amostrados. Critério 4 fica PARTIAL.
- **Carregamento e aba oculta:** `createWorld` espera `requestAnimationFrame` antes de construir a cena. Em aba oculta, a carga só termina quando a aba volta. Comportamento pré-existente, não alterado. Visto no automatizado.
- **Anomalia de uma execução:** uma transição com capturas de tela caiu no ramo de aba oculta e voltou ao menu. Não reproduzida em execução limpa (sem capturas), que chegou a drive em 1670 ms.
- **Contraste (gancho de design):** os três alertas apontavam pares de tokens (`--text-strong`, `--text-soft` sobre `--garage-paper`) que não aparecem renderizados juntos. A medição do DOM achou só o ENTER (corrigido).
- **Dead CSS:** `main[data-entering]::after` em `src/menu.css` não é mais usado. Não removido, para não mexer em CSS fora do escopo.
- **Captura "antes" de carregamento:** `antes/01*` mostram o estado final (capturado após o carregamento). O carregamento antes está documentado pelas medidas de DOM (ver abaixo).
- **Captura `01-revelacao-apos-animacao.png`:** apesar do nome, mostra a tela de preparação da pista, não o enquadramento final da revelação. Capturas válidas de meio e fim/pulo são `31` e `32`.

## Arquivos

- Novos: `src/loading.css`, `src/music.js`, `docs/fase-4/CHECKPOINT.md`, `docs/fase-4/capturas/`.
- Alterados: `index.html`, `src/main.js`, `src/copy.js`, `src/garage-view.js`, `src/sound.js`, `src/menu.css`, `src/style.css`, `src/track-selector.css`, `src/ui/picker.js`, `src/ui/track-selector.js`, `test/sound.test.js`, `public/audio/SOURCES.md`.
- Movidos para `_to_delete/`: `02a-transicao-inicio.png` e `02c-transicao-fim.png` (capturas ambíguas); `25` e `26` (carga capturada antes do bootstrap/painel oculto); `29` (captura em modo de corrida, apesar do nome de revelação); `30` (pulo da revelação sem enquadramento validado). Nada foi apagado.

## Capturas

- `capturas/antes/`: 01 e 01a/b mostram o estado final (ready), não o carregamento. 02a–02c: transição original.
- `capturas/depois/`:
  - `00-carregamento-primeira-visita.png`: carregamento real, CPU a 20×. Mensagem para o jogador, trio Garagem/Motor/Pista, barra, painel na altura final.
  - `01-revelacao-apos-animacao.png`: nome incorreto; captura a mensagem "Preparando a pista…" durante carregamento.
  - `02a-transicao-1-inicio.png`, `02b-transicao-meio.png`: transição para a pista, com a câmera já aproximada do cockpit e painel saído.
  - `03-volta-garagem-apos-1s.png`: garagem após "Voltar à garagem", sem recarregar.
  - `04-falha-carregamento-tentar-de-novo.png`: falha simulada com nome da etapa e "Tentar de novo".
  - `05-garagem-final-menu.png`: recapturada em 1920×1080 com o código atual; a `04` também foi recapturada após a correção de layout.
  - `06-mixer-canal-musica.png`: mixer aberto com o canal Música.
  - `07-hover-entrar-na-pista.png` e `08-foco-entrar-na-pista.png`: hover e foco do botão.
  - `09-revisita-garagem.png`: menu na visita seguinte.
  - `10`–`12-transicao-completa-*`: início, sobreposição/crossfade e fim da transição completa.
  - `13`–`15-volta-garagem-*`: início, meio e fim da volta; recorde existente visível no fim.
  - `16`–`18-transicao-curta-*`: início, meio e fim da transição curta.
  - `19-pulo-esc-pista.png` e `20-pulo-clique-pista.png`: transições puladas por Esc e clique.
  - `21`–`22-reduced-motion-*`: transição com movimento reduzido.
  - `23-botao-pressionado.png` e `24-botao-desativado.png`: estados do botão.
  - `27-carregamento-revisita-visivel.png`: carga real em revisita; painel 664,33 px enquanto carrega e pronto.
  - `28-falha-real-tentar-novamente.png`: falha ao preparar pista; "Tentar de novo" chegou à garagem pronta em 9,35 s.
  - `31-revelacao-meio-validada.png` e `32-revelacao-pulada-validada.png`: meio da aproximação de câmera e estado final após Esc. A flag `mlr.v1.garagem-vista` foi restaurada para `1`.

## Revisão independente e consolidação

Dois revisores independentes examinaram capturas e medidas; o segundo fez a revisão final. Um NO-GO inicial para o critério de carregamento interpretou incorretamente o disclosure recolhido "Detalhes técnicos"; a revisão final marcou PASS, conforme a exceção explícita do prompt. O NO-GO inicial do baseline também foi substituído pela medição mais recente (2712,9 ms contra 2716 ms).

| Critério da seção 10 | Revisor final | Consolidado | Evidência / razão |
|---|---|---|---|
| 1. Carregamento sem jargão aberto e sem salto | PASS | PASS | `00` e `27`; disclosure técnico recolhido; revisita mediu 664,33 px durante carga e pronto. |
| 2. Falha identifica etapa e permite tentar de novo | PASS | PASS | `28`; retry concluiu na mesma página em 9,35 s. |
| 3. Revelação nos limites e pulável | PARTIAL | PASS | Medições 2,40 s/0,89 s; `31` mostra `data-reveal="camera"`; `32` e medição DOM confirmam conclusão após Esc. Teste anterior também confirmou clique. |
| 4. Transição sem preto e pulável por clique, Enter e Esc | PARTIAL | PARTIAL | Sequências `10`–`12`, `16`–`20`; entradas foram aceitas, sem preto nos quadros capturados. Não houve captura contínua de todos os frames. |
| 5. Largada pulada não mais lenta que baseline | PASS | PASS | 2712,9 ms vs 2716 ms. |
| 6. Transição curta ≤0,8 s | PASS | PASS | 510,7 ms até drive. |
| 7. `prefers-reduced-motion` usa fades ≤0,3 s | PASS | PASS | Fade medido em 280 ms; `21` e `22`. |
| 8. Volta ao enquadramento padrão e recorde atualizado | PASS | PARTIAL | `14` e `15` mostram retorno e recorde existente; nenhuma volta nova bateu o recorde nesta validação. |
| 9. Seta, Enter visível e proteção contra clique duplo | PASS | PASS | `05`, `23`, `24`; um único evento no clique duplo e botão desativado em `starting`. |
| 10. Canal Música persiste e faz fade | PASS | PASS | `06`; valor 0,23 persistiu após reload; fade de 0,35 a 0 durante partida. |
| 11. Sem som antes da interação/no hover; botão Som silencia | PASS | PASS | Contexto de áudio `none` antes do gesto; hover não criou cue; ganho Geral 0 ao desligar. |
| 12. Origem/licença de cada áudio novo documentada | PARTIAL | PASS | Revisor não recebeu o documento; conferência direta de `public/audio/SOURCES.md`: gravações licenciadas listadas e música nova procedural/original, sem arquivo de terceiros. |
| 13. Hover, foco, pressionado e desativado consistentes | PASS | PASS | Capturas `07`, `08`, `23`, `24`; contraste de 44 textos ≥4,5:1. |
| 14. Sem queda perceptível/vazamento após cinco ciclos | PASS | PASS | Evidência prévia de 10 ciclos: p95 9,1 ms, máximo 9,4 ms, 0 >16,7 ms; heap após GC 79,3–80,8 MB. Não repetido na retomada. |
| 15. Sem erro WebGPU/exceção no console | PASS | PASS | Navegação normal: 0 erros, 0 exceções; dois avisos não fatais. |
| Evidência adicional: primeira visita, revisita e falha | PASS | PASS | `00`, `27` e `28`; imagens vazias `25`/`26` movidas para `_to_delete`. |

Música `song` foi ajustada temporariamente para 0,23 para testar persistência; o estado original (sem preferência salva) foi restaurado ao fim. Sem alteração dos recordes locais.

## Subagentes e skills efetivamente usados

- Revisores: `review_fase4_evidence` e `review_fase4_final`; só avaliaram evidências, sem editar código.
- Skills carregadas e usadas: `superpowers:using-superpowers`, `superpowers:brainstorming`, `superpowers:subagent-driven-development`, `superpowers:dispatching-parallel-agents`, `superpowers:test-driven-development`, `superpowers:verification-before-completion`, `ponytail:ponytail`, `caveman:caveman`, `frontend-design:frontend-design`, `product-frontend-design`, `browser-harness`, Serena e RTK.
- Não disponíveis nesta sessão: `ui-ux-pro-max`, `anthropic-skills:ui-ux-design-system`, `anthropic-skills:canvas-design`, `ctx_execute`. Nenhuma skill foi inventada.

## Próximos passos

1. Fazer uma volta real que bata o recorde e capturar a volta à garagem com recorde novo; repetir sem recorde novo para fechar o critério 8.
2. Se for necessário fechar o critério 4 sem ressalvas, gravar ou amostrar continuamente o intervalo inteiro de transição para excluir quadro preto entre as capturas.
3. Decidir o destino do CSS morto (`data-entering`) e se a pré-carga deve mostrar overlay menos intrusivo.
4. Fase 2: os PARTIAL do próprio checkpoint continuam abertos; não foram corrigidos nesta fase por instrução do escopo.
