# Experiência de jogo — HUD, pilotagem, câmeras, imersão e mundo 3D

Escopo: HUD em corrida, câmeras, pausa, regras de volta, sensação de pilotagem e qualidade do mundo 3D como ele aparece para o jogador.
Evidências: capturas em `evidence/` (08 a 18), leitura de `src/track.js` (cronômetro e invalidação), `src/main.js` (HUD) e os dados de traçado.

Legenda: **Verificado** (captura ou medição) · **Código** (lido) · **Não verificado** (não consegui testar nesta rodada).

---

## 1. Diagnóstico

O HUD é legível e tem hierarquia correta para o essencial: cronômetro atual em destaque, última volta e recorde à esquerda, velocidade grande em mono à direita. As regras de volta são justas e explicadas por mensagem. Os problemas estão em três lugares: **o início de volta não tem ritmo** (sem contagem), **a câmera ativa é invisível** e **a informação de velocidade e de volta aparece três vezes no cockpit**. No mundo 3D, a qualidade do kart é alta, e os cenários de apoio (props, folhagem, céu) ficam abaixo dela.

## 2. HUD em corrida

### 2.1 Inventário (verificado em `evidence/08-gameplay-camera-traseira.png`)

| Elemento | Posição | Conteúdo | Avaliação |
|---|---|---|---|
| Logotipo | Topo esquerdo | "MOTOR LAB RACING" + "WebGPU ativo" | Redundante durante a corrida: ocupa espaço sem informação útil |
| Cartões de volta | Topo esquerdo | VOLTA ATUAL, ÚLTIMA, RECORDE | Hierarquia correta; a volta atual é a maior |
| Chip de contexto | Abaixo dos cartões | "Dia · Céu aberto" | Útil, pequeno (ver GX-04) |
| Dica de estado | Abaixo do chip | "Cruze a linha para iniciar a volta" | Bom; cor de acento, contraste alto |
| Botões | Topo direito | Áudio, Câmera, Pausar | Texto puro, alvos pequenos (40 px); sem estado |
| Velocímetro | Inferior direito | "000" grande + "km/h" pequeno | Forte: dígitos tabulares, leitura imediata |
| Minimapa | Inferior direito, acima do velocímetro | Traçado em linha fina com ponto | Pequeno (GX-04) |

### 2.2 Achados

#### GX-04 — Minimapa e chip de contexto pequenos (P2, confiança Média)
- **Evidência:** o minimapa ocupa cerca de 125×70 px de CSS, estimado pela captura, com traço fino e sem marcação de posição nomeada. O chip "Dia · Céu aberto" usa a fonte mono de 10–11 px.
- **Impacto:** em um traçado de 564 m, o minimapa não diz onde está a curva seguinte. Em movimento, o jogador não lê o chip.
- **Recomendação:** aumentar o minimapa para cerca de 180 px de largura, com a linha de chegada em amarelo de estado e um ponto do kart em creme. Chip de clima e período vira ícone com rótulo de 12 px.
- **Critério de aceitação:** o minimapa é legível a 1 m de distância da tela de 1080p (teste visual com captura).

#### GX-05 — Redundância no cockpit (P2, confiança Alta)
- **Evidência:** `evidence/12-camera-piloto.png` mostra, no painel do volante, um mostrador com "km/h 000", "VOLTA 00:32.618" e "MELHOR –". No mesmo quadro, o HUD superior repete VOLTA ATUAL e a velocidade aparece de novo no canto inferior direito. São duas leituras de velocidade (mostrador do volante e canto inferior direito) e duas de volta (cartão VOLTA ATUAL e mostrador do volante).
- **Impacto:** o jogador não sabe qual leitura é a oficial. Para quem usa a visão do piloto, o HUD fica carregado.
- **Recomendação:** na visão do piloto, o mostrador do volante é a fonte única de velocidade e volta. O HUD superior mostra só a dica de estado. Na câmera externa, o mostrador do volante some e o HUD fica como está.
- **Critério de aceitação:** em cada câmera, a velocidade aparece em no máximo um lugar fixo.

