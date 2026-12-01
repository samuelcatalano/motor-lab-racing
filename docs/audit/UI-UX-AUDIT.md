# UI e UX — Motor Lab Racing

Escopo: componentes de interface, hierarquia, legibilidade, jornada do jogador (descoberta → repetição), garagem, pausa, erro e carregamento.
Plataforma avaliada: desktop (Chrome no macOS, 1728×907). Mobile e tela de paisagem não foram testados nesta etapa.

Legenda: **Verificado** (navegador) · **Código** (lido no fonte) · **Não verificado**.

---

## 1. Resumo

A interface tem bom roteiro de estados (carregamento, garagem, corrida, pausa, erro) e mensagens que ensinam o próximo passo. Os problemas se concentram em quatro pontos: **tamanho de texto abaixo do piso de legibilidade**, **câmera ativa invisível**, **sobreposições de layout** que escondem informação e **estado de erro com controles inativos**. Não há contagem de largada, e trocar de traçado recarrega a página inteira.

**Nenhum P0 identificado.** Motivo: o ciclo básico (escolher traçado, entrar na pista, pilotar, invalidar volta, pausar, reiniciar, voltar à garagem) funciona no navegador, nenhum problema destrói dados do jogador, e o único estado bloqueante (WebGPU indisponível) tem mensagem e ação de recuperação. Os itens de maior urgência são os P1.

## 2. Medições objetivas

| Medida | Valor | Fonte |
|---|---|---|
| Nós de texto visível na garagem | 49 | medido no DOM |
| Nós com fonte abaixo de 12 px | **39 de 49** | medido (`getComputedStyle`) |
| Menor fonte visível | **8,8 px** (teclas W/A/S/D) | medido |
| Nós em SF Mono | 30 de 49 | medido |
| Altura do botão "Áudio" | **40 px** (recomendado: 44 px) | medido |
| Contraste dos textos principais | 9,7:1 a 16,1:1 | calculado (WCAG, fundo opaco mais próximo; aproximação) |
| Contraste do botão primário | 11,2:1 | calculado |
| Opções no seletor de traçado | 24 (1 oficial + 23 do kartódromo) | medido |
| Contagem regressiva ao iniciar | **não existe** | verificado (`evidence/05`, `06`, `07`) e código |

## 3. Jornada do jogador

### 3.1 Descoberta e primeiro acesso
- **Verificado:** a primeira tela já é a garagem com o kart e a dica de controles. Não há tela de título. Bom para entrar em um clique.
- **Problema UI-01 (P1):** a tela inicial depende de texto pequeno para explicar os controles. Em tela menor, essa parte se perde.
- **Problema UX-02 (P2):** o cabeçalho tem a marca, mas não há frase que diga o que é o jogo. O subtítulo "Contra o relógio · 564 m de circuito · sessão solo" explica o modo, não o produto. Teste de cinco segundos: quem chega não sabe, só pelo texto, que é um jogo de kart contra o relógio.

### 3.2 Entendimento
- **Verificado:** os controles estão visíveis e agrupados (acelerar, direção, câmera, reposicionar, pausar) com teclas em keycaps. É o melhor elemento de affordance da tela.
- **Problema UX-03 (P3):** a ação primária "ENTRAR NA PISTA" carrega uma pílula "PRONTO" e uma seta "↗". A pílula repete o que o botão já diz.

### 3.3 Configuração
- **Verificado:** traçado, clima e horário são seletores customizados. Clima e horário persistem após recarregar (testado: "Chuva" e "Noite" continuaram selecionados).
- **Problema UX-04 (P2):** a lista de traçados não tem busca. Ver UX-10 para agrupamento.
- **Problema UX-05 (P3):** os rótulos "Clima" e "Período" são genéricos. Um jogador novo não sabe que "Período" é hora do dia.
- **Problema UX-13 (P3):** o horário "Final da tarde" aparece como subtítulo ("Sol baixo") de "Dia", não como opção de mesmo nível. Hierarquia confusa no seletor.
- **Problema UX-16 (P2):** escolher outro traçado grava a escolha e **recarrega a página inteira** (`src/main.js:444–452`, `location.replace` com `?track=` e `?start=1`). O custo é uma nova inicialização do WebGPU e a retomada do carregamento dos GLBs, além da perda de estado em memória. Não medi o tempo até a primeira cadência estável após a troca (ver `PERFORMANCE-AUDIT.md` §6).

