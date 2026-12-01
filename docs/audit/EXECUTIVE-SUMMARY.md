# Motor Lab Racing — resumo executivo da auditoria

**Nota geral: 5,0 / 10** (média de 20 categorias avaliadas; detalhes em `AUDIT-SCORECARD.md`).

**Leitura:** o projeto tem base técnica e uma identidade inicial acima da média para um jogo web. Ainda não parece um produto comercial premium por três motivos: texto pequeno demais para o que comunica, falta de largada e de feedback claro de câmera, e conteúdo do 3D que não pode ir a público (nomes, textos de fornecedor, possível marca de terceiros).

---

## Como ler esta auditoria

| Documento | Conteúdo |
|---|---|
| `VISUAL-IDENTITY-AUDIT.md` | Marca, paleta, tipografia, direção de arte e conteúdo 3D (IDs `VIS-`) |
| `UI-UX-AUDIT.md` | Componentes, jornada, estados, garagem, pausa, erro (IDs `UI-`, `UX-`) |
| `DESIGN-SYSTEM-AUDIT.md` | Tokens, escalas, medições de CSS e proposta (IDs `DS-`) |
| `FRONTEND-ARCHITECTURE-AUDIT.md` | Módulos, listeners, persistência, testes, Mermaid (IDs `FE-`) |
| `GAME-EXPERIENCE-AUDIT.md` | HUD, pilotagem, câmeras, largada, mundo 3D (IDs `GX-`) |
| `PERFORMANCE-AUDIT.md` | Cadência medida, peso de assets, hipóteses (IDs `PERF-`) |
| `CREATIVE-DIRECTION.md` | Três direções, paletas em HEX, recomendação |
| `IMPLEMENTATION-ROADMAP.md` | Fases 0 a 6, dependências e critérios de aceitação |
| `AUDIT-SCORECARD.md` | Notas por categoria com evidência |
| `evidence/` | Capturas numeradas (`00` a `24`) e o estudo `estudo-direcao-b.png`, citados nos documentos |
| `studies/` | Estudo visual da direção B em HTML e CSS (`direcao-b-telemetria.html`) |

Os IDs são únicos e referenciados entre documentos. Prioridades: **P0** crítico, **P1** alto, **P2** médio, **P3** baixo, **P4** inovação.

---

## Como cada skill moldou as conclusões

| Skill | Como orientou a análise | Achados que produziu |
|---|---|---|
| `ui-ux-pro-max` | Prioridades (acessibilidade → toque → performance → layout → tipografia → animação → estilo) ordenaram a análise. A tabela de "common rules" guiou a checagem de ícones, cursor, estados e contraste. A pasta `scripts/` com `search.py` não existe nesta máquina; usei a tabela como checklist. | UI-01 (tamanho de texto), UI-05 (alvo de 44 px), VIS-07 (ícones feitos de caracteres), VIS-06 |
| `frontend-design` | Teste de "marcas de template": eyebrows em caixa-alta, uso de um só acento, sinais de interface genérica. Plano de paleta, tipo e layout antes de propor. | VIS-06, VIS-02 (um acento por tela), três direções em `CREATIVE-DIRECTION.md` |
| `product-frontend-design` | Teste de cinco segundos no hero e no CTA: o que é, para quem, por que, qual o próximo passo. Checagem de jargão e de CTA único. | UX-02 (subtítulo não diz o produto), UX-03 (CTA redundante), UX-14 |
| `ui-ux-design-system` (diretriz do usuário, instalada como `ui-ux-design-system:ui-ux-design-system`) | Alvo de 44 px, grade de 8 px, estados (Default, Hover, Active, Disabled, Loading, Empty, Error, Focus), sombras em níveis, `#000` proibido, movimento de 200 a 300 ms. | DS-03, DS-04, DS-06, UI-05, matriz de estados em `UI-UX-AUDIT.md` §4 |
| `canvas-design` | Estudo visual de direção. O pipeline PNG depende de Pillow, que não está instalado. | Estudo em HTML e CSS da direção B (`studies/direcao-b-telemetria.html`). Direções A e C ficaram em texto. |
| `browser-harness` | Único canal de navegação e medição: capturas, DOM, cadência de quadros, teste de Tab e leitura de recursos carregados. | Todas as evidências, PERF-01 a PERF-04, medição de fonte (UI-02), foco medido (UI-UX §4) |

