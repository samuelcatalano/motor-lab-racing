# Direção criativa — propostas de redesign

Três hipóteses iniciais, como pedido no briefing. A auditoria validou partes de cada uma e, ao final, recomendo uma direção principal com dois empréstimos.

**Nota sobre estudos visuais:** o skill `canvas-design` produz PNG ou PDF com Pillow. Pillow não está instalado nesta máquina e não instalei dependências por causa da restrição de não instalar bibliotecas sem necessidade. Em vez disso, fiz um estudo em HTML e CSS da direção B (`studies/direcao-b-telemetria.html`), renderizado no navegador e salvo em `evidence/estudo-direcao-b.png`. Ele cobre paleta, escala tipográfica, HUD de corrida, visão do piloto e garagem. As direções A e C continuam em forma de paleta e composição em texto.

---

## 0. Ponto de partida (o que a auditoria mostrou)

Antes de comparar, o que cada direção precisa resolver:
- Texto pequeno demais (39 de 49 nós abaixo de 12 px na garagem).
- Acento amarelo usado em seis papéis (VIS-02).
- Câmera ativa invisível (GX-02).
- Velocidade e volta repetidas no cockpit (GX-05).
- Largada sem contagem (GX-01).
- Ambiente 3D com desnível de acabamento (VIS-03).
- Pegada das luvas com falha de teste (GX-08).

E o que deve ser preservado: garagem como tela inicial, navy de painel, cronômetro mono de dígitos tabulares, mensagens de estado e iluminação noturna.

---

## A. Motorsport Editorial

**Conceito:** comunicação de revista de automobilismo. Fotografia, título grande, layout em colunas, numeração de edição. A interface parece uma matéria sobre a corrida.

**Personalidade:** profissional, narrativa, levemente nostálgica.

**Paleta (HEX):**

| Papel | HEX |
|---|---|
| Carvão (fundo) | `#0E1014` |
| Papel (texto principal) | `#F3EFE7` |
| Vermelho de box (ação) | `#D7263D` |
| Azul-noite (superfície) | `#1C2F4A` |
| Cinza médio (secundário) | `#8A8F98` |

**Tipografia:** título condensado para manchetes (Barlow Condensed, SIL OFL); texto editorial serifado (Source Serif 4, OFL); dados em mono (IBM Plex Mono, OFL).

**Iconografia:** traço de 1,5 px, cantos de 2 px, sem preenchimento.

**Componentes:** cartões de matéria com número de edição, títulos em caixa normal, divisórias de 1 px.

**Composição:** título ocupando cerca de 60% da largura, kart em close na coluna oposta. Assimetria intencional.

```
+------------------------------------------------+
| EDIÇÃO 06   VALE DO CEDRO                      |
| GARAGEM                              [kart]    |
| Contra o relógio, 564 m              [close]   |
|                                                |
| [CLIMA]  [HORA]         [ ENTRAR NA PISTA ]    |
+------------------------------------------------+
```

**Motion:** cortes secos e deslocamento horizontal de 200 ms entre telas.

**Proposta de HUD:** poucos cartões, mais parecido com tabela de resultado. Tempos em linha.

**Proposta de garagem:** ficha de matéria sobre o traçado, com histórico de recordes como "notas".

**Pontos fortes:** forte para lançamento e material de divulgação; cria desejo e narrativa.

**Pontos fracos:** serif no jogo é atípico e pesa na leitura em movimento. A direção depende de fotografia de qualidade, que o jogo não tem hoje.

**Riscos:** o resultado pode parecer portal de notícias e afastar do tom de simulação.

**Complexidade de implementação:** média-alta (duas famílias de texto e layouts editoriais em telas de jogo).

---

## B. Racing Telemetry

**Conceito:** instrumento de engenharia de pista. Dados primeiro, cada número com função, grade rigorosa. A interface é um painel de telemetria de kart profissional.

**Personalidade:** técnica, precisa, confiável.

**Paleta (HEX):**