### 3.4 Largada
- **Verificado:** após "ENTRAR NA PISTA" o kart já está livre. A dica "Cruze a linha para iniciar a volta" aparece. Não existe semáforo nem contagem (`evidence/05`, `06`, `07`).
- **Problema UX-06 (P1):** sem contagem, o jogador não sabe quando o cronômetro começa além de cruzar a linha. Não há marcação de linha de largada no traçado além do arco "VALE DO CEDRO". Ver GX-01 em `GAME-EXPERIENCE-AUDIT.md`.

### 3.5 Pilotagem
- **Verificado:** aceleração responde (de 0 a 64 km/h em cerca de 2,8 s com tecla mantida, `evidence/09`). O cronômetro começou ao cruzar a linha (00:00.976) e a dica sumiu.
- **Verificado:** a volta é invalidada ao sair da pista, com mensagem clara e instrução de recuperação ("passe pela linha para tentar de novo").
- **Problema UI-07 (P1):** o botão "Câmera" mostra só a palavra "Câmera". O nome da câmera ativa ("Traseira próxima", "Traseira ampla", "Visão do piloto") está no `aria-label` e não aparece na tela. Ver GX-02.

### 3.6 Pausa
- **Verificado:** "PAUSADO", título grande, "VOLTAR À PISTA", "Nova sessão", "Voltar à garagem" e controles (`evidence/13`). O cronômetro congela durante a pausa: o tempo de jogo andou ~3,1 s enquanto o relógio real andou ~5,7 s.
- **Problema UI-08 (P2):** a pausa repete o painel inteiro da garagem (traçado, clima, horário, CTA). Dois lugares para a mesma configuração.
- **Verificado:** "Nova sessão" reinicia a corrida no mesmo traçado: VOLTA ATUAL volta a "—" e a dica de largada reaparece (`evidence/24`). Não observei se "Última" é zerada depois de uma volta concluída nessa sessão (ver §8).

### 3.7 Resultado e repetição
- **Verificado (indireto):** existe um recorde real gravado para o Vale do Cedro, sem clima molhado (`motor-lab:best:vale-do-cedro-v1 = 25,53 s` no armazenamento local). Isso prova que uma volta válida foi concluída em alguma sessão desta rodada, mas não observei o momento.
- **Verificado:** com recorde gravado, o cartão da garagem mostra "00:47.321" (`evidence/21`, semeado com o valor em segundos). Formato correto.
- **Problema UX-09 (P2):** o recorde é separado por clima molhado (`:wet`). A garagem não explica por que o recorde some ao trocar para chuva, e o jogador pode achar que perdeu o recorde.

## 4. Estados da interface

| Componente | Default | Hover | Active | Disabled | Loading | Empty | Error | Focus |
|---|---|---|---|---|---|---|---|---|
| Botão primário (ENTRAR NA PISTA) | Verificado | Não verificado | Não verificado | Não observado | — | — | — | Verificado |
| Seletor de traçado | Verificado | Não verificado | Verificado (aberto) | Não observado | — | — | — | Não verificado na garagem |
| Botão Câmera | Verificado | Não verificado | Não verificado | — | — | — | — | Verificado |
| Carregamento | Verificado (`evidence/00`) | — | — | — | Verificado | — | — | — |
| Recorde | Verificado | — | — | — | — | Verificado ("SEM VOLTA REGISTRADA") | — | — |
| WebGPU indisponível | — | — | — | — | — | — | Verificado (`evidence/19`) | — |

