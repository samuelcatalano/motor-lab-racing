# Vale do Cedro: profundidade e referências de curva

## Intenção

Fazer o Vale do Cedro transmitir a sensação de um kartódromo real, envolvente e profissional, coerente com o box do Motor Lab Racing. A paisagem natural continua dominante; referências distintas ajudam o piloto a reconhecer trechos e curvas enquanto dirige. Esta é uma etapa piloto: os outros circuitos serão tratados posteriormente, com as lições desta implementação.

## Abordagens consideradas

1. **Paisagem como referência:** diferenciar os trechos apenas por vegetação, relevo e outros elementos naturais. É discreta, mas pode dificultar a identificação rápida das curvas.
2. **Paisagem e estruturas de kartódromo — escolhida:** combinar camadas naturais com poucas estruturas plausíveis e visualmente distintas. Favorece a orientação, desde que os elementos construídos não dominem a paisagem nem pareçam decorativos.

## Objetivos e limites

- Criar profundidade por meio de primeiro plano, entorno intermediário e horizonte, com variação deliberada de vegetação, relevo e distância, preservando a aparência de kartódromo real.
- Dar aos principais trechos de curva referências claras e diferenciáveis, vistas com antecedência suficiente para orientar o piloto. Árvores ou grupos de vegetação, alterações de terreno e poucas estruturas funcionais são candidatos; não é necessário colocar uma construção em cada curva.
- Reaproveitar a linguagem azul-marinho e amarela com moderação em sinalização ou instalações, mantendo cores naturais predominantes e o caráter visual do jogo.
- Preservar o circuito existente: geometria do asfalto, largura, traçado, zebras, barreiras, áreas de escape, física, cronômetro, posições e funcionamento da corrida. A proposta não adiciona obstáculos à trajetória ou à área de escape.
- Restringir as intervenções específicas de paisagem e marcos ao `vale-do-cedro-v1`; outros traçados e a garagem não devem mudar como efeito colateral.
- Preservar dia, fim de tarde e noite, com céu aberto e chuva, além das três câmeras existentes. Não depender apenas de cor ou de um objeto que desapareça sob iluminação noturna para reconhecer um trecho.
- Manter desempenho adequado ao orçamento do renderizador WebGPU compartilhado; reutilizar recursos e instâncias quando fizer sentido, evitando luzes e sombras adicionais sem necessidade demonstrada.

## Direção visual e composição

O horizonte e a vegetação envolvem a pista, mas não formam uma parede uniforme. Variações de altura, densidade e distância devem criar uma sequência de lugares reconhecíveis e preservar linhas de visão para a saída das curvas. O ambiente próximo oferece detalhes de escala; o meio distingue setores; o fundo dá profundidade e continuidade à paisagem.

As estruturas devem ter um propósito plausível para um kartódromo e diferenças de silhueta perceptíveis. A implementação pode considerar, por exemplo, um posto de observação discreto, uma pequena área de apoio ou uma arquibancada simples, conforme a inspeção do percurso; os exemplos não são uma exigência de construir todos esses objetos. Priorizar referências úteis em aproximação e evitar padrões repetidos ou letreiros dominantes.

O pórtico de largada, as placas de frenagem e o paddock com torre e boxes já existem e devem ser considerados antes de acrescentar novas estruturas. A floresta já é distribuída em camadas e o horizonte pode ser fotográfico ou procedural; favorecer clareiras e grupos distintos em vez de apenas aumentar a quantidade de árvores. Elementos cênicos não recebem colisão automaticamente: mantê-los fora das áreas de circulação e escape, sem sugerir barreiras físicas inexistentes.

As posições, quantidades, distância da pista e aparência final serão definidas por inspeção do circuito em movimento e por testes de visibilidade e segurança. Essa é uma decisão de implementação, não uma promessa de locais específicos. Elementos novos devem ser percebidos como parte do mesmo lugar em todas as condições de iluminação.

## Critérios de avaliação

1. A natureza predomina e a paisagem apresenta camadas perceptíveis sem bloquear a visão da pista e das saídas de curva.
2. Os principais trechos possuem referências diferenciáveis e úteis na aproximação; a volta não se reduz a uma sequência de objetos repetidos. Registrar quais trechos foram cobertos e identificar eventuais lacunas.
3. As poucas estruturas parecem funcionais e apropriadas a um kartódromo, sem competir com a pista ou a sinalização de corrida.
4. Dia, fim de tarde e noite, secos e chuvosos, mantêm leitura da pista e das referências. Avaliar as câmeras existentes em movimento, incluindo cockpit, e verificar mudanças de resolução representativas.
5. As referências não atravessam asfalto, zebras, barreiras ou áreas de escape, nem alteram geometria, colisões, física, cronômetro ou fluxo de corrida. Confirmar por inspeção espacial e teste de uma volta.
6. Comparar tempo de quadro antes e depois em mesma máquina, navegador, cena e resolução, incluindo ao menos uma condição de maior custo; registrar método, resultados e limites, além de executar testes e build. Se o desempenho ou WebGPU não puder ser medido de forma confiável, declarar essa limitação.
7. Outros circuitos e garagem mantêm seu comportamento e aparência, inclusive ao trocar de circuito e voltar à garagem.
8. Conferir também os caminhos de fallback sem horizonte fotográfico ou floresta carregada, preservando um cenário funcional e sem referências ausentes que prejudiquem a leitura do percurso.

## Fora do escopo

Alterar o traçado ou a dirigibilidade; redesenhar HUD ou garagem; aplicar os marcos aos circuitos de Nova Odessa; adicionar modos ou funcionalidades de corrida; reconstruir integralmente o mundo ou buscar fotorrealismo a qualquer custo.