#### GX-06 — Volta inválida sem feedback visual no traçado (P2, confiança Média)
- **Evidência:** a mensagem "Volta inválida · passe pela linha para tentar de novo" aparece (`evidence/12-camera-piloto.png`, `evidence/21-recorde-pessoal.png`). A regra está em `src/track.js:107`: sair da pista marca a volta como inválida. Não há mudança de cor no cronômetro nem marcação de zona de limite na pista.
- **Impacto:** a punição chega como texto. O jogador só percebe ao ver a mensagem, sem saber em que momento a volta foi perdida.
- **Recomendação:** no momento da invalidação, o cronômetro muda para creme apagado com o texto "inválida" ao lado, e a borda da pista ganha um flash de 200 ms. O flash é a única animação de feedback, e respeita `prefers-reduced-motion`.
- **Critério de aceitação:** o cronômetro muda de cor no mesmo quadro em que a mensagem aparece.

#### GX-07 — Cronômetro e pausa (positivo, verificado)
- **Evidência:** o cronômetro começou em 00:00.976 ao cruzar a linha. Durante a pausa, o tempo de jogo andou ~3,1 s enquanto o relógio real andou ~5,7 s. O cronômetro congela na pausa.
- **Leitura:** é a regra correta para um contra-o-relógio.

## 3. Início de volta e largada

### GX-01 — Sem contagem regressiva nem semáforo (P1, confiança Alta)
- **Evidência:** `evidence/05-contagem-a.png`, `06-contagem-b.png` e `07-contagem-c.png` mostram o kart já livre, sem nenhum elemento de largada. Nenhum texto de contagem aparece no `innerText`. O código não tem "countdown", "contagem", "largada" ou "semáforo" fora da lógica de carregamento (`main.js:41`, `index.html:82`: o "start-light-tower" é do carregamento, não da corrida).
- **Impacto:** a largada é o momento de tensão de qualquer corrida. Sem ela, a sessão começa sem ritmo, e o jogador não sabe quando o cronômetro começa além da dica.
- **Recomendação:** antes de liberar o kart, uma sequência de três luzes (ou um semáforo mínimo no pórtico "VALE DO CEDRO") com 1 s por etapa, em cores de estado. O cronômetro começa no verde. A dica "Cruze a linha" continua, mas só como apoio.
- **Critério de aceitação:** existe uma sequência de três estados antes do primeiro quadro livre; o cronômetro começa no último estado. O tempo total de espera não passa de 4 s.
- **Nota:** o carregamento já tem a metáfora de semáforo (lâmpadas). A corrida pode reutilizar o mesmo componente, o que dá coerência de linguagem.

## 4. Câmeras

### GX-02 — Modo de câmera sem estado visível (P1, confiança Alta)
- **Evidência:** três modos alternados pela tecla C: "Traseira próxima" (`evidence/08`), "Traseira ampla" (`evidence/11`), "Visão do piloto" (`evidence/12`). O botão diz só "Câmera". O nome do modo está no `aria-label` ("Câmera atual: Traseira próxima. Alternar câmera").
- **Impacto:** quem enxerga não sabe qual câmera está ativa. O nome só aparece para leitores de tela.
- **Recomendação:** o botão mostra o nome do modo ("Câmera: Traseira próxima") ou um ícone com rótulo visível. A troca por C mostra o nome por 1,5 s no centro-superior, com fade de 200 ms.
- **Critério de aceitação:** o nome do modo ativo é legível sem interação do jogador.

### Avaliação por câmera

| Câmera | Composição | Sensação de velocidade | Avaliação |
|---|---|---|---|
| Traseira próxima | Kart centralizado, portão de chegada ao fundo | Razoável em 64 km/h | Boa legibilidade; é a câmera padrão correta |
| Traseira ampla | Kart pequeno no terço inferior, mais cenário | Baixa a 64 km/h | Adequada para ver o traçado; não é para pilotar |
| Visão do piloto | Volante, mãos e horizonte baixo | Alta a partir de 30 km/h (estimativa) | Mais imersiva; sofre com o mostrador duplicado (GX-05) |

