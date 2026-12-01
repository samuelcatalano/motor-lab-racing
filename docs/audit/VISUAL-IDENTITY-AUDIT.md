# Identidade visual e direção de arte — Motor Lab Racing

Escopo: marca, paleta, tipografia, iconografia, coerência entre interface e mundo 3D.
Método: capturas reais no navegador (`evidence/`), leitura de `src/style.css`, `src/menu.css`, `index.html` e assets. Nenhum arquivo de produção foi alterado.

Legenda de confiança: **Alta** (observado no navegador ou no código), **Média** (inferido de evidência parcial), **Baixa** (hipótese a investigar).

---

## 1. Diagnóstico em uma frase

O jogo tem uma linguagem própria e reconhecível (painel navy, amarelo de pit-lane, mono de telemetria, garagem 3D como tela inicial). Ele ainda não parece um produto comercial porque essa linguagem é aplicada sem hierarquia: o amarelo serve a todos os papéis, a tipografia é pequena demais para o que comunica, e o ambiente 3D mistura níveis de acabamento diferentes.

## 2. O que a identidade já faz bem

- **Tema coerente de pit-lane.** A tela inicial é a garagem "PIT BOX 06" com o kart real como fundo (`evidence/01-tela-inicial.png`). Essa escolha dá um lugar e uma metáfora (box → pista) em vez de um menu genérico sobre fundo vazio. É o ativo mais forte da marca.
- **Paleta de três tons com contraste alto.** Navy de painel, creme de texto e amarelo de acento. Medi o contraste dos textos principais: 9,7:1 a 16,1:1, e o botão primário amarelo com texto escuro chega a 11,2:1 (medição aproximada pelo fundo opaco mais próximo). A cor não é o problema.
- **Estados de tela com a mesma voz.** Carregamento, pausa, erro e garagem usam o mesmo painel, o mesmo "///" e as mesmas letras (`evidence/00-carregamento-inicial.png`, `evidence/13-menu-pausa.png`, `evidence/19-erro-webgpu-indisponivel.png`). Isso é consistência real.
- **Ambiente noturno com chuva convincente.** Reflexos no asfalto molhado, faixas de chuva e iluminação fria de poste (`evidence/18-chuva-noite-gameplay.png`). É o momento mais "premium" capturado.

## 3. Achados

### VIS-01 — Marca sem arquivo de logotipo (P2, confiança Alta)
- **Onde:** cabeçalho de todas as telas (`index.html:23`).
- **Evidência:** o logotipo é texto HTML com `<i>` nas barras; não existe SVG em `public/assets/`. O "///" é um elemento decorativo, não uma marca vetorial.
- **Impacto:** a marca não pode ser reaproveitada em ícone de app, favicon, tela de carregamento externa ou material de divulgação sem reconstrução manual.
- **Recomendação:** criar um lockup vetorial (símbolo + wordmark) com três variações (horizontal, vertical, só símbolo) e usá-lo no cabeçalho. O símbolo "///" deve ser desenhado uma vez, com proporção e espessura fixas.
- **Critério de aceitação:** existe `logo.svg` versionado; o cabeçalho usa esse arquivo; o favicon usa o símbolo.

### VIS-02 — Amarelo usado em seis papéis diferentes (P2, confiança Alta)
- **Onde:** eyebrow "PIT BOX 06", botão primário "ENTRAR NA PISTA", dica "Cruze a linha para iniciar a volta", marcador de recorde no HUD, palavra "RACING" do logotipo, controles de volume e borda do botão ativo.
- **Evidência:** `evidence/01-tela-inicial.png`, `evidence/08-gameplay-camera-traseira.png`, `evidence/14-menu-audio.png`. A cor de acento `#ffd433` aparece 12 vezes em `style.css`/`menu.css`.
- **Impacto:** quando tudo é amarelo, nada é prioridade. O olhar não encontra a ação principal. O princípio de design violado é o de hierarquia por contraste (Gestalt de figura–fundo).
- **Recomendação:** reservar o amarelo para **uma** função: ação primária e estado "ativo/recorde". Eyebrows, rótulos de seção e dicas passam para creme com opacidade reduzida. A palavra "RACING" passa para creme na marca principal e o amarelo fica só no símbolo.
- **Critério de aceitação:** em qualquer tela existe no máximo um elemento amarelo sólido de ação; a dica de volta usa contorno, não preenchimento.

