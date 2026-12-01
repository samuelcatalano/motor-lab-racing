# Roadmap de implementação

Organizado pelas fases pedidas no briefing. Cada item cita o ID do documento de origem. Esforço relativo: **P** (até 1 dia), **M** (2 a 5 dias), **G** (mais de 1 semana). Os esforços são estimativas de ordem de grandeza, não compromissos.

**Regra desta versão:** antecipei para fases anteriores as correções de arquitetura que são pré-requisito de redesign (ver seção "Antecipações").

---

## Status das fases 3 a 6 (rodada atual)

Verificado no navegador quando indicado; o resto está implementado e testado em unidade, ou só lido no código.

**Fase 3, UI/UX**
- 3.1 feito (verificado): grupos "Traçado original" e "Kartódromo Nova Odessa", busca acima de 12 itens, Esc fecha a busca e o seletor.
- 3.2 feito (verificado): selo "provisório"; a garagem mostra "Indisponível em traçado provisório"; o cronômetro não grava recorde nem setores em traçado provisório (teste).
- 3.3 feito (verificado): "Hora do dia" no lugar de "Período".
- 3.4 feito (verificado): linha de efeito do clima abaixo do seletor.
- 3.5 feito (verificado): na pausa, seletor e clima somem; ficam os cartões de volta e as ações.
- 3.6 feito (verificado): rótulo "Recorde na chuva" quando o clima é molhado.
- 3.7 parcial: tempo estimado no progresso do download, implementado; não verificado, porque o download em cache é quase instantâneo.
- 3.8 feito (verificado): três luzes vermelhas e depois verde; a entrada do kart fica bloqueada durante a contagem (W sem efeito a 1,2 s; acelera depois do verde).
- 3.9 feito (verificado): minimapa com 200 px de largura.
- 3.10 feito: na visão do piloto, o mostrador do volante é a única leitura de velocidade e volta.
- 3.11 feito: cronômetro atual em cor de alerta quando a volta é inválida (atributo `data-invalid` no HUD).
- 3.12 parcial: nota "Volta · ±x s em relação ao melhor" por 4 s, testada em unidade; a volta completa não foi reproduzida no navegador.
- 3.13 feito na Fase 0.
- 3.14 feito (verificado, uma troca por carregamento): escolher outro traçado no menu e tocar em "Entrar na pista" não recarrega mais a página. `createWorld` ganhou `dispose()` e `main.js` recria os canvas `#scene` e `#garage` e refaz a carga na mesma página. Verificado no navegador: Vale do Cedro → Rosberg sem recarga (o marcador de `window` sobreviveu), pórtico "ROSBERG" e minimapa do traçado novo, loop de animação único (63 quadros/s), troca de clima depois da troca e console sem erros. Resíduos: "Voltar à garagem" ainda recarrega a página (`location.replace`), então só há uma troca por carregamento; o caminho de recuperação por recarga, se a carga falhar, não foi exercitado.

**Fase 4, imersão**
- 4.1 NÃO feito: LOD de props exige modelagem no Blender.
- 4.2 NÃO feito: correção do rig das luvas exige Blender. O teste `garage-grip` segue marcado como `todo`.
- 4.3 NÃO alterado: nuvens já existem no shader (`src/track-lighting.js`), mas não aparecem nas capturas. Ajustar a cobertura exige avaliação visual.
- 4.4 dado verificado: o Vale do Cedro tem 5 zebras no dado (`curbs`); visual não confirmado.
- 4.5 NÃO feito: câmera de entrada de 900 ms exige mudança no loop de câmera, em `main.js` e `world.js`.
- 4.6 NÃO feito: a mixagem de áudio exige escuta.
- 4.7 NÃO feito: escala dos props exige medição e decisão de asset.

