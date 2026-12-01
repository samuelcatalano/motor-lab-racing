# Resultados de testes e medidas · Fase 3

Só resultados. Ambiente: Chrome (DevTools MCP), 1920×1080, DPR 1, servidor Vite em http://localhost:5173/.

## 1. Testes automatizados (`npm test` = `node --test test/`)
- Antes (`baseline-npm-test.txt`): 50 testes, 48 passando, 0 falhando. O restante aparece como pendente (marcado no próprio teste, GX-08).
- Depois (`depois-npm-test.txt`): 72 testes, 70 passando, 0 falhando. Os mesmos 2 pendentes.
- Testes novos ou alterados:
  - `test/records.test.js`: 14 testes. Armazenamento vazio, uma volta, chaves antigas de traçados fora da lista atual, nenhuma chave antiga apagada, dados corrompidos (JSON inválido, lista inválida, tempo inválido, clima não booleano), v2 corrompido com cópia de segurança, migração idempotente, uma volta, recorde preservado com limite de 20, voltas migradas sem corte, traçado provisório sem recorde, seco e molhado em baldes separados, período inválido.
  - `test/timer-records.test.js`: 2 testes. Voltas sintéticas pelo `timer.update`: volta seca e volta molhada em baldes diferentes; cronômetro molhado começa sem recorde seco; cronômetro usa o recorde da condição atual.
  - `test/track-list.test.js`: 6 testes. Busca sem acento e sem maiúscula, ordem alfabética dentro do grupo, ordenação por extensão e por recorde, espaço não separável e "metragem a confirmar", singular e plural, tempo e diferença.
  - `test/track-catalog.test.js`: nomes atualizados (Verstappen, Russell, Donington Park), ids inalterados.
  - `test/conditions.test.js`: armazenamento falso com `length` e `key`.
  - `test/storage.test.js`: helpers de chave de recorde movidos para o próprio teste.

## 2. Build
- `vite build`: concluído. Há um aviso de tamanho de chunk do Vite. Não verifiquei se ele já existia antes.

## 3. Console do navegador
- Após carregar, trocar clima e hora, abrir e fechar o seletor, entrar na pista e voltar: nenhum erro e nenhuma exceção.
- Único aviso: `THREE.MeshPhysicalMaterial: iridescenceThicknessRange` (já existia na Fase 2).

## 4. Migração no navegador (perfil isolado)
- Semeado antes da primeira carga, no formato antigo: `mlr.v1.best.kno-rosberg` = 52.39, `.wet` = 58.107, histórico com 4 voltas (3 secas, 1 molhada).
- Resultado: `mlr.v1.records` com `version: 2`. Seco: 3 voltas, recorde 52.390, laps [53.9, 53.1, 52.39]. Molhado: 1 volta, recorde 58.107.
- Chaves antigas e histórico continuam no armazenamento (4 entradas).
- Painel seco: "Recorde · Rosberg · Pista seca", 00:52.390, "Última volta: 00:53.900 · +1,510 s", "Faltam 1,510 s para bater 00:52.390.", "3 voltas nesta condição".
- Cartão: "Recorde 00:52.390 · 3 voltas".
- Painel molhado: "Recorde · Rosberg · Pista molhada", 00:58.107, "1 volta nesta condição", "Sua última volta é o recorde atual."

## 5. Teclado (seletor)
- Enter no cartão abre o diálogo; foco vai para a busca.
- Seta para baixo leva ao primeiro item; seta para a direita move ao próximo.
- Shift+Enter favorita o item em foco; a faixa "Favoritos" aparece.
- Letras `r`, `o`, `s` vão para a busca; o resultado filtra para "kno-rosberg".
- Enter na busca escolhe o primeiro resultado; o diálogo fecha; foco volta ao cartão (`track-card`); nome muda para Rosberg; `mlr.v1.recent` recebe o id.
- Esc com foco na lista: diálogo fecha, foco volta ao cartão, modo continua `menu`.

