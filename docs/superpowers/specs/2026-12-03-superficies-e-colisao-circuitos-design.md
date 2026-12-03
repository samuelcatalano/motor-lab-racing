# Superfícies e colisões dos circuitos

## Intenção

Usar a análise REA da página [Uno com escada — circuito](https://viktorkav.com.br/apoio/uno-com-escada/fable/) para melhorar a leitura e a resposta física das zebras, brita, grama e barreiras de pneus do Motor Lab Racing. Aplicar o modelo compartilhado aos 24 traçados: Vale do Cedro e 23 layouts de Nova Odessa.

## O que existe hoje

- `src/track.js` amostra a linha central e detecta curvas. `track.nearest()` devolve distância não assinada até a amostra mais próxima.
- `src/world.js` desenha zebras nas curvas, brita visual nas curvas fechadas, gramado e pilhas de pneus/guard-rails. As áreas visuais não são a fonte da física.
- `src/drive.js` trata a posição inteira do kart como asfalto ou grama. A saída da pista tem um limite que recua e rebate o centro do kart; não há contato do kart com a barreira visível.
- A captura atual do Vale do Cedro mostra uma pista legível, zebras e escapes claros, mas as transições de superfície e o alinhamento físico das barreiras podem comunicar melhor a diferença entre tocar a zebra, entrar na brita/grama e bater nos pneus.

## Referência REA

A captura visual da página mostra uma pista larga com asfalto, gramado, escape e barreiras de pneus/guard-rails em camadas legíveis. A inspeção estática do JavaScript da mesma página encontrou zonas distintas para asfalto, zebra, brita, grama, terreno irregular, box e concreto. A física consulta a superfície em cada uma das quatro rodas; o código de referência usa aderência e arrasto próprios por zona. A colisão lateral testa os quatro cantos do carro e resolve penetração, velocidade normal e momento de guinada.

Esses valores e o código pertencem a um simulador de carro diferente; servem como referência de organização, não como números ou implementação a copiar. A captura não foi uma avaliação controlada da sensação de condução da página.

## Abordagens

1. **Ajuste visual sem mudar a física:** simples, mas deixa brita e pneus sem resposta correspondente e não atende ao pedido sobre colisão.
2. **Piloto físico no Vale do Cedro:** reduz risco inicial, mas mantém diferenças entre circuitos depois que o modelo fosse levado aos demais.
3. **Modelo comum de superfície e colisão nos 24 traçados — escolhido pelo usuário:** deriva as zonas da geometria já compartilhada e aplica a mesma regra física e visual a todos; cada layout conserva suas curvas, zebras e escapes próprios.

## Objetivos

- Classificar cada ponto de contato das quatro rodas como asfalto, zebra, brita ou grama, usando o traçado e as zonas geradas para ele. A referência também separa terreno irregular, mas este trabalho não cria essa quinta superfície: o escape fora da brita usa a grama existente.
- Fazer cada superfície mudar a aderência, o arrasto e o feedback do kart. Asfalto mantém a resposta atual; zebra fica próxima do asfalto, com vibração sutil; brita reduz aderência e aumenta bastante o arrasto; grama reduz aderência e desacelera.
- Melhorar a leitura visual das transições: zebras alternadas e contínuas no lado interno das curvas, brita texturizada no lado externo das curvas fechadas e grama variada além do escape. Não aumentar a largura do asfalto nem introduzir irregularidades na trajetória de corrida.
- Fazer pneus e guard-rails visíveis terem colisores alinhados às barreiras desenhadas. O contato usa a forma aproximada do kart, com correção de posição, resposta de velocidade e rotação, sem teletransportar o kart para trás no primeiro contato.
- Manter o custo por quadro baixo e não usar raycasts contra cada malha de pneu. Reutilizar dados amostrados ou buffers sem criar listas e vetores novos a cada passo da simulação.
- Combinar as respostas de superfície com pista seca e molhada, sem quebrar chuva, marcas de pneu, poeira ou som existentes.

## Limites

- Manter forma, largura e comprimento dos circuitos, checkpoints, cronômetro, regras de volta, recordes, câmeras e traçados de corrida.
- Não acrescentar obstáculos invisíveis ou aproximar barreiras da pista. Um colisor acompanha apenas uma barreira física visível; limites de segurança fora dos escapes continuam sendo recuperação de último recurso.
- Não adicionar sistemas de dano, penalidades, interface ou novos assets de veículo.
- Não copiar código, assets ou coeficientes exatos da referência.
- Este pedido substitui, apenas para superfícies e contatos com barreiras, a restrição de preservar integralmente a física escrita na direção de arte anterior do Vale do Cedro.

## Direção de implementação

- Centralizar a classificação de superfície no modelo de pista, devolvendo progresso, afastamento lateral com sinal e zona. Evitar fazer a renderização e a física calcularem fronteiras diferentes.
- Derivar zebra do lado interno das curvas já detectadas e brita do lado externo de curvas fechadas. A grama ocupa os escapes restantes; não criar geometria nem materiais de uma superfície “rough” separada nesta etapa. Confirmar curvas de baixa velocidade, curvas em sequência e trechos em que uma volta se aproxima de outra parte da pista.
- Consultar as quatro posições de roda para física e suspensão. Usar a zona do centro apenas para efeitos que não precisem da posição de cada roda.
- Resolver colisão pela forma orientada do kart contra os limites físicos dos pneus/guard-rails. Remover ou restringir o rebote atual para que ele não se sobreponha à resposta de contato. A recuperação do último recurso deve ocorrer somente depois de uma saída extrema, fora dos escapes e barreiras.
- Preservar instanciamento e materiais compartilhados; diferenciar brita e grama com textura/variação existentes, sem aumentar significativamente o número de objetos.
- Ajustar coeficientes relativos à escala e à dirigibilidade do kart. Usar o contraste observado na referência como ponto de partida e escolher valores finais após leitura em movimento.

## Critérios de aceitação

1. Os 24 traçados classificam as quatro superfícies de forma coerente com as zebras, brita, grama e barreiras que mostram.
2. No mesmo kart e condição, asfalto, zebra, brita e grama produzem respostas distintas e previsíveis; uma roda pode tocar a zebra enquanto as outras permanecem no asfalto.
3. Uma saída gradual para brita/grama desacelera e desloca o kart sem o rebote instantâneo atual. O contato com pneus/guard-rails detém e redireciona o kart sem atravessar a barreira nem produzir teletransporte.
4. A resposta mantém controle e feedback adequados em piso seco e molhado, e não altera cronômetro ou validade de volta além da regra já aplicada para sair do asfalto.
5. Em cenas diurnas, entardecer e noite, as texturas deixam clara a ordem asfalto → zebra/escape → brita ou grama → barreira, sem cobrir marcações de pista.
6. Circuitos de geometrias diferentes não apresentam colisores atravessando outro trecho de asfalto, escape bloqueado, buracos no guard-rail nem custo de simulação proporcional ao número de malhas visuais.

## Decisões deixadas ao builder

- Escolher o formato enxuto para guardar zonas e limites, aproveitando os dados já derivados da linha central.
- Definir coeficientes finais de aderência, arrasto e resposta ao impacto a partir da escala do kart, mantendo a ordem de comportamento descrita acima.
- Escolher circuitos representativos para verificar hairpins, chicanes, curvas rápidas, mudanças de lado de zebra e trechos próximos a si mesmos.
- Manter a implementação incremental: primeiro garantir a classificação e o contato numa curva representativa, depois habilitar o sistema comum em todos os circuitos.
- **Decisão de escopo da revisão:** não introduzir uma superfície independente de terreno irregular. Ela não faz parte dos elementos pedidos e exigiria limites e arte próprios; a resposta do escape fica coberta por brita e grama.