**Fase 5, arquitetura e performance**
- 5.1 parcial: `src/ui/picker.js` criado (seletor com um aberto por vez). `ui/loading.js` ficou para depois.
- 5.2 feito: erro de WebGPU com código estável `webgpu-unavailable`.
- 5.3 NÃO feito: os quatro pontos de rAF têm ciclos diferentes e não foram unificados nesta rodada.
- 5.4 feito: catálogo e geometria separados em módulos JS (`src/data/`).
- 5.5 parcial: `src/copy.js` com os textos de carregamento, erro, recorde e seletor. Os demais textos ainda estão em `main.js`.
- 5.6 NÃO feito: sem hardware de faixa média.
- 5.7 NÃO aplicado: o critério (reflow medido) não foi atendido; não há evidência para reduzir a 30 Hz.
- 5.8 feito (verificado).
- 5.9 feito: heap JavaScript medido em dez reinícios de sessão: 83 a 90 MB, sem tendência de alta (`performance.memory`, valor aproximado).
- 5.10 feito junto com o 3.14: `dispose()` de `createWorld` remove o listener de `resize` e libera garagem, cena e renderer. Resíduo: render targets de reflexo (`lighting.reflections`) e objetos presos à câmera (cockpit) não são liberados explicitamente; sem medição de memória com trocas repetidas, porque a interface só permite uma troca por carregamento.

**Fase 6, inovação**
- 6.1 revertido a pedido do titular: os glifos de traçado no seletor foram apagados (o resultado visual não ficou aceitável). A silhueta grande na garagem continua.
- 6.2 parcial: delta por setor contra o melhor setor gravado, com nota no HUD por 2,5 s. Testado em uma pista simulada; não verificado numa corrida real.
- 6.3 NÃO feito: ghost car exige duplicar o kart e gravar a pose, em `world.js`.
- 6.4 parcial: gráfico SVG da última volta na garagem. Implementado; a renderização não foi exercitada numa volta real.
- 6.5 parcial: histórico das últimas 60 voltas válidas no armazenamento, com contagem na garagem. Não há tela de lista.
- 6.6 NÃO feito: replay exige gravação de pose e câmera.

**Pendências que dependem de você:** `src/world.js` (6.3, 6.6), assets 3D (4.1, 4.2, 4.7), escuta de áudio (4.6), hardware médio (5.6) e a aprovação visual das texturas comprimidas (1.10).

## Antecipações (pré-requisitos movidos para trás)

| Correção | Movida de | Para | Motivo |
|---|---|---|---|
| FE-03 — script `npm test` e decisão sobre as falhas | Fase 5 | Fase 0 | Sem teste rodável, nenhuma refatoração pode ser validada |
| FE-05 — separar catálogo de traçados | Fase 5 | Fase 1 | Necessário antes de corrigir os nomes (VIS-05) sem editar coordenadas |
| FE-04 — `storage.js` com prefixo único | Fase 5 | Fase 2 | Necessário antes do redesign da garagem, que muda o que é persistido |
| FE-01 (parte HUD) — `ui/hud.js` | Fase 5 | Fase 2 | Pré-requisito do redesign de HUD da Fase 3 |

---

## Fase 0 — Critical fixes

**Status de execução:**
- 0.1 decidido: nomes mantidos, como o kartódromo publica (decisão do titular).
- 0.2 parcial: "motorlab.com.br" é marca do titular, autorizada pelo irmão. "CONTACT US" e o nome no macacão seguem abertos, sem decisão.
- 0.3 sem mudança: as grafias "Vestappen" e "Russel" são as do site oficial.
- 0.5 feito: `npm test` passa com 33 testes; 2 estão marcados como `todo` com a causa escrita no próprio teste (áudio desatualizado; pegada das luvas, problema de rig).
- 0.6 feito e verificado no navegador (`evidence/25-erro-webgpu-fase0.png`).

**Objetivo:** eliminar riscos legais e de correção que bloqueiam qualquer lançamento.

| # | Tarefa | IDs | Esforço | Dependência |
|---|---|---|---|---|
| 0.1 | Decisão sobre nomes de pilotos e equipes nos traçados; registrar decisão | VIS-05 | P (decisão) + M (troca) | Jurídico e parceiro do kartódromo |
| 0.2 | Remover textos de terceiros do 3D (motorlab.com.br, CONTACT US, nome no macacão) ou documentar licença | VIS-04, GX-09 | M | Rastrear origem nas texturas |
| 0.3 | Corrigir grafias "Vestappen" e "Russel" nos dados e nos IDs | VIS-05 | P | 0.1 |
| 0.5 | Script `npm test`; triagem das duas falhas (pegada e áudio) com causa registrada | FE-03 | P | nenhuma |
| 0.6 | Estado de erro de WebGPU: esconder controles, orientação de navegador | UI-03, UI-04 | M | nenhuma |