| Papel | HEX | Uso |
|---|---|---|
| Ink 950 (fundo de painel) | `#0B1220` | Superfície principal |
| Ink 800 (superfície elevada) | `#1B2A3D` | Cartões e painéis |
| Ink 600 (borda) | `#3A4D66` | Divisórias |
| Texto 100 | `#E6EDF3` | Texto principal |
| Texto 400 | `#9AA9BA` | Rótulos e secundário |
| Acento de telemetria | `#FFC915` | Ação primária e recorde (único uso sólido) |
| Ganho | `#39D98A` | Melhor setor, ganho de tempo |
| Alerta | `#FF5A4E` | Volta inválida, erro |

Contrastes estimados (a validar com ferramenta antes de aplicar): texto 400 sobre ink 950 em torno de 7:1; acento sobre ink 950 em torno de 12:1; alerta sobre ink 950 em torno de 5,7:1. Todos acima de 4,5:1.

**Tipografia:** Barlow (display e rótulos, SIL OFL), IBM Plex Sans (corpo, OFL), IBM Plex Mono (números tabulares, OFL). Mínimo de 12 px em qualquer rótulo.

**Iconografia:** traço de 1,5 px, glifos de instrumento (velocímetro, cronômetro, bandeira, câmera), chevrons de 16 px.

**Componentes:** cartão de volta (atual, última, melhor) com delta colorido; minimapa com a silhueta do traçado; mostrador de velocidade com grade de 8 px; botão primário com contorno de acento e preenchimento só no estado de ação.

**Composição:** módulos de dados alinhados em eixos verticais comuns. Divisórias de 1 px. Grade de 8 px em todo o painel.

```
+-----------------------------+
| VOLTA ATUAL   00:37.809     |
| ÚLTIMA        00:38.120     |
| MELHOR        00:36.911  ▲  |   ← ganho em verde
|-----------------------------|
| Dia · Céu aberto            |
|                             |
|                  000 km/h   |
|                 [minimapa]  |
+-----------------------------+
```

**Motion:** contagem de largada em três estados com 1 s cada (ver GX-01). Valores que mudam com flash neutro de 150 ms, só quando há delta. Transições de tela em 200 ms.

**Proposta de HUD adaptativo por câmera:**
- Traseira próxima e ampla: HUD completo (cartões, velocidade, minimapa maior).
- Visão do piloto: só o mostrador do volante (velocidade e volta) e a dica de estado. Remove o HUD superior (GX-05).
- Pausa: cartões de volta e ações. Sem repetir o painel de garagem (UI-08).

**Proposta de garagem:** painel com o traçado em destaque (silhueta do traçado como assinatura gráfica), recordes e um gráfico simples de velocidade da última volta. O gráfico exige dados de volta que o jogo ainda não expõe ao menu; fica como fase posterior.

**Pontos fortes:**
- Já é cerca de 70% do que existe hoje: o cronômetro mono, a velocidade grande e os cartões de volta estão na direção.
- Resolve os problemas medidos (tamanho de texto, câmera, redundância) sem trocar a identidade.
- Baixo risco técnico: tokens e reorganização do HUD.
- Telemetria é um diferencial real para um jogo de kart com dados de volta.

**Pontos fracos:**
- Pode virar planilha se não tiver equilíbrio (ver Riscos).
- Menos emoção no menu se não houver composição com a cena.

**Riscos:**
- Excesso de dados. A Lei de Hick aumenta o tempo de decisão. Solução: no máximo cinco números visíveis por câmera.
- Monotonia visual. Solução: o kart e a cena são o conteúdo emocional; a interface é moldura.

**Complexidade de implementação:** baixa-média. Tokens (`FE-01`, `DS-01` a `DS-06`) e reorganização do HUD (`GX-05`).

---

## C. Premium Racing Experience

**Conceito:** cinematográfico e minimalista. A cena é a interface. O painel é mínimo, a tipografia é fina e o acabamento é de ouro fosco sobre noite.

**Personalidade:** sofisticada, contida, orientada à imersão.

**Paleta (HEX):**

| Papel | HEX |
|---|---|
| Noite (fundo) | `#07090C` |
| Papel quente (texto) | `#D9D4C7` |
| Ouro fosco (ação) | `#B08D57` |
| Aço (superfície) | `#2B3A4A` |
| Cinza (secundário) | `#5E6B78` |