**Foco medido:** 12 pressionamentos de Tab a partir do HUD. Oito alvos de aplicação receberam foco com `:focus-visible` ativo: Áudio, Câmera, Pausar, Voltar à pista, Nova sessão, Voltar à garagem, Modo de clima e Modo de horário. Foram excluídos dois elementos injetados por uma extensão do navegador, que não fazem parte do jogo. A ordem é lógica, mas o foco sai para o `body` depois do último controle da pausa antes de voltar ao início. O seletor de traçado da garagem não foi alcançado nessa sequência.

**Leituras:**
- **Empty** está bem resolvido: "SEM VOLTA REGISTRADA" é curto, factual e não culpa o jogador.
- **Error** tem mensagem certa e ação ("Recarregar jogo"), mas o painel continua exibindo seletores e controles que não funcionam (UI-03).
- **Disabled** não aparece visualmente. Quando o jogo não inicia, o seletor de traçado parece ativo.
- **Hover** não foi verificado.

## 5. Garagem e seleção de circuitos

### 5.1 Apresentação
- **Bom:** a miniatura do traçado ao lado do seletor e o resumo com metragem dão contexto imediato (`evidence/01`).
- **Problema UX-04 (P2):** a lista de 24 traçados não tem busca nem filtro. Com 24 itens, rola; com 50, fica impraticável.
- **Problema UX-10 (P2):** a lista não agrupa por origem. "Traçado original" e os 23 traçados do kartódromo aparecem na mesma lista, diferenciados só por subtítulo.
- **Problema UX-11 (P2):** o item "Alfa Romeo" aparece como "Nova Odessa - metragem não publicada" e o resumo diz "Traçado provisório de Nova Odessa". Não há badge de provisório na lista.

### 5.2 Dados e nomenclatura (verificado no código e no navegador)
- **Verificado:** os 23 traçados do kartódromo têm largura de 8,5 m, 5 portões de checkpoint e nenhuma zebra no dado (`curbs = 0`).
- **Verificado:** Rosberg mostra "1020 m" na lista e "Nova Odessa - 1020 m" no resumo. Coerente.
- **Verificado:** "Catalunha" e "Traçado Catalunha" têm o mesmo comprimento de referência (1015 m) e o mesmo número de pontos (67), mas coordenadas e imagens de origem diferentes. Não é duplicata exata. Confirmar com a fonte se são variantes reais ou erro de cadastro.
- **Verificado:** grafias "Vestappen" e "Russel" (ver VIS-05 em `VISUAL-IDENTITY-AUDIT.md`).
- **Semântica de metragem:** o Vale do Cedro mostra "564 m de circuito" (medido pela geometria do jogo). Os traçados de Nova Odessa mostram "Nova Odessa - X m" (valor de referência publicado). Mesmo formato de texto, origens diferentes.

### 5.3 Clima e horário
- **Verificado:** "Céu aberto / Pista seca / Chuva / Aderência reduzida" e "Dia / Luz clara / Final da tarde / Sol baixo / Noite / Refletores acesos" aparecem como opções.
- **Problema UX-12 (P2):** nenhum efeito de clima é explicado antes de começar. "Chuva" aparece com o subtítulo "Aderência reduzida", mas o jogador não sabe o que muda na pilotagem.

### 5.4 CTA de início
- **Verificado:** "ENTRAR NA PISTA" é o elemento mais forte da tela, único botão sólido. Contraste de 11,2:1.
- **Problema UX-14 (P3):** a frase "Grid pronto. Você já pode largar." repete o que a pílula "PRONTO" e o botão já dizem.

## 6. Carregamento

- **Verificado (positivo):** o carregamento mostra três etapas com lâmpadas: WebGPU, kart e piloto, pista. Mostra progresso em megabytes ("Baixando kart e piloto · 18.0 / 20.6 MB", `evidence/00`). A barra tem `role="progressbar"` e valores ARIA.
- **Positivo:** a garagem aparece por trás do painel de carregamento, então a tela não fica vazia.
- **Problema UX-15 (P2):** a unidade exibida é MiB, e o total não inclui o segundo GLB (`PERFORMANCE-AUDIT.md`, PERF-02). Não há tempo estimado.

