# Carregamento progressivo da primeira corrida

## Intenção

Reduzir a espera percebida e evitar a impressão de que o Motor Lab Racing travou na primeira abertura. O jogo continua usando a garagem como primeira tela, e o jogador pode preparar a sessão assim que essa cena estiver pronta.

## Estado atual

O HTML já reserva as áreas de controles e apresenta uma barra de progresso com três etapas: Garagem, Motor e Pista. `boot-world.js` inicia a preparação da pista após a garagem apresentar seu primeiro quadro. Porém, o estado de carregamento inicial ainda oculta ou desabilita as escolhas até o estado geral ficar pronto. A UI também mostra a mensagem genérica “Preparando a pista…” durante parte desse processo.

## Abordagens consideradas

| Abordagem | Vantagem | Custo |
| --- | --- | --- |
| Splash screen separada | Pode criar uma abertura cinematográfica. | Adiciona uma tela antes da garagem, esconde o M10 e não deixa o jogador usar o tempo de espera. |
| Skeletons para a garagem | Explica que partes da interface ainda vão aparecer. | A garagem já tem estrutura HTML e uma cena real; placeholders sobre a cena podem parecer conteúdo quebrado ou duplicado. |
| Revelação progressiva da garagem | Mantém o M10 como foco, libera decisões cedo e já aproveita as etapas existentes. **Recomendada.** | Exige separar prontidão da garagem da prontidão da pista e ajustar os controles durante a preparação. |

## Decisão proposta

Manter a garagem como tela inicial e não criar splash screen nem skeleton visual. Assim que o renderizador e o kart da garagem estiverem prontos, revelar a cena e liberar a seleção de pista, clima e horário. Enquanto a pista selecionada ainda prepara os recursos necessários, manter “Entrar na pista” visível, porém desabilitado, e apresentar a etapa real do carregamento.

Downloads mostram porcentagem somente quando houver contagem confiável de bytes. Preparação de cena ou de pipelines sem progresso mensurável usa um indicador contínuo e uma mensagem específica da etapa, sem estimativa inventada. Se a etapa ficar sem atualização por tempo prolongado, explicar que continua preparando e manter acessíveis os detalhes técnicos e a recuperação existente.

## Objetivos

- Mostrar a garagem logo que ela puder renderizar, sem esperar a pista.
- Permitir preparar a sessão durante o carregamento da pista.
- Habilitar a largada somente quando a pista e as condições selecionadas estiverem prontas.
- Distinguir preparação da garagem, carregamento do modelo e preparação da pista com mensagens acessíveis.
- Preservar a interface existente de erro, tentativa novamente e detalhes técnicos.

## Fora de escopo

- Alterar os GLBs, o piloto, a geometria da pista ou os gráficos.
- Acrescentar uma abertura cinematográfica, novas telas de produto ou skeleton 3D.
- Mudar a regra de cronometragem ou permitir iniciar uma sessão parcialmente carregada.

## Critérios de aceite

- Quando a garagem estiver pronta antes da pista, o M10 e as opções de sessão aparecem e respondem.
- “Entrar na pista” permanece desabilitado até a pista selecionada estar pronta; é habilitado sem recarregar a página quando isso ocorrer.
- Se o jogador alterar pista, clima ou horário durante a preparação, a interface representa a seleção atual e só habilita a largada para essa seleção.
- O estado de espera identifica a etapa atual; barras percentuais aparecem apenas para progresso mensurável.
- Falhas continuam apresentando orientação de recuperação, sem controles que aparentem funcionar quando estão indisponíveis.
- A abertura e a transição são verificadas em janela desktop e em uma janela curta de celular em paisagem.

## Chamadas de implementação

O construtor pode escolher o tempo exato para trocar a mensagem de “carregando” para “ainda preparando”, desde que não prometa um prazo de conclusão sem medição. A cena atual da garagem e a estrutura de estado existente devem ser reaproveitadas.
