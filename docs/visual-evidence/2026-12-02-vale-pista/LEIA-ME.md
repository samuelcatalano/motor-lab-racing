# Vale do Cedro — evidências e limitações

Referência: `3ff8721`; versão alterada no checkout. Chrome 158, Apple M3 Max, WebGPU. As imagens `antes` e `depois` foram capturadas a 1280 × 720 e DPR 1. Uma página temporária construiu o mundo real e posicionou o kart sobre a linha central para inspecionar trechos e câmeras; ela foi removida após os testes. Não é uma volta pilotada nem inclui o HUD do jogo.

## Marcos

| Marco | Progresso aproximado | Posição x/z em metros | Margem à pista menos raio |
| --- | ---: | --- | ---: |
| Torre de observação | 0,22 | calculada a 38 m do centro | ao menos 20 m, conferido no teste |
| Posto de apoio | 0,34 | cerca de 22,8 / −23,6 | 28 m |
| Pequena arquibancada | 0,69 | cerca de −95,9 / 50,2 | 28 m |

As clareiras na direção das aproximações reduzem árvores que encobriam os marcos. A distância é uma triagem da pista inteira, não prova isoladamente ausência de sobreposição com todas as áreas de escape e barreiras. A imagem `final-noite-chuva-cockpit-1920.png` registra a torre após o ajuste final de contraste. Há capturas de seis condições e três câmeras em 1280 × 720 para o trecho de aproximação à torre, mais vistas de outros pontos nas câmeras traseira e cockpit. Essas condições não foram todas inspecionadas em uma volta completa pilotada.

## Desempenho

Intervalos de `requestAnimationFrame` por 30 s, 1280 × 720, DPR 1, aba visível, kart movido automaticamente a 16 m/s sobre a linha central. Uma amostra por versão; o limite do monitor e a carga externa influenciam os resultados.

| Condição | Antes: média / p95 | Depois: média / p95 |
| --- | --- | --- |
| Dia seco | 8,35 / 9,2 ms | 8,31 / 9,2 ms |
| Noite chuvosa | 11,82 / 17,0 ms | 11,83 / 17,1 ms |

A medição da noite ocorreu antes do último ajuste da intensidade emissiva do material; não houve nova amostra após esse ajuste. Os valores não demonstram desempenho máximo ou em outras máquinas.

## Verificações

- Bloquear separadamente o panorama e as texturas de árvores resultou em carregamento do cenário alternativo; a primeira tentativa de floresta excedeu o tempo de espera, mas uma repetição carregou sem erro e produziu `fallback-floresta.png`.
- Pela interface do jogo, Vale → Alonso, entrada na pista, pausa, retorno à garagem e seleção do Vale novamente funcionaram. Não foi realizada uma segunda troca completa de circuito.
- A revisão independente encontrou visibilidade insuficiente em duas aproximações e falta de sombras nas estruturas. Foram adicionados corredores visuais, ampliada a silhueta da torre e habilitadas sombras para superfícies selecionadas; a profundidade visual ainda deve ser avaliada pelo jogador em movimento real.
- A comparação noturna e a inspeção espacial não substituem um teste de dirigibilidade em todos os pontos e condições.

## Volta com os controles do jogo

Em uma sessão local isolada, um controlador automatizado enviou eventos de teclado de aceleração, freio e direção aos mesmos manipuladores usados pelo jogador. A posição foi lida por uma sonda temporária para orientar os comandos; a sonda foi removida ao terminar. A física e o cronômetro do jogo permaneceram ativos. Após uma primeira tentativa invalidada por uma breve saída, a segunda passagem completou uma volta válida de **01:16.329**, confirmada no painel de pausa (`volta-real-resultado.png`), com velocidade típica de aproximadamente 25–26 km/h.

A telemetria dessa segunda passagem (`volta-real-telemetria.json`, 1.575 amostras) registra distância máxima de 2,68 m à linha central e nenhuma amostra além do limiar de saída de pista de 5,60 m. As imagens `volta-real-setor-0.png` a `volta-real-setor-9.png` mostram a câmera traseira em dia seco, com HUD e jogo em movimento; `volta-real-montagem.png` reúne esses quadros. A amostragem não prova que o kart tenha passado por todas as áreas de escape nem elimina interseções de objetos fora do campo de visão.

A torre aparece na aproximação inicial, mas é pequena e concorre com postes e árvores; o posto de apoio é visível na curva intermediária, embora sua silhueta simples seja discreta. A arquibancada não se destaca claramente nos quadros por setor. A sucessão de árvores, barreiras e montanhas cria camadas, mas várias curvas continuam parecidas. A volta ocorreu em baixa velocidade, somente na câmera traseira e em dia seco; não comprova legibilidade em ritmo de corrida, cockpit, chuva ou noite.

## Ajustes posteriores e nova validação

A torre, o posto de apoio e a arquibancada receberam silhuetas maiores e detalhes azuis e amarelos. Dois trechos da vegetação intermediária foram abertos para revelar a paisagem distante. As imagens `ajustado-*` mostram as novas vistas; a arquibancada é visível em `ajustado-67-camera0.png`, e a torre permanece pequena na aproximação noturna com chuva (`ajustado-16-noite-chuva-cockpit.png`).

A nova passagem em dia seco usou comandos de teclado automatizados com física e cronômetro reais, e completou uma volta válida em **01:03.301**, a cerca de 30–32 km/h. Os arquivos `volta-ajustada-setor-*` registram imagens da câmera traseira e `volta-ajustada-telemetria.json` contém 1.313 amostras. O posto se destaca no setor 3; a arquibancada não é identificável em todos os quadros amostrados da volta. A inspeção da pista e das margens não equivale a percorrer todas as áreas de escape. Não foi feita volta completa em cockpit ou à noite com chuva.

Após esses ajustes, a medição de 30 s da cena móvel na mesma configuração registrou dia seco **8,47 ms de média / 9,3 ms p95** e noite chuvosa **8,58 ms / 9,3 ms**. Cada valor é uma única amostra, limitada pela frequência do monitor; a diferença em relação à medição noturna anterior pode refletir variação de condições e não demonstra um ganho reproduzível.

A revisão independente confirmou a margem numérica das estruturas e não encontrou alteração da geometria ou física da pista; apontou a torre ainda discreta e os limites da evidência em movimento e à noite. Testes: 79 passaram, um TODO conhecido; compilação concluída.