## 7. Erro (corrigido na Fase 0: controles ocultos e orientação de navegador; `evidence/25-erro-webgpu-fase0.png`)

- **Verificado:** erro de WebGPU mostra "Inicialização interrompida", lâmpada WEBGPU vermelha, mensagem explicativa e botão "Recarregar jogo" (`evidence/19`).
- **Problema UI-03 (P1):** o painel de erro mantém o seletor de traçado, clima, horário e controles. Nenhum deles funciona nesse estado. A área do cenário fica escura e vazia.
- **Problema UI-04 (P1):** a mensagem diz "exige suporte a WebGPU" mas não diz como resolver (navegador e versão). O README tem a orientação ("use uma versão atual do Chrome"), a interface não.

## 8. Limitações e perguntas em aberto desta seção

- Não completei uma volta de forma controlada. A pilotagem foi com tecla mantida, sem seguir o traçado. "Finalização de volta" e "recorde novo" estão **não verificados no navegador**. Há evidência indireta de conclusão (recorde gravado, §3.7).
- **Pergunta em aberto:** em uma sessão de Vale do Cedro retomada de pausa, o cartão ÚLTIMA exibiu 00:25.532 três segundos após iniciar, sem volta concluída naquela sessão. Não reproduzi com início limpo. Investigar `src/track.js` e a atualização do HUD em `src/main.js:572–576`. Até lá, não afirmo que é bug.
- Não testei reposicionamento com o kart em movimento (apenas com o kart parado após `R`).
- Hover não foi medido.
- Áudio não foi ouvido, só a interface do menu.
- Mobile e tela de paisagem não foram testados nesta etapa.

## 9. Achados de interface por prioridade

**Status após a Fase 1:** resolvidos na interface: UI-01, UI-02, UI-03, UI-04, UI-05, UI-06, UI-07, UX-03, UX-14, UX-15 (parcial, ver roadmap 1.11). Parcial: UI-08 e UX-08 (pausa ainda repete o painel; não alterado nesta fase). Pendentes: UX-02, UX-04, UX-05, UX-06 (largada), UX-09 a UX-13, UX-16. Ver `docs/audit/IMPLEMENTATION-ROADMAP.md`.

Cada item traz um critério objetivo e os arquivos prováveis. Os caminhos são de `src/` e `index.html` quando não indicados.