A skill `anthropic-skills:ui-ux-design-system` citada no briefing aparece nesta máquina como `ui-ux-design-system:ui-ux-design-system`. O conteúdo carregado foi a diretriz de design do usuário, não uma skill de catálogo.

## Estado da auditoria

- **Verificado no navegador:** tela inicial, carregamento, garagem, seletores de traçado, clima e período, início de sessão, aceleração, cronômetro, invalidação de volta, três câmeras, pausa, menu de áudio, reposicionamento, retorno à garagem, configuração chuva/noite, cena noturna com chuva, erro de WebGPU, recorde pessoal (semeado no armazenamento local), contraste de texto, tamanho de texto, cadência de quadros em quatro situações (inclui final da tarde com céu aberto), nova sessão, foco por Tab em oito controles e leitura dos GLBs carregados pelo navegador.
- **Verificado por código:** regras de volta, persistência, listeners, `dispose`, dados de traçado, suíte de testes.
- **Não verificado:** conclusão de volta completa (há evidência indireta: um recorde real de 25,53 s gravado para o Vale do Cedro), celebração de recorde, largada (não existe), pilotagem em curva, velocidade acima de 64 km/h, hover e foco na garagem, transições entre telas, som, cadência em dia com céu aberto, mobile e tela de paisagem (fora do escopo desta etapa).

---

## As dez perguntas finais

### 1. O que mais impede o Motor Lab Racing de parecer um jogo comercial premium?
Três coisas, nesta ordem: (a) texto de 8,8 a 11 px em quase toda a interface (UI-01); (b) ausência de contagem de largada e de feedback claro de câmera (GX-01, GX-02); (c) conteúdo do 3D que não pode ir a público, com textos de fornecedor, nome impresso de possível pessoa real e nomes de pilotos e equipes reais nos circuitos (VIS-04, VIS-05).

### 2. Quais são seus dez maiores problemas atuais?
1. **VIS-05 (P1):** nomes de pilotos e equipes reais nos traçados, com grafias erradas ("Vestappen", "Russel").
2. **VIS-04 (P1):** textos de fornecedor e nome no 3D ("motorlab.com.br", "CONTACT US", nome e sobrenome impressos no macacão).
3. **UI-01 (P1):** 39 de 49 textos visíveis abaixo de 12 px na garagem.
4. **GX-01 (P1):** sem contagem de largada.
5. **GX-02 / UI-07 (P1):** câmera ativa invisível.
6. **UI-03 / UI-04 (P1):** estado de erro de WebGPU com controles inativos e sem orientação.
7. **UX-16 (P2):** trocar de traçado recarrega a página inteira, com nova inicialização do WebGPU e nova leitura dos GLBs.
8. **FE-03 (P1):** suíte com 2 de 35 testes falhando e sem `npm test`.
9. **DS-01 / DS-02 (P1):** 148 cores e 47 tamanhos de fonte sem tokens nem escala.
10. **PERF-01 (P1):** cerca de 43 MB no primeiro acesso (dois GLBs de 21,6 MB, sem compressão de malha nem textura).

### 3. Quais são as dez melhorias de maior impacto visual?
1. Piso de 12 px para todo texto (UI-01).
2. Regra de um acento sólido por tela, sem amarelo em seis papéis (VIS-02).
3. Contagem de largada em três estados, cronômetro começa no verde (GX-01).
4. Nome do modo de câmera visível no botão (UI-07).
5. Fonte de rótulo multiplataforma no lugar de SF Mono (UI-02).
6. Logotipo vetorial (VIS-01).
7. Mostrador único de velocidade no cockpit (GX-05).
8. Minimapa maior com linha de chegada em acento (GX-04).
9. Estado de erro sem controles inativos e com orientação (UI-03, UI-04).
10. Props de cenário com nível de detalhe por distância (VIS-03).