### VIS-03 — Ambiente 3D com níveis de acabamento diferentes (P2, confiança Média)
- **Onde:** garagem e pista.
- **Evidência:** o kart e o piloto têm materiais PBR com clearcoat (`garage-kart.glb` usa `KHR_materials_clearcoat`). Já as caixas de bateria, o macaco hidráulico, o banco e os carrinhos de ferramenta são prismas de cor sólida com sombreamento plano (`evidence/01-tela-inicial.png`). As árvores da pista são cartões de folhagem simples (`evidence/08-gameplay-camera-traseira.png`).
- **Impacto:** o olhar percebe o contraste entre o kart detalhado e o cenário "de maquete". Isso quebra a leitura de um produto premium.
- **Causa provável:** Modelagem e Asset 3D (não é problema de frontend). Hipótese a confirmar abrindo os GLBs de props.
- **Recomendação:** definir um nível de detalhe por classe de objeto (hero, cenário próximo, cenário distante). Props próximos ao kart recebem materiais PBR iguais aos do kart; cenário distante aceita simplificação.
- **Critério de aceitação:** nenhum prop visível a menos de 10 m usa sombreamento plano sem textura.

### VIS-04 — Textos de marketing/placeholder e possível nome real no 3D (P1; parcialmente resolvido na Fase 0: "motorlab.com.br" é marca do titular, autorizada pelo irmão; "CONTACT US" e o nome no macacão seguem abertos)
- **Evidência:**
  - Nariz do kart com "motorlab.com.br" (`evidence/01-tela-inicial.png`).
  - Carenagem com "CONTACT US" em azul (`evidence/12-camera-piloto.png`).
  - Macacão do piloto com nome e sobrenome impressos nas costas (legível no recorte de `evidence/08`; não reproduzido aqui) (`evidence/08-gameplay-camera-traseira.png`, `evidence/18-chuva-noite-gameplay.png`).
  - Decalque ilegível no encosto do banco (`evidence/08-gameplay-camera-traseira.png`).
- **Impacto:** texto de placeholder de um fornecedor 3D vai para o produto final. Um nome de pessoa real no macacão pode ser direito de imagem ou erro de atribuição. Um decalque de marca de terceiros pode ser problema de licença.
- **Causa provável:** Asset 3D (textura do modelo de origem). Não é correção de frontend. Há também um identificador de nó de rig em `src/kart-view.js` que contém um sobrenome; o nome, portanto, pode vir do arquivo de origem. Confirmar autoria e atribuição antes de qualquer decisão.
- **Recomendação:** rastrear a origem de cada texto nas texturas (`go-kart/references/DIRECAO-DE-ARTE.md` já cita as fontes). Substituir por marca própria ou remover. Decalques de terceiros precisam de licença documentada ou são removidos.
- **Critério de aceitação:** nenhum texto no 3D sem origem documentada; nenhuma marca de terceiros sem licença registrada.

### VIS-05 — Nomes de circuitos com nomes de pilotos e equipes de F1 (resolvido na Fase 0: nomes mantidos por decisão do titular)
- **Evidência:** `src/kartodromo-tracks.js` e `evidence/02-seletor-circuitos.png`. Os 23 traçados do kartódromo levam nomes como Rosberg, Sainz, Vettel, Hamilton, Leclerc, Norris, Alonso, Perez, Alfa Romeo, Aston Martin e Lamborghini. As grafias "Vestappen" e "Russel" são as que o próprio site do kartódromo publica (conferido na página de traçados, nos textos alternativos das imagens: "VESTAPPEN" e "RUSSEL"). Não há erro em relação à fonte. Os IDs (`kno-vestappen`, `kno-russel`) herdam o erro.
- **Impacto:** em produto comercial, nomes de pilotos e equipes reais em um produto de terceiros têm risco de direito de imagem e de marca. Os erros de grafia afetam a percepção de qualidade.
- **Nota de contexto:** os nomes vêm do próprio site do kartódromo de Nova Odessa (`source` em cada entrada). A decisão de manter os nomes é do produto e da parceria; o problema técnico é a grafia e a ausência de tratamento de direitos.
- **Recomendação:** (1) corrigir as duas grafias no dado e no ID de forma coordenada; (2) confirmar com o kartódromo e com o responsável jurídico se os nomes podem aparecer no produto; (3) se não puderem, trocar por nomes próprios (ex.: traçados numerados ou nomeados por região).
- **Critério de aceitação:** nenhuma grafia errada nos dados; decisão jurídica registrada antes de qualquer lançamento.

