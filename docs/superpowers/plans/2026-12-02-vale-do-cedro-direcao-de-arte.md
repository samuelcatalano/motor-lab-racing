# Vale do Cedro: profundidade e referências — plano de implementação

> **Para execução:** usar `executing-plans` ou `subagent-driven-development`, conforme a escolha do usuário, após a revisão deste plano. As caixas registram o progresso.

**Objetivo:** tornar o Vale do Cedro mais profundo e seus trechos de curva reconhecíveis com natureza predominante e poucas estruturas plausíveis.

**Arquitetura:** conservar o terreno e a floresta existentes em `src/world.js` e `src/woodland.js`; acrescentar referências específicas do circuito em um módulo próprio, chamado apenas para `vale-do-cedro-v1`. Definir a disposição a partir de uma volta observada, reutilizando o pórtico, as placas e o paddock existentes antes de criar objetos. Preservar o carregamento e o descarte dos recursos da cena.

**Tecnologia:** JavaScript, Three.js/WebGPU, Vite e navegador; nenhum pacote novo previsto.

**Design aprovado:** `docs/superpowers/specs/2026-12-02-vale-do-cedro-direcao-de-arte-design.md`.

## Restrições gerais

- Aplicar a intervenção somente a `vale-do-cedro-v1`; preservar os circuitos de Nova Odessa e a garagem.
- Preservar traçado, asfalto, largura, zebras, barreiras, áreas de escape, física, posições, cronômetro e controles. Objetos decorativos não recebem colisão automaticamente.
- Deixar a natureza em destaque e introduzir poucas estruturas funcionais; manter a identidade azul-marinho e amarela como detalhe.
- Preservar dia, fim de tarde e noite, céu aberto e chuva, e as três câmeras de corrida; nenhuma referência essencial depende somente de cor.
- Reutilizar recursos e instâncias; não adicionar luzes ou passes de sombra sem necessidade observada e comparação de desempenho.
- Não alterar o horizonte fotográfico global nem substituir indiscriminadamente a floresta procedural. Validar também os caminhos sem fotografia ou texturas de floresta.

## Pontos de revisão

1. Trechos próximos entre si: um marco pode estar distante de uma curva e invadir outra; avaliar a distância à pista inteira, não apenas ao trecho de origem.
2. Áreas de escape, barreiras e paddock: uma distância do centro por si só não garante espaço seguro; inspecionar o contorno completo de cada objeto e seus arredores.
3. Câmera de cockpit e condições noturnas/chuvosas: a silhueta e a saída da curva devem permanecer visíveis em movimento.
4. Circuitos sem paddock ou sem texturas opcionais: a mudança deve manter os fallbacks e não introduzir marcos do Vale em outros circuitos.
5. Uso de recursos e repetição de sessões: troca de circuito e retorno à garagem não devem deixar objetos ou recursos duplicados; comparar desempenho e observar carregamento.

## Arquivos e responsabilidades

- `src/vale-landmarks.js` (novo): dados e montagem dos marcos específicos, com `addValeLandmarks(scene, track)`; retornar imediatamente para outros IDs. Decidir posições somente após a tarefa 1.
- `src/world.js`: integrar os marcos na construção da pista e, se necessário, limitar ajustes do terreno ao ID do Vale; manter o descarte atual de recursos.
- `src/woodland.js`: apenas se a inspeção demonstrar necessidade de abrir clareiras ou variar massas; manter distribuição e resultado dos demais circuitos. O caminho `addFallbackTrees` em `src/world.js` deve continuar funcional.
- `test/vale-landmarks.test.js` (novo): verificar isolamento por ID e margem mínima das posições dos novos marcos, sem tentar provar qualidade estética com números.
- `docs/visual-evidence/2026-12-02-vale-pista/`: mapa de setores, capturas antes/depois e relatório de condições, pontos cobertos, desempenho e limitações.

---

### Tarefa 1: Mapear a volta e medir a referência

**Arquivos:** criar evidências em `docs/visual-evidence/2026-12-02-vale-pista/`; nenhuma alteração no jogo.

- [ ] Abrir o Vale do Cedro com WebGPU e percorrer uma volta completa nas câmeras traseira e cockpit; registrar aproximação e saída das curvas e o que já distingue cada trecho. Incluir a terceira câmera na inspeção dos pontos escolhidos.
- [ ] Registrar no mapa a sequência de curvas, marcos existentes, áreas de escape, barreiras, linha de visão e setores que precisam de referência. Usar como candidatos de inspeção os progressos aproximados 0,22, 0,29–0,37, 0,56–0,64 e 0,69; não tratá-los como posições aprovadas.
- [ ] Capturar vistas representativas em 1280 × 720 e 1920 × 1080, com UI normal, em condições de dia e de noite com chuva. Registrar navegador, GPU, resolução, DPR, commit e rota de teste.
- [ ] Medir intervalos de quadros por 30 segundos com aba visível na mesma máquina e cena, em dia seco e em noite chuvosa, após carregamento e transição. Registrar média, percentil 95 e método; não confundir limite de atualização com capacidade máxima da GPU.
- [ ] Confirmar em código os caminhos de descarte e de fallback quando `photoHorizon` ou `forest` estiverem ausentes. Se o ambiente de renderização impedir a medição ou a volta, documentar o bloqueio e não atribuir resultado visual.