| ID | Prioridade | Achado | Critério de aceitação | Arquivos | Complexidade | Confiança |
|---|---|---|---|---|---|---|
| UI-01 | P1 | 39 de 49 textos visíveis abaixo de 12 px | 0 nós visíveis abaixo de 12 px na garagem, pelo mesmo script | `style.css`, `menu.css` | M | Alta |
| UI-02 | P1 | SF Mono em 30 de 49 nós; não existe fora do macOS | Fonte de rótulo autohospedada; mesma métrica no Windows e no Linux | `style.css:9` (`--digits`) | M | Alta |
| UI-03 | P1 | Erro mantém seletores e controles inativos | Em erro, só mensagem e "Recarregar jogo" aparecem | `main.js:657`, `index.html:72–89`, `menu.css` | M | Alta |
| UI-04 | P1 | Erro de WebGPU sem orientação de navegador | Mensagem cita navegador e versão, com link de verificação | `main.js:657`, `webgpu-renderer.js:10–13` | P | Alta |
| UI-05 | P2 | Botão Áudio com 40 px de altura | Áudio, Câmera e Pausar com altura ≥ 44 px | `style.css`, `index.html` | P | Alta |
| UI-06 | P2 | Painel de áudio sobrepõe o cartão e cobre "Recorde pessoal" (`evidence/14`) | Painel de áudio fica acima do cartão sem cobrir texto de recorde | `index.html` (`details.audio-settings`), `style.css` | P | Alta |
| UI-07 | P1 | Câmera ativa só no `aria-label` | Nome do modo visível no botão sem interação | `index.html` (`#camera`), `main.js:475` | P | Alta |
| UI-08 | P2 | Painel de garagem duplicado na pausa | Pausa mostra só ações; configuração só na garagem | `index.html` (marcação da pausa), `main.js:402–404` | M | Alta |
| UX-02 | P2 | Subtítulo explica o modo, não o produto | Uma frase no cabeçalho ou no hero diz o que é o jogo (teste de 5 s) | `index.html` (cabeçalho e `#summary`) | P | Média |
| UX-03 | P3 | Pílula "PRONTO" repete o botão | Botão de entrada diz só "ENTRAR NA PISTA" | `index.html` (`#start`), `menu.css` | P | Alta |
| UX-04 | P2 | Lista de 24 traçados sem busca | Busca aparece acima de 12 itens e filtra em tempo real | `index.html` (`#track-options`), `main.js:113` | M | Alta |
| UX-05 | P3 | Rótulos genéricos de clima e horário | Rótulos "Clima" e "Horário" com subtítulo de contexto | `index.html` (rótulos dos seletores) | P | Média |
| UX-06 | P1 | Largada sem contagem nem marcação de linha | Três estados de largada antes do primeiro quadro livre; total ≤ 4 s | `main.js` (início de sessão, ~linha 442), `track.js`, `index.html` | M | Alta |
| UX-08 | P2 | Pausa repete o painel da garagem | Mesmo critério de UI-08 | ver UI-08 | — | Alta |
| UX-09 | P2 | Recorde some ao trocar para chuva, sem explicação | Cartão de recorde indica o clima do recorde quando diferente do atual | `main.js:207–208`, `track.js:85` | P | Alta |
| UX-10 | P2 | Lista não agrupa por origem | "Traçado original" e "Kartódromo de Nova Odessa" em grupos com cabeçalho | `index.html`, `main.js:113` | M | Alta |
| UX-11 | P2 | Traçado provisório sem badge | Badge "provisório" na lista e recorde bloqueado | `main.js:137–140`, `main.js:550` | P | Alta |
| UX-12 | P2 | Efeitos de clima não explicados | Uma linha de efeito (aderência, visibilidade) antes de iniciar | `index.html` (picker de clima), `main.js` | M | Média |
| UX-13 | P3 | Horário intermediário como subtítulo | Cada horário é opção de mesmo nível | `index.html` (`#hour-options`) | P | Alta |
| UX-14 | P3 | Frase "Grid pronto" redundante | Frase removida; o estado vem só do botão | `index.html` (estado pré-grid), `main.js:549–553` | P | Alta |
| UX-15 | P2 | Carregamento em MiB, sem tempo estimado, sem o 2º GLB | Total em MB decimal e soma de todos os arquivos | `main.js:217–236`, `index.html:80–89` | M | Alta |
| UX-16 | P2 | Trocar traçado recarrega a página | Troca sem recarga; primeira cadência estável em < 2 s após a escolha | `main.js:444–452`, `main.js:562` | G | Alta (código) / Média (impacto, não medido) |

**Contagem:** seis P1 (UI-01, UI-02, UI-03, UI-04, UI-07 e UX-06), onze P2 e quatro P3. A linha UX-08 é duplicata de UI-08 e não entra na contagem. Nenhum P0.

## 10. Pontos positivos a preservar

- Mensagens de estado escritas com verbo de ação e instrução de recuperação.
- Estado vazio ("SEM VOLTA REGISTRADA") factual.
- Carregamento com progresso em megabytes e lâmpadas por etapa.
- Controles agrupados com keycaps.
- Cronômetro em mono com dígitos de largura fixa.
- Garagem como tela inicial com o kart real.
- Foco visível medido nos controles de HUD e pausa.