- **Não verificado:** sensação de velocidade acima de 64 km/h. Não atingi essa velocidade de forma controlada.

## 5. Mundo 3D — o que aparece e como avalio

| Item pedido | Observado | Avaliação | Origem provável |
|---|---|---|---|
| Kart e piloto | Materiais PBR com clearcoat, costuras visíveis | Alta qualidade (`evidence/01`) | Asset: concluído |
| Luvas no volante | Luvas fechadas no aro; visualmente aparenta pegada | Parece correto a olho nu | Rigging/Skinning (ver GX-08) |
| Cockpit | Volante, mostrador, cinto, chassi | Boa leitura | Modelagem |
| Céu | Gradiente de névoa, sem nuvens nítidas | Atmosférico, mas genérico | Design/Material |
| Nuvens | Não aparecem | Lacuna | Design |
| Sol | Sem disco visível; luz difusa | Luz chapada no dia | Iluminação |
| Árvores | Cartões de folhagem com tronco simples | Estilizadas, de nível inferior ao kart | Asset (VIS-03) |
| Vegetação de solo | Grama com tufos pequenos | Adequada | Asset |
| Asfalto | Textura com ruído, marcações nítidas | Boa | Material |
| Zebras | Não observadas nas capturas; dado de traçado indica 0 zebras (`curbs=0`) | Não verificado no Vale do Cedro | Asset |
| Brita | Não observada | Não verificado | — |
| Barreiras | Pneus empilhados e cerca de madeira | Coerentes com kartódromo | Asset |
| Objetos de cenário | Caixas de bateria, macaco, banco, carrinhos | Geometria simples, sombreamento plano | Asset/Modelagem (VIS-03) |
| Profundidade atmosférica | Névoa no horizonte em todas as capturas diurnas | Presente, boa | Shader/Iluminação |
| Sombras | Não avaliadas com precisão | Não verificado | Iluminação |
| Reflexos | Asfalto molhado com reflexo de poste | Boa | Shader/Material |
| Chuva | Faixas finas em queda, com ruído | Convincente à noite (`evidence/18`) | Renderer/Shader |
| Pista molhada | Reflexo e tom mais escuro | Boa | Material |
| Iluminação noturna | Azul frio, postes com halo | Atmosférica e coerente | Iluminação |
| Escala | Pneus empilhados parecem grandes em relação ao kart na visão do piloto | Hipótese (Baixa) | Asset/Escala |

### GX-08 — Pegada das luvas no volante (P1, confiança Média)
- **Evidência:** o teste `garage gloves enclose the rim without crossing its surface during menu movement` falha (ver FE-03), e esse teste trata do kart da garagem (`garage-kart.glb`, pose feita no Blender), não do kart de corrida. Ele verifica que as luvas envolvem o aro sem atravessar a superfície durante o movimento do menu. A captura da visão do piloto (`evidence/12`) mostra as mãos sobre o aro, mas a falha indica interseção em algum quadro.
- **Origem provável:** Rigging ou Skinning (posição do osso da mão e do pulso), não frontend. A correção de frontend (ajustar a posição das mãos por código) seria um hack, e o briefing proíbe isso.
- **Recomendação:** rever o rig das mãos no Blender, verificar pesos de skinning no pulso e no punho, e reexecutar o teste. O resultado do teste é o critério de aceitação.

### GX-09 — Textos de terceiros no 3D (P1, remetido a VIS-04)
- "motorlab.com.br", "CONTACT US" e o nome impresso no macacão aparecem na tela de jogo. Origem: textura do asset. Ver `VISUAL-IDENTITY-AUDIT.md`.