**Riscos:** a decisão do item 0.1 pode atrasar. Mitigação: os itens 0.5 e 0.6 seguem em paralelo.

**Critérios de aceitação:**
- Nenhum nome de pessoa real ou grafia errada no build, ou decisão registrada por escrito.
- Nenhum texto de terceiro sem origem documentada.
- `npm test` retorna código 0, ou as falhas estão listadas como conhecidas com causa.
- Estado de erro sem controles inativos visíveis.

---

## Fase 1 — Quick wins

**Status de execução (feito):**
- 1.1 feito: 0 nós visíveis abaixo de 12 px na garagem (medido). Todas as frações de `font-size` abaixo de 0,75 rem foram elevadas.
- 1.2 feito: IBM Plex Mono (OFL 1.1) autohospedada em `src/fonts/`, com licença incluída. Verificada como carregada.
- 1.3 feito: botão Áudio com 44 px de altura (medido).
- 1.4 feito: o botão Câmera mostra o modo ativo; o rótulo muda com a tecla C.
- 1.5 feito: pílula PRONTO removida do CTA.
- 1.6 feito: frase "Grid pronto" removida. Efeito colateral: o aviso de leitor de tela para "pronto" deixou de ser anunciado.
- 1.7 feito: o cabeçalho sobe acima do cartão. Medido: o painel de áudio é o elemento no topo onde se sobrepõe ao registro de recorde.
- 1.8 parcial: regra de CSS verificada (`data-camera="2"` esconde cronômetro e velocidade do HUD). O caminho completo pela tecla C no cockpit não foi exercitado: a pausa automática por perda de foco interrompeu o teste.
- 1.9 feito: catálogo (`src/data/kartodromo-catalog.js`) separado da geometria (`src/data/kartodromo-geometry.js`). Conteúdo verificado como idêntico ao anterior.
- 1.10 medido, não aplicado: Draco reduz o kart da garagem de 21,56 para 16,88 MB; Meshopt, para 17,42 MB. O Mixamo vai de 21,61 para 17,08 MB (Draco). Texturas são 76–77% dos bytes, então a compressão de malha sozinha não resolve. Próximo passo: texturas (resolução ou WebP/KTX2), com aprovação visual.
- 1.11 parcial: unidade em MB decimal. A soma dos dois GLBs não foi feita: o progresso do kart da garagem passa por `src/world.js`, que tem a sua alteração não commitada.

**Objetivo:** ganho alto de legibilidade e clareza com baixo esforço.

| # | Tarefa | IDs | Esforço |
|---|---|---|---|
| 1.1 | Piso de 12 px para todo texto visível (ajuste de tamanho, sem tokens ainda) | UI-01 | P |
| 1.2 | Fonte de rótulo que existe em todas as plataformas (autohospedada, OFL) em vez de SF Mono | UI-02 | P (+ asset pequeno) |
| 1.3 | Botões de ação e Áudio com altura mínima de 44 px | UI-05 | P |
| 1.4 | Câmera ativa com nome visível no botão | UI-07, GX-02 | P |
| 1.5 | Remover pílula "PRONTO" redundante no CTA | UX-03 | P |
| 1.6 | Remover "Grid pronto. Você já pode largar." (redundante) | UX-14 | P |
| 1.7 | Painel de áudio com z-index de popover (sem sobrepor "Recorde pessoal") | UI-06 | P |
| 1.8 | Velocidade num único lugar por câmera (cockpit) | GX-05 | P |
| 1.9 | Catálogo de traçados separado de coordenadas | FE-05 | M |
| 1.10 | Compressão de GLB: **medir** Draco/Meshopt em `garage-kart.glb` e em `__mixamo-kart.glb`, comparar visualmente | PERF-01 | M |
| 1.11 | Progresso de carregamento em MB decimal, somando todos os GLBs | PERF-02, UX-15 | P |

**Dependências:** 1.9 antes de 0.3 se os nomes forem trocados por IDs novos. 1.10 é independente.