### 4. Quais elementos deveriam ser completamente redesenhados?
- **Seletor de traçado:** lista plana de 24 itens sem agrupamento nem busca (UX-10).
- **Estado de erro de WebGPU:** hoje é o painel da garagem com controles inativos (UI-03).
- **Sistema de rótulos:** caixa-alta mono em toda parte (VIS-06).
- **Logotipo:** texto HTML sem arquivo vetorial (VIS-01).
- **Props de cenário:** caixas, macaco, bancos e carrinhos de maquete (VIS-03).

### 5. Quais elementos deveriam ser removidos?
- Pílula "PRONTO" dentro do botão de entrada (UX-03).
- Frase "Grid pronto. Você já pode largar." (UX-14).
- Painel de garagem duplicado na pausa (UX-08, UI-08).
- Textos de fornecedor e nome impresso no 3D (VIS-04), e decalques de terceiros sem licença.
- Mostrador de velocidade repetido na visão do piloto, mantendo um só (GX-05).
- Eyebrows de template em caixa-alta fora de HUD (VIS-06).
- Nomes de pilotos reais nos traçados, se a decisão jurídica for negativa (VIS-05).

### 6. Quais elementos deveriam ser preservados?
- A garagem como tela inicial, com o kart real como cenário. É a decisão mais forte do projeto.
- O navy de painel e o creme de texto, com contraste alto.
- O cronômetro em mono de dígitos tabulares.
- As mensagens de estado com instrução de recuperação ("Volta inválida · passe pela linha para tentar de novo").
- O estado vazio "SEM VOLTA REGISTRADA".
- O carregamento com progresso real em megabytes e lâmpadas por etapa.
- A noite com chuva e reflexos (`evidence/18`).
- A pausa que congela o cronômetro.
- O kart com materiais PBR e clearcoat.

### 7. Quais decisões arquiteturais limitam a evolução do produto?
1. **`main.js` como God module** (667 linhas): UI, loop, carregamento, persistência e composição no mesmo arquivo (FE-01).
2. **Listeners e `resize` sem remoção:** hoje não acumulam, porque trocar de traçado recarrega a página. Viram risco se a troca passar a ser feita sem recarga (FE-02, P3).
3. **Dados de traçado misturados com coordenadas e URLs** (FE-05). Corrigir um nome exige editar 621 linhas.
4. **Três convenções de persistência** (`mlr.`, `motor-lab:best:`, chave de áudio) sem módulo central (FE-04).
5. **Tokens de estilo subutilizados:** 25 variáveis para 198 cores (DS-01).
6. **WebGPU obrigatório, sem fallback:** é uma decisão de produto e restringe o público. Não recomendo mudar agora, mas precisa ser decisão consciente (README, `webgpu-renderer.js`).

### 8. Qual identidade visual deveria ser adotada?
**Racing Telemetry** como direção principal, com dois empréstimos: a regra de cena-primeiro da direção C na garagem e na pausa, e a tipografia de manchete condensada da direção A nas telas de recorde e resultado. Paleta de base: `#0B1220`, `#1B2A3D`, `#E6EDF3`, `#9AA9BA`, acento `#FFC915`, ganho `#39D98A`, alerta `#FF5A4E`. Detalhes e justificativa em `CREATIVE-DIRECTION.md` §D.

### 9. O que poderia tornar o Motor Lab Racing verdadeiramente único?
Uma assinatura que nasce dos dados: **cada traçado vira um glifo próprio** gerado a partir dos pontos reais, usado na garagem e no minimapa. Combinado com **HUD que muda por câmera** e **delta por setor** usando os checkpoints que o jogo já tem, o produto tem identidade técnica e uma leitura que nenhum menu genérico oferece (`CREATIVE-DIRECTION.md` §E, `IMPLEMENTATION-ROADMAP.md` Fase 6).

