# Motor Lab Racing

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

Motor Lab Racing é um jogo 3D de kart para navegador. O jogador prepara uma sessão solo de contra o relógio, pilota no traçado escolhido e compara seus tempos por pista e condição.

## Operating Context

- A garagem é o ponto de entrada. O jogador escolhe o traçado, o clima e a hora do dia, consulta recordes e entra na pista.
- O cronômetro começa ao cruzar a linha no sentido da pista. A passagem pelos checkpoints e o respeito aos limites determinam a validade da volta.
- O jogo oferece teclado, controle com layout padrão e comandos de toque. A interface de pilotagem mostra tempos, velocidade, mapa e avisos da sessão.
- A pausa permite retomar, reiniciar, acessar o modo fotografia ou voltar à garagem. O guia de pilotagem, os resultados, o mixer e o Motor Lab FX dão acesso aos dados e ajustes da sessão.

## Capabilities and Constraints

- A garagem e a pista renderizam em WebGPU ou WebGL 2. O jogo exibe progresso durante a preparação e oferece recuperação quando o renderer falha.
- A seleção inclui o Vale do Cedro, circuito autoral. O mapa, a geometria, os checkpoints e a cronometragem partem do mesmo traçado.
- O navegador armazena recordes e preferências localmente.
- O redesenho abrange todos os estados da interface, incluindo HUD e comandos de toque durante a pilotagem.

## Brand Commitments

- O M10 é o kart publicado. Os modelos, o inventário de licenças e a configuração de prévia estão documentados no README.