**Riscos:** 1.2 muda a aparência de todos os rótulos. Mitigação: captura antes e depois das telas da garagem, pausa e HUD.

**Critérios de aceitação:**
- 0 nós visíveis abaixo de 12 px na garagem (medido com o mesmo script usado na auditoria).
- Alvos interativos com altura ≥ 44 px.
- Nome da câmera visível sem interação.
- Download do conjunto principal caiu com comparação visual aprovada, ou o item é descartado com registro.

---

## Fase 2 — Visual foundation

**Status de execução (feito):**
- 2.1 feito: direção B aprovada.
- 2.2 feito: `src/tokens.css` com 148 primitivos de cor (valores exatos), semânticos, escala tipográfica, raios, elevação, camadas e movimento. Carregado antes de `style.css` e `menu.css`.
- 2.3 feito: nenhum hexadecimal em `style.css` nem `menu.css` (verificado). Os valores viraram `var(--c-<hex>)`. Papéis semânticos cobrem os usos principais; a nomeação semântica do resto dos primitivos fica para uma passada futura.
- 2.4 feito: 74 tamanhos de fonte em degraus (12, 14, 16, 20, 24, 32, 40, 56 px). Títulos com `clamp()` ficam de fora, de propósito, como títulos fluidos.
- 2.5 feito: raios em quatro valores (2, 4, 8, pílula; `50%` e `0` mantidos). Camadas com nome e valores preservados. Sombras coloridas de brilho viraram três níveis neutros e um scrim de texto sem `#000`.
- 2.6 parcial: durações de `transition` viraram tokens. Durações de `animation` e os keyframes continuam literais.
- 2.7 feito: `public/brand/logo-mark.svg`, `public/brand/logo-horizontal.svg` e `public/favicon.svg`. A marca do cabeçalho usa o arquivo. O logotipo horizontal usa texto em fonte de sistema; converter em curvas antes de distribuir fora do projeto.
- 2.8 feito: o amarelo sólido fica só no botão primário. Marca "RACING", rótulo de áudio, eyebrow e ponto do título viraram texto neutro.
- 2.9 feito: caixa-alta removida dos rótulos de formulário, do eyebrow e dos títulos de seção. Rótulos de HUD continuam em caixa-alta.
- 2.10 feito: 11 caracteres Unicode de seta, chevron e rotação viraram SVG inline. Nenhum sobrou em `index.html`.
- 2.11 feito: `src/ui/hud.js` com formatação e estado como funções puras, testadas sem `three` nem DOM. `main.js` escreve o HUD por ele.
- 2.12 feito: `src/storage.js` com prefixo `mlr.v1.`. Escolhas, recordes e som são lidos da chave nova, e as chaves antigas são copiadas na primeira leitura. Nenhuma chave antiga é apagada. Verificado: o recorde de 25,53 s passou para `mlr.v1.best.vale-do-cedro-v1`.

**Objetivo:** tokens, escala e marca. Base para todas as fases seguintes.

| # | Tarefa | IDs | Esforço |
|---|---|---|---|
| 2.1 | Decisão de direção (proposta: Racing Telemetry com dois empréstimos) | CREATIVE-DIRECTION §D | P (decisão) |
| 2.2 | `tokens.css` com primitivos e semânticos, sem mudar valores ainda | DS-01, DS-08 | M |
| 2.3 | Substituir os 148 hexadecimais por semânticos, por arquivo, com revisão visual | DS-01 | G |
| 2.4 | Escala tipográfica (8 degraus, piso 12 px) | DS-02 | M |
| 2.5 | Raios (3 + pill), sombras (3 níveis + scrim sem `#000`), z-index nomeado | DS-03, DS-04, DS-05 | M |
| 2.6 | Motion tokens (120/200/320 ms, ease-standard) | DS-06 | P |
| 2.7 | Logotipo vetorial (símbolo + wordmark, 3 variações) e favicon | VIS-01 | M |
| 2.8 | Regra de acento: um amarelo sólido por tela | VIS-02 | M |
| 2.9 | Caixa-alta restrita a rótulos de HUD | VIS-06 | P |
| 2.10 | Conjunto de ícones SVG (16/20/24 px) para som, câmera, pausa, seta, chevron | VIS-07 | M |
| 2.11 | **Antecipado:** `ui/hud.js` com estado observável (FE-01, parte HUD) | FE-01 | M |
| 2.12 | **Antecipado:** `storage.js` com prefixo único (FE-04) | FE-04 | P |

