# Checkpoint · Fase 3 · Seletor de traçados e recordes

Data: 2026-12-01. Sem commits, sem push. Status: implementada e verificada no navegador. Primeira revisão independente: NO-GO único (overflow do texto provisório no Alfa Romeo), corrigido e reverificado. Segunda revisão independente sem NO-GO (ver `resultados-testes.md`, seções 13 e 14).
Pré-requisito: Fase 2 consta como **NÃO aprovada** no próprio checkpoint (`docs/fase-2/CHECKPOINT.md`). Não foi corrigida nesta fase.

## Implementado
- Dados de recorde em `src/records.js`: formato v2 em `mlr.v1.records` (versão dentro do JSON). Cada volta grava traçado, clima (`wet`), hora (`period`), tempo e data.
- Recorde por traçado × clima (`dry`, `wet`, `unrecorded`). Hora do dia não separa recorde: `grep` em `drive.js`, `track.js` e `surfaces.js` não encontrou uso de `period` na física, só na iluminação.
- Migração idempotente a partir de `mlr.v1.best.*`, `motor-lab:best:*` e `mlr.v1.history`. Chaves antigas nunca são apagadas. Corrompido vai para `mlr.v1.records.backup` antes de migrar de novo.
- Seletor visual `src/ui/track-selector.js` + `src/track-selector.css`: cartão na garagem, diálogo nativo (`<dialog>`) com grade, grupos por kartódromo, faixas Favoritos e Recentes, ordenação (alfabética, extensão, recorde), busca sem diferenciar maiúsculas nem acentos, estado vazio.
- Painel de recorde abaixo do cartão, com o traçado e a condição no título, última volta com diferença, meta ("Faltam X para bater Y") e detalhes com evolução e gráfico de velocidade.
- Novo recorde: pulso curto ao voltar à garagem; `prefers-reduced-motion` troca por cor sem animação.
- Minimapas gerados da geometria real, em cache por traçado, aquecidos em tarefas ociosas.
- Nomes exibidos: Vestappen → Verstappen, Russel → Russell, Donnington Park → Donington Park. Ids inalterados.
- Removido o texto fixo "sentido horário" (não há campo de sentido nos dados).

## Decisões e desvios (com motivo)
- Limite de 20 voltas por traçado × clima: aplicado a cada volta nova. A migração mantém todas as voltas antigas (máximo 60 do histórico) e não corta nada. O recorde nunca sai pelo limite. Chaves antigas continuam no armazenamento.
- Favorito no seletor: a estrela não é botão, porque `option` não pode conter botão. Atalho: Shift+Enter com o item em foco, e clique na estrela.
- Letras digitadas no seletor vão para a busca (pedido da seção 6). Por isso o favorito não usa a tecla F.
- Nomes: a página do kartódromo (kartodromonovaodessa.com.br/tracados/) escreve VESTAPPEN, RUSSEL e DONNINGTON em maiúsculas, a mesma grafia atual. Mudei o nome exibido conforme o pedido. Para voltar à grafia da fonte, basta reverter `src/data/kartodromo-catalog.js` e `test/track-catalog.test.js`.
- Teste do `makeTimer`: o cronômetro não grava mais o recorde. Quem grava é `persistLap`, chamado em `trackLapEvents`. O cronômetro continua lendo o recorde da condição atual.
- Teste `conditions.test.js`: o armazenamento falso ganhou `length` e `key`, para a migração enumerar as chaves como o localStorage real.

## Revisão independente
- Rodada 1 (revisor sem acesso ao código): 1 NO-GO (overflow em `depois/10`) e 8 PARTIAL por falta de evidência. Corrigido: overflow (estado `is-empty` também no provisório), meta redundante no estado vazio, plural com espaço não separável. Evidências acrescentadas: árvore de acessibilidade, console, contraste, foco por teclado (`13-foco-por-teclado.png`).
- Rodada 2 (revisor novo): nenhum NO-GO. PASS nos critérios 1, 2, 3, 5, 6, 7 e 14 (com ressalva da migração ser provada com dados semeados). PARTIAL nos critérios 4, 8, 9, 10, 11, 12 e 13. Depois da rodada 2: capturas 07, 08 e 09 refeitas; medições de contraste nas 6 combinações; Tab e Esc verificados; geometria do minimapa conferida contra o Node; volta real continua pendente.

## Limitações conhecidas
- Aba com build antigo aberta depois da migração pode gravar voltas só nas chaves antigas. Elas não aparecem no formato v2. As chaves antigas continuam no armazenamento.
- Volta completa real na pista (seca e molhada) não foi feita no navegador. Os testes usam um cronômetro sintético (`timer-records.test.js`).
- Acessibilidade medida à mão na árvore do navegador. `accesslint` não foi rodado.
- Contraste 4.5:1: medido nas cores computadas com Noite · Chuva. Os painéis têm fundo sólido, então devem valer nas outras combinações, mas não foi medido em cada uma.

## Arquivos tocados
- Novos: `src/records.js`, `src/track-list.js`, `src/ui/track-selector.js`, `src/track-selector.css`, `test/records.test.js`, `test/track-list.test.js`, `test/timer-records.test.js`.
- Alterados: `index.html`, `src/main.js`, `src/track.js`, `src/storage.js`, `src/copy.js`, `src/data/kartodromo-catalog.js`, `test/track-catalog.test.js`, `test/conditions.test.js`, `test/storage.test.js`.

## Capturas
- `capturas/antes/`: baseline 1920×1080 DPR 1 (01 a 11). 01 e 02 são do perfil de teste sem recordes. De 03 a 11 o perfil é isolado e tem recordes semeados do Rosberg (formato antigo).
- `capturas/depois/`: mesmos cenários (03 a 12).
- `baseline-localstorage.json`: chaves do perfil de teste antes da mudança.

## Próximos passos (fora desta fase)
1. (Adiado a pedido do usuário, para o final.) Gravar uma volta seca e outra molhada de verdade no Vale do Cedro e conferir o painel. Critério 13 em aberto até lá.
2. Auditoria `accesslint` do seletor.
3. Decidir se a aba antiga deve ser fechada ou se o jogo deve detectar build antigo.
4. Fase 2: os PARTIAL do próprio checkpoint continuam abertos.