**Tipografia:** display de peso fino para títulos (Cormorant Garamond, SIL OFL); sans de alta legibilidade para rótulos (Inter Tight, SIL OFL); mono só para o cronômetro.

**Iconografia:** mínima, apenas nas ações.

**Componentes:** painel flutuante translúcido com uma borda. Menos botões; as ações principais por teclado, com dica discreta.

**Composição:** kart em destaque com câmera fixa; painel na margem esquerda; texto mínimo.

```
+----------------------------------------------+
|                                              |
|  GARAGEM                                     |
|  Vale do Cedro                               |
|                                              |
|            [ kart em destaque ]              |
|                                              |
|  ENTRAR NA PISTA                             |
+----------------------------------------------+
```

**Motion:** entrada de câmera em 900 ms com ease-out, só na primeira entrada da sessão. Com `prefers-reduced-motion`, corte seco.

**Proposta de HUD:** mínimo. Velocidade e tempo sempre; o resto aparece por contexto (ao cruzar a linha, ao invalidar, ao bater recorde).

**Proposta de garagem:** cena inteira com painel retrátil.

**Pontos fortes:** imersão alta; separação clara entre cena e interface; melhor encaixe com a iluminação noturna já existente.

**Pontos fracos:** pouca informação visível para quem está aprendendo; o ouro pode virar ostentação; depende de qualidade do 3D, que tem lacunas (VIS-03).

**Riscos:**
- Exagero de ouro e de brilho. O briefing proíbe excesso de neon, gradientes e efeitos de luz. A direção C corre esse risco.
- Baixo contraste de texto sobre a cena, que muda de iluminação o tempo todo. Solução: painel com superfície opaca ou quase opaca.
- Esconder informação que a telemetria precisa.

**Complexidade de implementação:** alta (depende de câmera, cena e painel retrátil).

---

## D. Recomendação principal

**Direção principal: B — Racing Telemetry**, com dois empréstimos:
1. **De C:** regra de cena-primeiro na garagem e na pausa. O painel é menor e a cena ocupa mais espaço. Isso resolve a sensação de "menu sobre fundo" sem trocar a interface inteira.
2. **De A:** a tipografia de título em caixa alta condensada, mas só nas telas de recorde e de resultado. Nessas telas, o cronômetro final vira manchete de 40 px. Nas demais, Barlow em caixa normal.

**Por que B:**
- É a direção mais próxima do que já existe. A maior parte do trabalho é de organização e de tokens, não de invenção.
- Corrige os achados medidos: texto pequeno, câmera invisível, redundância, largada.
- Dá identidade técnica própria. Combina com a proposta de silhueta de traçado como assinatura gráfica: cada traçado vira um glifo único, gerado a partir dos pontos reais.
- Baixo risco técnico e boa relação entre esforço e impacto.

**Por que não A:** serif em jogo pesa na leitura em movimento, e a direção depende de fotografia que o projeto ainda não tem.

**Por que não C como principal:** o ganho de imersão depende de cena com qualidade uniforme, e hoje a cena tem lacunas de acabamento (VIS-03). Antes de investir em C, é preciso resolver o 3D.

## E. Assinatura gráfica proposta (para qualquer direção)

- **Símbolo:** manter o "///" como marca, desenhado uma vez em vetor (VIS-01).
- **Glifo de traçado:** cada um dos 24 traçados gera uma silhueta própria a partir de `points`. A miniatura da garagem e o minimapa usam o mesmo glifo. É um diferencial de dados, não decoração, e não exige novo asset.
- **Regra de acento:** um único amarelo, reservado a ação primária e recorde.

## F. Checklist para validar qualquer direção antes de aplicar

- [ ] Texto mínimo de 12 px em toda a interface.
- [ ] Contraste ≥ 4,5:1 medido com ferramenta, não estimado.
- [ ] Um único elemento de acento sólido por tela.
- [ ] Câmera ativa visível sem interação.
- [ ] Velocidade em no máximo um lugar fixo por câmera.
- [ ] Nenhum texto de terceiros no 3D.
- [ ] Estados Default, Hover, Active, Disabled, Loading, Empty, Error e Focus definidos para cada componente.