**Dependências:** 2.2 antes de 2.3, 2.4 e 2.5. 2.11 antes da Fase 3 de HUD.

**Riscos:** 2.3 é a maior troca de valores visíveis. Mitigação: revisão visual por tela, sem mudança de paleta na mesma entrega.

**Critérios de aceitação:**
- `grep` de hexadecimal fora de `tokens.css` retorna zero.
- `grep` de `#000` retorna zero.
- Nenhum tamanho de fonte fora da escala.
- `ui/hud.js` pode ser importado em teste sem `three`.

---

## Fase 3 — UI/UX redesign

**Objetivo:** garagem, pausa, HUD e jornada de largada.

| # | Tarefa | IDs | Esforço |
|---|---|---|---|
| 3.1 | Lista de traçados agrupada por origem, com busca acima de 12 itens | UX-04, UX-10 | M |
| 3.2 | Badge "provisório" e bloqueio de recorde no traçado provisório | UX-11 | P |
| 3.3 | Rótulos de clima e horário com contexto ("Horário", "Hora do dia") | UX-05 | P |
| 3.4 | Explicação curta do efeito de clima antes de começar | UX-12 | M |
| 3.5 | Pausa com ações apenas; configuração fica na garagem | UX-08, UI-08 | M |
| 3.6 | Recorde por clima explicado na garagem | UX-09 | P |
| 3.7 | Carregamento com tempo estimado e rótulos de etapa em caixa normal | UX-15 | P |
| 3.8 | Sequência de largada em três estados (1 s cada), cronômetro começa no verde | GX-01 | M |
| 3.9 | Minimapa maior com linha de chegada em acento e ponto do kart | GX-04 | M |
| 3.10 | HUD adaptativo por câmera (cockpit com mostrador único) | GX-05, CREATIVE-DIRECTION §B | M |
| 3.11 | Feedback de volta inválida no cronômetro e na pista | GX-06 | M |
| 3.12 | Cartão de resultado: diferença para o recorde e destaque de recorde novo | GX-07 (não verificado) | M |
| 3.13 | Estado de erro redesenhado (ver 0.6, agora com estilo final) | UI-03, UI-04 | P |
| 3.14 | Troca de traçado sem recarregar a página (estado em memória, sem `location.replace`) | UX-16 | G |

**Dependências:** 3.10 depende de 2.11. 3.5 depende de 2.4.

**Riscos:** 3.8 muda o início de todas as sessões. Mitigação: opção de desligar a largada nas configurações, com padrão ligado, testada com captura.

**Critérios de aceitação:**
- Garagem com 24 traçados navegável sem rolagem longa (busca ou grupos).
- Largada com três estados antes do primeiro quadro livre, tempo total ≤ 4 s.
- Em cada câmera, velocidade em no máximo um lugar fixo.
- Captura de cada tela aprovada com o checklist de `CREATIVE-DIRECTION.md`.

---

## Fase 4 — Immersion and visual polish

**Objetivo:** mundo 3D, câmeras, motion e áudio.

| # | Tarefa | IDs | Esforço |
|---|---|---|---|
| 4.1 | Níveis de detalhe para props (hero, próximo, distante) | VIS-03, GX-10 | G (asset) |
| 4.2 | Revisão do rig e skinning das luvas no volante; teste 0.5 voltando a passar | GX-08 | M (asset) |
| 4.3 | Nuvens e sol visíveis em dia (céu com definição) | GAME-EXPERIENCE §5 (céu e nuvens) | M (asset/shader) |
| 4.4 | Verificar zebras e brita no Vale do Cedro | GX (não verificado) | P |
| 4.5 | Entrada de câmera de 900 ms na primeira sessão, com alternativa reduzida | CREATIVE-DIRECTION §C (empréstimo) | P |
| 4.6 | Auditoria de áudio: mixagem dos quatro canais e fadiga auditiva (ouvido) | Áudio (N/A) | M |
| 4.7 | Verificar escala de props (pneus) na visão do piloto | GX-10 (hipótese) | P |