### 10. Se você fosse contratado como Creative Director e Lead Frontend Architect, qual seria sua primeira semana?
- **Dia 1:** reunião com jurídico e com o kartódromo para decidir os nomes dos traçados (VIS-05). Em paralelo, corrigir `dispose` do `createWorld` e criar `npm test` (FE-02, FE-03).
- **Dia 2:** estado de erro de WebGPU sem controles inativos e com orientação (UI-03, UI-04). Piso de 12 px em toda a interface (UI-01).
- **Dia 3:** nome da câmera visível (UI-07). Remover a pílula "PRONTO" e a frase redundante (UX-03, UX-14). Corrigir as duas grafias erradas.
- **Dia 4:** pedido ao time de 3D para rastrear os textos de terceiros nas texturas (VIS-04) e revisar o rig das luvas (GX-08). Medir compressão de GLB com um arquivo de teste, sem substituir o original (PERF-01).
- **Dia 5:** medir a cadência em um notebook de GPU integrada, 1080p e 60 Hz (lacuna de PERF). Revisar as capturas com o checklist da direção. Apresentar o roadmap com as fases 0 e 1 datadas.

---

## Decisões tomadas e status (Fase 0)

- **Nomes dos traçados:** mantidos, como o kartódromo publica. As grafias conferem com o site oficial.
- **Marca Motor Lab:** autorizada pelo titular da marca (irmão). "CONTACT US" e o nome no macacão seguem abertos.
- **Direção principal:** Racing Telemetry aprovada, com os dois empréstimos.
- **Feito:** estado de erro de WebGPU corrigido e verificado; `npm test` criado (33 passam, 2 `todo` com causa).

Pedidos originais, para registro:

1. **Nomes de circuitos com nomes reais de pilotos e equipes** (VIS-05): decisão jurídica e de parceria.
2. **Nome impresso no macacão** (VIS-04): confirmar se é atribuição autorizada ou placeholder.
3. **Direção principal** (CREATIVE-DIRECTION §D): aprovar Racing Telemetry com os dois empréstimos.
4. **WebGPU obrigatório** (restrição de público): manter conscientemente.

---

## Estado do repositório

- **Nenhum arquivo de produção foi alterado.** `git status` mostra apenas `docs/audit/` como novo.
- **`src/world.js` tem uma alteração não commitada que já existia antes desta auditoria.** Ela pertence ao seu trabalho. Registrei o hash do diff no início (`41b6a0564575`) e ele não mudou ao final. Não commitei nem alterei.
- Nenhum commit, nenhum push.
- Uma ação no seu computador: executei `browser-harness mac-approve` uma vez, para liberar o controle remoto do Chrome. Foi o passo documentado da própria ferramenta.

## Comparação com a auditoria anterior

Existe um relatório de 2026-11-28 em `.impeccable/audit/`. Tratei suas afirmações como hipóteses. Duas delas mudaram: o teste de cockpit passa agora, e a falha de áudio é nova. A falha de pegada das luvas continua. A nota de 12/20 daquele relatório não é comparável com a de 5,0 desta auditoria, porque as escalas e categorias são diferentes.

## Limitações

- Uma máquina (macOS, Apple Silicon, Chrome 158, display de 120 Hz). Nenhum hardware de faixa média.
- Pilotagem não controlada: não completei volta, não testei curvas, não atingi velocidade alta.
- Áudio não ouvido.
- Mobile e tela de paisagem não testados (fora do escopo desta etapa).
- O estudo visual da direção B foi feito em HTML e CSS e renderizado no navegador (`evidence/estudo-direcao-b.png`). Não usei o pipeline PNG do canvas-design, que depende de Pillow. As direções A e C estão só em texto.
- As ferramentas de skill `ui-ux-pro-max` e seus scripts de busca não estão nesta máquina. Usei a tabela de prioridades da própria skill como checklist. A skill que o briefing chama de `anthropic-skills:ui-ux-design-system` está instalada como `ui-ux-design-system:ui-ux-design-system`.