### GX-10 — Props em estilo de maquete (P2, remetido a VIS-03)
- Caixas de bateria, macaco, banco e carrinhos com sombreamento plano. Origem: modelagem e material. Ver `VISUAL-IDENTITY-AUDIT.md`.

## 6. Pilotagem

- **Verificado:** aceleração responde com curva suave (0 a 64 km/h em cerca de 2,8 s com tecla mantida). A velocidade do HUD sobe de forma contínua nas leituras de teste (26, 44, 56 e 64 km/h, a cada ~0,7 s).
- **Não verificado:** esterçamento, derrapagem, frenagem e aderência em curva. Não completei curvas de forma controlada.
- **Não verificado:** reposicionamento com o kart em movimento. Testei `R` com o kart parado; o cronômetro e o estado de dica voltaram ao início.
- **Leitura de código:** a invalidação de volta por sair da pista (`track.js:107`) é binária. Não há tolerância de zebra nem zona de aviso.

## 7. Conclusão de volta, recorde e repetição

- **Não verificado no navegador:** conclusão de volta completa. A lógica está em `track.js:111–122`: a volta completa exige que todos os checkpoints sejam cruzados antes da linha de chegada e sem invalidação. Ao concluir, o tempo é gravado (`track.js:116`).
- **Verificado:** com recorde gravado, a garagem mostra "00:47.321" (`evidence/21-recorde-pessoal.png`), formato correto.
- **Não verificado:** tela ou efeito de celebração de recorde. O código lido não mostra animação específica de recorde; não há evidência de que exista.
- **Recomendação de experiência (sem elementos decorativos):** na conclusão, o cronômetro final fica em destaque por 2 s com a diferença para o recorde ("−0,412 s" ou "+0,412 s"), e o recorde novo recebe a cor de acento de estado. Não recomendo confete ou partículas.

## 8. Áudio

- **Verificado:** painel com "Som: ligado" e quatro controles (Geral, Motor, Efeitos, Ambiente), todos em 100% por padrão (`evidence/14-menu-audio.png`).
- **Não verificado:** qualquer som. O navegador de teste não reproduz áudio para avaliação.
- **Código:** áudio responde a `visibilitychange` (`sound.js:309`) e é iniciado no primeiro gesto (`sound.js:372–373`).
- **Limitação:** a avaliação de áudio fica como N/A no scorecard.

## 9. Riscos de imersão

- **Quebra de imersão 1:** textos de fornecedor no 3D (GX-09).
- **Quebra de imersão 2:** props de maquete perto do kart (GX-10).
- **Quebra de imersão 3:** HUD redundante no cockpit (GX-05).
- **Quebra de imersão 4:** falta de largada (GX-01), que tira o momento de tensão.
- **Quebra de imersão 5:** tela de erro com controles inativos (`UI-03`, em `UI-UX-AUDIT.md`).

## 10. Classificação de origem dos problemas (pedida pelo briefing)

| ID | Problema | Origem provável | Confiança |
|---|---|---|---|
| GX-08 | Pegada das luvas | Rigging/Skinning | Média |
| VIS-03 | Props de maquete | Modelagem e material | Média |
| VIS-04 / GX-09 | Textos de terceiros | Asset (textura) | Média quanto à causa |
| GX-10 | Escala e sombreamento de props | Asset/Modelagem | Baixa |
| Névoa e chuva | Positivos | Shader/Renderer | Alta |
| GX-01 | Sem largada | Design de jogo (frontend implementa) | Alta |
| GX-02 | Câmera invisível | Frontend/Design | Alta |

Não proponho correção de modelagem ou rigging via frontend (por exemplo, forçar a posição das mãos em código). Essas correções são de asset.

## 11. Limitações

- Não completei uma volta, não atingi velocidade alta e não testei curvas de forma controlada. Pilotagem e sensação de velocidade ficam parcialmente não verificadas.
- Não ouvi o áudio.
- Não verifiquei sombras com precisão nem brita.
- O minimapa foi medido por estimativa de captura, não por medição de DOM.