## 6. Mouse (seletor)
- Clique na estrela de um item: alterna o favorito, o diálogo continua aberto, o traçado não muda.
- Clique no item: escolhe o traçado, fecha o diálogo, atualiza recentes. (Simulado com clique no elemento, sem ponteiro físico.)

## 7. Busca e ordenação
- "zzz": 0 itens, mensagem "Nenhum traçado com “zzz”. Tente outro nome ou limpe a busca."
- "ros": 1 item (Rosberg).
- Ordenar por recorde (com recorde molhado de Rosberg): Rosberg aparece primeiro no grupo do Nova Odessa; os sem recorde seguem em ordem alfabética.
- Ordenar por extensão: 795, 827, 870, 875, 887, 893, 920 m (Fangio, Raul Boesel, Alonso, Vettel, Sainz, Aston Martin, Donington Park), em ordem crescente.

## 8. Árvore de acessibilidade (diálogo aberto)
- `dialog "Escolher traçado" modal`; botão "Fechar seletor de traçados"; `searchbox "Buscar traçado"` com foco.
- `listbox` com nome "Traçados" (ajuste após a primeira leitura; o nome anterior era o título do diálogo).
- `option` com nome completo, por exemplo "Alfa Romeo, metragem a confirmar, Sem recorde, favorito, provisório". Item ativo com `selected`.
- Faixas Favoritos/Recentes repetem os mesmos traçados como options; isso aparece na árvore.

## 9. Desempenho (medido com requestAnimationFrame, 1,2 a 1,5 s por janela)
- Antes de abrir (com cache aquecido): mediana 8,3 ms, p95 9,1 a 9,3 ms, máximo 9,3 ms.
- Durante a abertura: mediana 8,3 ms, p95 9,3 ms, máximo 9,4 ms.
- Custo síncrono do clique que abre: 5,5 ms com cache aquecido. Na primeira abertura, antes do aquecimento: 41,2 ms (uma vez por sessão).

## 10. Contraste (cores computadas, estado Noite · Chuva, painel e diálogo)
- Título do painel 11,45; recorde 16,2; meta 11,45; contagem 11,45; metadados do cartão 11,45; nome do traçado 16,2; dica 10,34; título de grupo 10,34; nome da opção 16,11; metadados da opção 11,39; recorde da opção 16,02; ordenar 10,34; busca 16,11; botão Fechar 14,54.
- Não medido: Dia · Seco, Dia · Chuva, Final da tarde e Dia · Céu aberto com o painel (só visto em captura).

## 11. Capturas
- `capturas/antes/`: 01 garagem fechada; 02 seletor aberto; 03 busca "ros"; 04 busca sem resultado; 05 garagem com recorde seco; 06 garagem com recorde molhado; 07 seletor com recordes; 08 seletor em 2560×1440; 09 seletor em 1440×900; 10 busca "alfa"; 11 garagem Chuva · Noite.
- `capturas/depois/`: 03, 04, 05, 06, 07 (faixas), 08 (2560×1440), 09 (1440×900), 10 (Alfa Romeo provisório), 11 (Chuva · Noite), 12 (seletor Chuva · Noite).
- Observação: `antes/01` e `02` são do perfil de teste sem recordes. De `antes/03` a `11` o perfil é isolado e tem recordes semeados do Rosberg, no formato antigo (`mlr.v1.best.*` e `mlr.v1.history`).

## 12. Não feito
- Volta completa real na pista, seca e molhada.
- Modo reduzido de movimento verificado só pelo código (`@media (prefers-reduced-motion: reduce)`).
- `accesslint` não foi executado.
- Teste mobile: fora do escopo (instrução da fase).

