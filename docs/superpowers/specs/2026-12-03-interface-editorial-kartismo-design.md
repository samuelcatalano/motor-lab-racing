# Interface editorial de kartismo

O Motor Lab Racing abre na garagem, onde o jogador prepara um contra o relógio. O redesenho leva a mesma identidade da preparação até o resultado e dá à pilotagem uma hierarquia própria. A navegação tem de continuar legível com pista clara, no escuro ou na chuva, inclusive em celulares em paisagem.

## Abordagens

| Direção | Composição e consequência |
| --- | --- |
| Editorial de kartismo | O jogador vê o M10, ajusta a sessão em uma faixa de inscrição e lê os tempos como em uma súmula. Foi a opção 1, escolhida pelo usuário. |
| Paddock em tela cheia | A cena ganha área e cada ajuste abre uma tela dedicada. A troca adiciona uma etapa para consultar e alterar a sessão. |
| Caderno de volta | O mapa e os setores organizam a navegação. A comparação de voltas ganha espaço na entrada e o M10 passa a ter papel secundário. |

## Contrato visual

**Tese.** Uma publicação de kartódromo que vira folha de cronometragem assim que o kart sai do box. A posição, o tamanho e o contraste traduzem a importância de cada dado.

**Identidade.** Folhas cinza-claro com leve tom azulado, tinta em azul profundo, azul de impressão como campo gráfico em páginas de consulta e amarelo do M10 para a ação principal. Títulos compactos de cartaz esportivo, texto em caixa mista, cifras tabulares e filetes com função de separar linhas, colunas e setores.

**Percurso.** Preparar a sessão, entrar na pista, ler a volta, consultar o resultado e repetir. As ações frequentes ocupam posições previsíveis em cada etapa.

**Primeira dobra.** Em desktop, a cena 3D ocupa o campo central da garagem, com marca e utilitários numa barra superior. Uma faixa inferior reúne o traçado real, clima, horário e “Entrar na pista”. Recordes se expandem numa região de consulta. Em tela curta, a faixa vira uma grade compacta, com ação de largada fixa e conteúdo secundário rolável. A passagem à pista recolhe a faixa e mantém os tempos alinhados pelo lado esquerdo. Uma transição curta acompanha a troca de contexto e cede à preferência por movimento reduzido.

**Forma.** `seed: none (pinned)`. A opção 1 aprovada descreve a garagem e a regra da corrida: “O M10 ao vivo domina a garagem. Pista e condições entram numa faixa de inscrição. Na corrida, tempos e delta usam a mesma linguagem de uma folha de cronometragem, com os cantos reservados para os polegares.”

**Fim.** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Telas e estados

| Área | Composição e comportamento |
| --- | --- |
| Garagem | M10 em cena real e faixa de inscrição com percurso, condições e largada. O recorde atual tem leitura rápida e expande para medalhas, histórico e gráfico. |
| Seletor de pistas | Índice editorial com busca, ordenação, favoritos, traçado e tempo. Cabeçalho e fechamento acessíveis enquanto a lista rola. Estados de busca vazia, seleção pendente e erro têm mensagens próprias. |
| Carregamento e recuperação | O espaço da largada comunica a etapa atual e o progresso. Falhas apresentam a ação de recuperação junto à mensagem. Os detalhes técnicos ficam recolhidos por padrão. |
| Pausa | Folha curta com retomada em posição fixa, resumo da sessão e acesso a reinício, fotografia, guia, gráficos e garagem. Detalhes longos rolam dentro do painel. |
| HUD | Tempo atual em destaque, último tempo e recorde como referências, delta junto à cronometragem. Velocidade, mapa e pedais têm uma região reservada. Avisos usam texto com posição estável sem encobrir o horizonte ou os controles. |
| Toque e orientação | Direção e pedais em cantos opostos dentro das áreas seguras. Superfície ampla para polegares, estado pressionado visível, leitura em paisagem e aviso de orientação com a mesma identidade visual. |
| Áudio, Motor Lab FX e guia | Mixer e ajustes em superfícies com hierarquia de formulário, rótulos persistentes e feedback do valor ativo. Guia em linhas de ação e comando, com fechamento previsível. |
| Fotografia | Área de controles reservada junto a uma borda, com o enquadramento livre no centro. Voltar à pausa e salvar o PNG são ações distintas. |
| Resultado e confirmações | A volta ganha uma súmula com tempo, setores, validade e recorde quando aplicável. Confirmações nomeiam a consequência antes da ação e iniciam com foco no retorno seguro. |

## Implementação e critérios de aceite

- A implementação reaproveita o jogo em HTML, CSS e JavaScript, os modelos existentes, os mapas gerados dos traçados, o estado de sessão e os dados salvos. O escopo é a interface, seu comportamento de interação e as correções de layout.
- Use regiões de layout e rolagem calculadas a partir da janela e das áreas seguras. Separe utilitários, telemetria e toque em regiões que não se cruzam. Evite depender de alturas fixas para esconder conteúdo secundário.
- Preserve os fluxos de teclado, mouse, toque e controle já oferecidos. Valide fechamento com Esc, retorno de foco, foco visível, contraste e movimento reduzido. Ações precisam de rótulo acessível e estados precisam ser legíveis também pelo texto.
- Exercite garagem, seleção, condições, carregamento, guia, áudio, FX, entrada na pista, troca de câmera, pausa, reinício, foto, resultado e confirmação no navegador. Cheque 1440 × 900, 1280 × 720, 1024 × 600, 844 × 390 com toque, celular em retrato e zoom de 200%. As ações principais de cada estado devem aparecer sem rolagem inicial nas janelas em que o estado é usado.
- Execute a suíte e a build. Registre evidências da interface em movimento, em tela curta e em pelo menos duas condições de iluminação. Reporte separadamente qualquer fluxo que dependa de controle físico ou leitor de tela.