### Tarefa 2: Inserir referências e dar profundidade

**Arquivos:** criar `src/vale-landmarks.js` e `test/vale-landmarks.test.js`; integrar em `src/world.js`; modificar `src/woodland.js` somente se necessário.

**Interfaces:** `addValeLandmarks(scene, track)` recebe a cena e o objeto retornado por `makeTrack`; não altera o objeto de pista. Uma função exportada `valeLandmarkPlacements(track)` retorna os dados dos marcos escolhidos, ou uma lista vazia para outro ID. Cada entrada deve conter posição em metros e raio horizontal conservador que cubra toda a estrutura.

- [ ] Com base na tarefa 1, escolher poucos pontos e registrar para cada um: trecho servido, o que o jogador vê na aproximação, tipo/silhueta, posição, raio e relação com as áreas de escape. Preferir aprimorar referências já presentes. Os pontos exatos são decisões guiadas pela inspeção, não pelos progressos candidatos.
- [ ] Antes da implementação, escrever `test/vale-landmarks.test.js` para verificar que `valeLandmarkPlacements` retorna vazio em um circuito de Nova Odessa e que, para cada marco do Vale, `track.nearest(x, z).distance - radius >= 20` metros. Executar `node --test test/vale-landmarks.test.js` e observar falha porque o módulo ainda não existe. A margem de 20 m é uma triagem conservadora; não substitui a checagem das áreas de escape e do paddock.
- [ ] Implementar as posições e `addValeLandmarks(scene, track)`, com geometria e materiais adequados ao local; não alterar geometria de pista nem colisões. Reutilizar materiais e geometrias repetidos; atribuir aos marcos nomes identificáveis para inspeção.
- [ ] Se necessário, ajustar a distribuição de árvores apenas para o Vale, favorecendo clareiras e perfis diferenciados em vez de simplesmente aumentar quantidade. Preservar a distância existente da pista, os caminhos com e sem texturas e a distribuição dos outros IDs.
- [ ] Executar `node --test test/vale-landmarks.test.js` e exigir aprovação. Inspecionar também o volume completo dos objetos em relação a todas as seções da pista, barreiras, escape e paddock; mover ou remover qualquer objeto que falhe, mesmo se o teste de distância passar.
- [ ] Percorrer a volta nas câmeras traseira e cockpit. Ajustar agrupamentos, silhuetas e profundidade até que as saídas de curva permaneçam claras e cada marco escolhido seja útil na aproximação; registrar os trechos atendidos e as lacunas.

### Tarefa 3: Validar condições, isolamento e desempenho

**Arquivos:** alterações da tarefa 2 e evidências em `docs/visual-evidence/2026-12-02-vale-pista/`.

- [ ] Percorrer ao menos uma volta completa no Vale e conferir os marcos nas três câmeras; validar dia, entardecer e noite, secos e chuvosos, incluindo cockpit em movimento e leitura das saídas. Capturar antes/depois nos pontos da tarefa 1 e nas duas resoluções representativas.
- [ ] Verificar horizonte e floresta com texturas disponíveis e, em ambiente de teste, simular separadamente a indisponibilidade desses recursos opcionais. Confirmar que os fallbacks renderizam, os marcos continuam úteis e nenhum erro impede o início da corrida.
- [ ] Selecionar um traçado de Nova Odessa, retornar ao Vale e voltar à garagem; repetir a troca uma vez. Confirmar que não surgem marcos do Vale no outro circuito, que a garagem permanece correta e que as cenas não acumulam objetos visíveis ou falhas de carregamento.
- [ ] Repetir as medições de 30 segundos da tarefa 1 na mesma máquina, navegador, resolução, rota e condições; registrar média, percentil 95 e limites. Investigar regressão relevante antes de concluir, incluindo carregamento e quantidade de objetos ou passes alterados.
- [ ] Executar `node --test test/vale-landmarks.test.js`, `npm test`, `npm run build` e `git diff --check`; registrar resultados e o TODO conhecido das luvas ou aviso de bundle, se ainda existirem.
- [ ] Registrar evidências e resumo dos marcos por trecho, eventuais condições não observadas, desempenho e lições úteis para outros circuitos. Fazer uma revisão independente final do diff e da segurança espacial antes da entrega.