### VIS-06 — Eyebrows e rótulos em caixa-alta com tracking (P3, confiança Alta)
- **Evidência:** "PIT BOX 06", "SELECIONAR TRAÇADO", "CLIMA", "PERÍODO", "CONTROLES", "RECORDE PESSOAL", "VOLTA ATUAL" — todos em caixa-alta, espaçados e em mono (`evidence/01-tela-inicial.png`).
- **Impacto:** é o padrão de template mais reconhecível de interface gerada. Cansa quando repetido em toda tela.
- **Recomendação:** manter caixa-alta só em rótulos de HUD (dados que o jogador lê em movimento). Rótulos de formulário e de seção passam para caixa normal, com peso 600.
- **Critério de aceitação:** no máximo dois níveis de rótulo em caixa-alta por tela.

### VIS-07 — Iconografia feita de caracteres (P3, confiança Alta)
- **Evidência:** "↗" na ação primária, "⌄" no seletor de áudio, setas "↑ ↓ ← →" nas teclas. Não existe conjunto de ícones SVG.
- **Impacto:** os caracteres têm tamanho e peso que dependem da fonte do sistema, o que muda entre macOS, Windows e Linux.
- **Recomendação:** conjunto SVG de 16/20/24 px com grade única para seta, chevron, som, câmera e pausa.
- **Critério de aceitação:** nenhum símbolo de interface é caractere Unicode.

### VIS-08 — Título do documento sem marca de versão e idioma consistente (P3, confiança Alta)
- **Evidência:** `<title>Motor Lab Racing · Contra o relógio</title>` (`index.html:15`). O título em português é coerente. Não há descrição de produto para compartilhamento (`og:` tags).
- **Recomendação:** adicionar descrição e imagem de compartilhamento usando a cena da garagem.

## 4. Coerência entre interface, marca e mundo 3D

| Eixo | Situação observada | Avaliação |
|---|---|---|
| Cor | Navy + creme + amarelo em HUD, garagem, pausa e erro | Coerente |
| Tipo | Display condensado pesado, Avenir no corpo, SF Mono nos rótulos | Três vozes; mono domina a leitura |
| Forma | Cantos de 2–8 px, pílulas de 999 px, botões retangulares | Sem sistema (ver DS-03) |
| Iluminação | Dia limpo, noite com chuva | Convincente à noite |
| Acabamento 3D | Kart premium vs. props de maquete | Desalinhado (VIS-03) |
| Conteúdo | Nomes de pilotos reais, textos de fornecedor | Risco (VIS-04, VIS-05) |

## 5. O que parece genérico, amador ou de template

- Eyebrows em caixa-alta com mono (VIS-06).
- Cartões de folhagem nas árvores e prismas nos props (VIS-03).
- Símbolo "///" como única marca gráfica (VIS-01).
- Botão primário de largura total com seta à direita e pílula "PRONTO" (`evidence/01-tela-inicial.png`). É o padrão de CTA de landing page, não de jogo.

## 6. O que eliminar, redesenhar e preservar

- **Eliminar:** textos de fornecedor no 3D (VIS-04); a pílula "PRONTO" duplicada no CTA (ela repete o que o botão já diz); o brilho amarelo nas bordas de botões inativos.
- **Redesenhar:** o sistema de rótulos (VIS-06); os props de cenário (VIS-03); o logotipo (VIS-01).
- **Preservar:** o tema de garagem como tela inicial; o navy de painel; a voz das mensagens de estado; a iluminação noturna com chuva; o cronômetro em mono com dígitos tabulares.

## 7. Direção criativa recomendada (resumo)

A direção principal proposta é **Racing Telemetry**, com a restrição de um único acento e a moldura editorial da marca. Detalhes, paleta em HEX e comparação das três hipóteses estão em `CREATIVE-DIRECTION.md`.

## 8. Limitações desta seção

- Não avaliei animações de transição entre telas. Não consegui capturar o efeito de entrada da garagem (`evidence/00-carregamento-inicial.png` mostra o estado final de carregamento).
- O estudo visual da direção B foi feito em HTML e CSS (`studies/direcao-b-telemetria.html`). Não usei o pipeline PNG do canvas-design, que depende de Pillow (ver `CREATIVE-DIRECTION.md`).
- Não verifiquei a origem dos textos do 3D nas texturas. VIS-03 e VIS-04 são de confiança média quanto à causa.