**Dependências:** 4.1 depende de 4.7 (decisão de escala). 4.2 é independente.

**Critérios de aceitação:**
- Teste de pegada das luvas passa.
- Nenhum prop visível a menos de 10 m sem textura.
- Áudio avaliado por ouvido, com relatório próprio.

---

## Fase 5 — Frontend architecture and performance

**Objetivo:** refatorações justificadas por evidência, depois das fases de UI.

| # | Tarefa | IDs | Esforço |
|---|---|---|---|
| 5.1 | Extrair `ui/loading.js` e `ui/picker.js` (o HUD já foi extraído na Fase 2) | FE-01 | M |
| 5.2 | Contrato de erro tipado no `webgpu-renderer.js`; UI só traduz `code` | FE-07 | P |
| 5.3 | Escalonador único de quadros (pausa e visibilidade) | FE-08 | M |
| 5.4 | Dados de traçados em `data/tracks/*.json` | FE-05 | M |
| 5.5 | Tabela de textos (`copy.js`) | FE-09 | M |
| 5.6 | **Medir** em hardware de faixa média (notebook, GPU integrada, 1080p e 60 Hz) | PERF (lacuna) | M |
| 5.7 | Limitar atualização do HUD a 30 Hz **só se** reflow medido justificar | PERF-03 | P |
| 5.8 | Confirmar se `mixamo-kart.glb` entra no build padrão | PERF-02 | P |
| 5.9 | Medir memória após 10 trocas de traçado e 10 minutos de corrida | PERF (lacuna) | P |
| 5.10 | `dispose()` em `createWorld` e remoção do `resize` (P3; antecipar se 3.14 for feito) | FE-02 | P |

**Dependências:** 5.1 depende de 2.11. 5.4 depende de 1.9.

**Critérios de aceitação:**
- `main.js` abaixo de 400 linhas.
- Nenhuma métrica de performance usada para decisão sem medição registrada.
- Relatório de memória com números.

---

## Fase 6 — Innovation and differentiation

Cada inovação com benefício, diferencial, complexidade e impacto esperado. Não proponho funcionalidade só porque outros jogos têm.

| # | Inovação | Benefício | Diferencial | Complexidade | Impacto |
|---|---|---|---|---|---|
| 6.1 | Glifo de traçado gerado dos pontos reais (assinatura gráfica) | Identidade e leitura do traçado em 1 olhar | Cada pista tem forma própria, sem asset extra | M | Alto para marca |
| 6.2 | Delta por setor no cartão de volta | Diagnóstico de onde perdeu tempo | Usa os checkpoints que o jogo já tem | M | Alto para engajamento |
| 6.3 | Ghost car (melhor volta como fantasma) | Motivação para repetir | Compara com o próprio recorde, sem multiplayer | G | Alto |
| 6.4 | Gráfico de velocidade da última volta na garagem | Evolução e aprendizado | Dado de volta que o jogo já calcula | M | Médio |
| 6.5 | Histórico de sessões (data, clima, traçado, melhor) | Evolução pessoal | Usa o mesmo armazenamento de recordes | M | Médio |
| 6.6 | Replay curto da melhor volta | Recompensa visual | Câmera e posição já existem | G | Médio |

**Recomendação:** começar por 6.1 (é quase grátis após 2.7 e 1.9) e 6.2 (usa checkpoints existentes).

---

## Riscos transversais

| Risco | Probabilidade | Mitigação |
|---|---|---|
| Decisão jurídica sobre nomes atrasa Fase 0 | Alta | Itens 0.4 a 0.6 seguem em paralelo |
| Mudança de fonte altera layout da garagem | Média | Captura antes e depois; revisão por tela |
| Compressão de GLB degrada o kart | Média | Medir antes; comparação visual aprovada |
| Ajuste de rig das luvas depende de artista 3D | Alta | Tratar como asset; não corrigir com código |
| Medições feitas só em um Mac | Alta | Fase 5.6 obrigatória antes de decisões de qualidade gráfica |
