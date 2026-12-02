# Curadoria do box: evidência visual

Capturas da revisão anterior (`antes`, HEAD da base) e das alterações locais (`depois`). A matriz registra dia, final da tarde e noite, em céu aberto e chuva, a 1280 × 720 e 1920 × 1080, com escala de pixels 1. Foram usadas abas visíveis e a renderização Three.js WebGPU; após cada seleção, aguardou-se a transição. As imagens `sem-painel` ocultam temporariamente o painel para inspeção; não representam uma alteração da interface.

Ambiente: Apple M3 Max, macOS 26.7.3, Chrome 158.0.8127.89. A referência e a versão alterada foram servidas localmente, em servidores separados, a partir do mesmo computador. A referência foi extraída de HEAD; os arquivos alterados foram servidos no checkout. O armazenamento de recordes de cada porta diferiu, sem interferir no cenário.

## Desempenho

Garagem, dia e céu aberto, 1280 × 720, DPR 1, abas visíveis. Intervalos de `requestAnimationFrame` durante 30 segundos após carregamento e troca de condições:

| Versão | Quadros | Intervalo médio | Percentil 95 |
| --- | ---: | ---: | ---: |
| Antes | 3598 | 8,338 ms | 9,3 ms |
| Depois da curadoria inicial | 3600 | 8,335 ms | 9,3 ms |
| Após ajustes de materiais e sombra | 3602 | 8,329 ms | 9,1 ms |

A amostra está próxima do limite de atualização observado (~120 Hz), portanto não quantifica a capacidade máxima da GPU nem garante o desempenho em outros dispositivos. Medi uma sessão de cada versão, sem controle de carga externa; pequenas diferenças não são conclusivas. A última medição foi feita após os ajustes de materiais e sombra, com WebGPU e aba visível. Uma medição inicial com aba oculta foi descartada devido à suspensão do navegador.

## Verificação funcional e limites

- Comutação de clima e hora: as seis opções foram selecionadas nas duas resoluções e os valores dos controles conferidos.
- Entrada na pista, pausa e retorno à garagem foram exercitados na versão alterada; a garagem voltou com o painel e a cena visíveis.
- A imagem sem painel permite ver a posição do pneu restante. Não prova todos os ângulos ou contato geométrico perfeito.
- O plano mencionava presets de câmera da garagem, mas a implementação atual inspecionada usa enquadramento fixo e transições de entrada/retorno; não há presets interativos a validar nesta versão.
- O ajuste de rugosidade reduz o brilho dos materiais selecionados; mapas de rugosidade podem modular o resultado.
- Após esta matriz, o painel de ferramentas recebeu uma textura menos saturada e os equipamentos tiveram o brilho ajustado; o pneu recebeu ajuste de altura e uma sombra de contato. A captura `contato-e-materiais-dia-1920.png` registra essa revisão posterior, sem o painel de interface. O painel continua sendo um modelo fotogramétrico, e a luz interna noturna continua relativamente forte, como em um box iluminado.
- A pista não foi modificada. Oportunidades para etapa própria: variar a vegetação e acrescentar referências visuais por setor para melhorar a percepção de profundidade e reconhecimento das curvas.