## 13. Complemento após a primeira revisão
- Contagem sem faixas (estado com 2 grupos): 24 options (`[role=option]`), mesmo número que o catálogo. Nas faixas, os mesmos traçados aparecem de novo como atalhos. Isso é intencional e aparece na árvore de acessibilidade.
- Contraste, estado Dia · Céu aberto (cores computadas): título do painel 11,45; recorde 13,1; meta 11,45; contagem 11,45; metadados do cartão 11,45; nome do traçado 16,2; resumo do efeito 11,45; busca 16,11; dica 10,34; título de grupo 10,34; nome da opção 16,11; metadados da opção 11,39; recorde da opção 16,02; ordenar 10,34.
- Correção de método: a primeira medição usou um fundo escuro mais profundo que o real. O painel tem fundo `linear-gradient(160deg, rgb(16,29,50), rgb(22,36,58))`, opaco. Recalculado no tom mais claro do gradiente, o pior caso é texto `#c0ccd7` (título do painel) com cerca de 9,5:1. Mesmo fundo em todos os climas e horas, pois o painel não é transparente sobre a cena.
- Estados medidos: Noite · Chuva e Dia · Céu aberto. Final da tarde e Dia · Chuva usam o mesmo painel e o mesmo diálogo, sem cor que mude com o clima. Não medidos em pixel.
- Console (`list_console_messages`, tipos error e warn, após recarregar e percorrer o fluxo): 1 aviso, `THREE.MeshPhysicalMaterial: iridescenceThicknessRange` (já existia). Nenhum erro.
- Árvore de acessibilidade do diálogo: ver `arvore-acessibilidade.txt`.
- Capturas em `capturas/depois/`: a exibição do navegador usa resolução física de até 3456×1882 (fator ~1,8). O viewport CSS continua 1920×1080 com DPR 1 nas medidas.
- Decisões desta rodada:
  - Faixas repetem traçados: atalhos no topo, sem remover os itens dos grupos (exigido pela ordem alfabética).
  - A linha "Contra o relógio · sessão solo" saiu do cabeçalho. O cartão agora mostra metragem e grupo. "Sentido horário" saiu (não há dado de sentido).
  - Plural com espaço não separável: "1 volta" agora é "1 volta".

## 14. Complemento da segunda revisão
- Contraste nas seis combinações de clima e hora (painel, cores computadas, fundo = tom mais claro do gradiente `rgb(22,36,58)`): Dia · Céu aberto 9,54 (título, meta, contagem, resumo) e 10,92 (recorde); Dia · Chuva 9,54 e 10,92; Final da tarde · Céu aberto 9,54 e 10,92; Final da tarde · Chuva 9,54 e 10,92; Noite · Céu aberto 9,54 e 10,92; Noite · Chuva 9,54 e 10,92. Menor valor do painel: 9,54:1.
- Diálogo (fundo `#101d32`): dica, título de grupo e ordenação em 10,3:1 ou mais; nomes e recordes das opções acima de 11:1.
- Minimapa: o caminho do cartão (`#menu-route`, `d`) no navegador para o Rosberg começa em `M55.56 25.75 L54.98 25.76 …` e tem 17613 caracteres. O mesmo caminho gerado no Node por `makeTrackMap(makeTrack(def))` tem início e comprimento idênticos. O cartão usa a geometria real.
- Foco preso no diálogo: com o diálogo aberto, `focus()` no cartão deixa o foco no `track-sort`, dentro do diálogo. Após 6 Tab, o foco continua dentro do diálogo.
- Esc: fecha o diálogo, `aria-expanded` vai para `false` e o foco volta para `track-card`.
- Primeira abertura depois de carregar: 8,5 ms no lado síncrono. Antes do aquecimento dos minimapas, a primeira abertura custava 41,2 ms.
- Capturas 07, 08 e 09 refeitas após o ajuste de plural (`1 volta` sem quebra) e a largura mínima de 220 px dos cards.
- Ficou em aberto, por decisão: faixas repetem traçados (atalhos); o texto dentro do diálogo em 2560×1440 continua no mesmo tamanho (não ajustado nesta rodada).
- Ficou em aberto, sem como fechar no ambiente atual: volta real na pista (critério 13).
