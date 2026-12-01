# Performance e experiência WebGPU

Escopo: cadência de quadros, bloqueio da thread principal, carregamento de assets, peso de recursos, comportamento em chuva, noite, tarde e câmeras, e o que não foi possível medir.

Regras desta seção:
- **Medido**: número obtido no navegador nesta rodada.
- **Código**: lido no fonte, não executado em produção.
- **Hipótese**: não medi; é uma suposição a investigar.
- Tamanhos de arquivo em **MB decimal** (bytes ÷ 10⁶). O carregador do jogo mostra **MiB** (bytes ÷ 2²⁰). Os dois valores são diferentes: 21,6 MB = 20,6 MiB.

---

## 1. Diagnóstico

Na máquina de teste (Apple Silicon com Metal 3, Chrome 158, display de 120 Hz), o jogo manteve **120 fps** com **p99 entre 9,4 e 10,3 ms** e **zero tarefas longas** em todas as quatro situações medidas. Nenhuma das medições mostrou gargalo de cadência.

O problema de performance está no **carregamento**. Na sessão de teste em desenvolvimento, o navegador baixou **dois GLBs de 21,6 MB cada**, sem compressão de malha nem de textura: o kart de corrida (`__mixamo-kart.glb`) e o kart da garagem (`garage-kart.glb`). Isso dá cerca de **43 MB** no primeiro acesso sem cache. O carregador mostra "20,6 MB" porque usa MiB, o que esconde o segundo arquivo do progresso.

A medição de cadência não prova folga de desempenho. Com display de 120 Hz, o navegador limita a cadência ao refresh. Para saber a folga real, é preciso medir em hardware de faixa média e em display de 60 Hz.

## 2. Ambiente de medição

| Item | Valor |
|---|---|
| Máquina | macOS 25.6.0, Apple Silicon (adaptador `apple` / `metal-3`) |
| Navegador | Chrome 158, controlado via `browser-harness` |
| Display | 120 Hz (cadência de rAF saturou em 120 fps) |
| Servidor | `vite` em `localhost:5173` (desenvolvimento) |
| Método | `requestAnimationFrame` por 8 s + `PerformanceObserver('longtask')` |
| Limitações | Não mede tempo de GPU. Não mede memória. Não mede latência de entrada. |

**Aviso de método:** a primeira tentativa de medição foi feita com a aba oculta. Nessa condição o navegador limita quadros e pausa o jogo, e o resultado não serve. Todos os números abaixo vêm de aba visível. Em uma das medições a janela não tinha foco do sistema (`hasFocus = false`), mas a aba estava visível; a cadência ficou igual.

## 3. Cadência de quadros (medido)

| Situação | Quadros | Média | p50 | p95 | p99 | Máx | Tarefas longas |
|---|---|---|---|---|---|---|---|
| Noite com chuva, câmera traseira próxima, parado | 958 | 8,3 ms (120 fps) | 8,3 ms | 9,9 ms | 10,3 ms | 10,4 ms | 0 |
| Noite com chuva, câmera traseira próxima, acelerando (W mantido) | 957 | 8,3 ms (119,9 fps) | 8,3 ms | 10,0 ms | 10,3 ms | 16,7 ms | 0 |
| Noite com chuva, visão do piloto, parado | 958 | 8,3 ms (120 fps) | 8,3 ms | 10,0 ms | 10,3 ms | 10,4 ms | 0 |
| Final da tarde, céu aberto, Rosberg, câmera traseira próxima, parado | 958 | 8,3 ms (120 fps) | 8,3 ms | 9,3 ms | 9,4 ms | 9,4 ms | 0 |

**Leitura:**
- A cadência é estável: a diferença entre p50 e p99 é de 1 a 2 ms, o que indica bom *frame pacing*. Para pilotagem, isso importa mais que a média.
- Houve um quadro de 16,7 ms durante a aceleração noturna. Em 957 quadros é uma exceção. Não reproduzi a causa.
- A medição de final da tarde com céu aberto cobre a condição "céu limpo" que faltava. **Não medi "Dia" com céu aberto** com este método.

## 4. Carregamento e peso de assets

### 4.1 Arquivos (medido em disco)

| Arquivo | Tamanho (MB) | Extensões | Imagens | Malhas | Carregado na sessão de teste? |
|---|---|---|---|---|---|
| `dist/assets/kart/mixamo-kart.glb` | 21,61 | `KHR_materials_clearcoat`, `KHR_materials_specular` | 16 | 17 | Produção (ver 4.2) |
| `public/assets/kart/garage-kart.glb` (e `dist/`) | 21,56 | idem | 15 | 20 | **Sim** (garagem) |
| `public/assets/kart/kart-body.glb` (e `dist/`) | 6,74 | idem | 19 | 79 | **Não** no fluxo observado |
| `public/` total | 34 (MB decimal, aproximado) | — | — | — | — |
| `dist/` total | 55 (MB decimal, aproximado) | — | — | — | — |

Nenhum dos três GLBs usa compressão de malha (Draco ou Meshopt) nem de textura (KTX2). Só as extensões de material aparecem.

### 4.2 Qual kart é carregado (medido e lido)

- **Medido, em desenvolvimento** (`localhost`): o navegador requisitou `localhost:5173/__mixamo-kart.glb` (21,6 MB transferidos) e `kart/garage-kart.glb` (transferência zero, servido do cache; 21,6 MB decodificados). O `kart-body.glb` não aparece nas requisições dessa sessão.
- **Código** (`src/kart-view.js:153–156`): `loadMixamoKart` usa `__mixamo-kart.glb` quando o host é `localhost`, `127.0.0.1` ou `[::1]`, e `assets/kart/mixamo-kart.glb` nos demais. Ou seja, o kart Racer do Mixamo é o kart de corrida padrão, não uma opção de prévia.
- **Código** (`src/kart-view.js:213`): o kart da garagem sempre carrega `garage-kart.glb`.
- **Código** (`src/kart-view.js:243`): `kart-body.glb` é carregado em algum caminho que não apareceu no fluxo observado. Não identifiquei a condição; provavelmente um fallback. Não confirmado.
- **Não medido em produção**: não executei o build servido em um host de produção. A afirmação sobre produção vem da leitura do código.

### 4.3 Medições de carregamento

- **Medido:** a tela de carregamento mostra "Baixando kart e piloto · 18.0 / 20.6 MB" (`evidence/00-carregamento-inicial.png`). Esse 20,6 é MiB do `__mixamo-kart.glb`. O `garage-kart.glb` não aparece no progresso.
- **Medido:** as lâmpadas de carregamento avançam em três etapas (WebGPU, kart e piloto, pista).
- **Não medido:** tempo até a primeira tela jogável em conexão lenta.

### 4.4 Achados

#### PERF-01 — Dois GLBs de 21,6 MB sem compressão no primeiro acesso (P1, confiança Alta)
- **Medido na Fase 1 (sem aplicar):** Draco e Meshopt reduzem os arquivos em cerca de 20% (kart da garagem: 21,56 → 16,88 MB com Draco; Mixamo: 21,61 → 17,08 MB com Draco). Texturas são 76–77% dos bytes. Compressão de malha sozinha não atende ao critério de 15 MB; é preciso tratar texturas, com aprovação visual.
- **Evidência:** medição de transferência (4.2) e extensões (4.1). Os dois arquivos somam 43 MB decimal no primeiro acesso sem cache.
- **Impacto:** em rede de 50 Mbps, 43 MB levam cerca de 7 s só de transferência; em 10 Mbps, cerca de 34 s. São contas aritméticas, não medições.
- **Recomendação:** (1) medir o ganho antes de aplicar: converter `garage-kart.glb` e `__mixamo-kart.glb` com Draco ou Meshopt e comparar; (2) avaliar KTX2 para texturas, só se o ganho justificar; (3) comparar o resultado visual lado a lado antes de substituir, porque a fidelidade do kart é um ativo.
- **Critério de aceitação:** primeiro acesso com menos de 15 MB decimal no total, com comparação visual aprovada por captura.

#### PERF-02 — Progresso do carregamento mostra só um dos dois arquivos, em MiB (P2, confiança Alta)
- **Evidência:** a tela mostra "20,6 MB" enquanto o arquivo do Racer tem 21,61 MB decimal (= 20,6 MiB). O `garage-kart.glb` não entra no progresso.
- **Impacto:** o jogador vê um total menor que o real e uma barra que pode chegar a 100% antes do fim do download da garagem.
- **Recomendação:** mostrar a soma dos arquivos em MB decimal, ou em MiB com a unidade explícita, e incluir todos os GLBs no mesmo progresso.
- **Critério de aceitação:** a soma exibida bate com a soma das transferências medidas, com tolerância de 1%.

#### PERF-03 — Mixamo é o kart padrão, não um arquivo opcional (correção de achado anterior, confiança Alta)
- **Evidência:** `loadMixamoKart` roda no fluxo padrão e buscou o arquivo na sessão de teste (4.2). A auditoria anterior e a primeira versão deste documento diziam que o arquivo era opcional. Isso estava errado.
- **Consequência:** `mixamo-kart.glb` precisa estar no build e é um custo de download real, não um resíduo. A decisão sobre ele é de PERF-01.

#### PERF-04 — Atualização de HUD a cada quadro (P3, hipótese)
- **Evidência:** velocidade e cronômetro são escritos no DOM a cada quadro (`src/main.js:572–575`). `setText` evita escrita quando o texto não muda (`src/main.js:191–193`), mas velocidade e tempo mudam quase sempre, então a guarda não elimina a escrita.
- **Impacto estimado:** duas escritas de texto por quadro a 120 Hz. Não medi custo de layout nem de pintura.
- **Recomendação:** limitar a atualização do HUD a 30 Hz e manter a cena a 120 Hz, só depois de medir reflow com a ferramenta de performance.

## 5. Condições (medido em parte)

| Condição | Medido | Resultado (p50 / p99) |
|---|---|---|
| Noite com chuva, câmera traseira próxima | Sim | 8,3 / 10,3 ms |
| Noite com chuva, visão do piloto | Sim | 8,3 / 10,3 ms |
| Noite com chuva, aceleração | Sim | 8,3 / 10,3 ms (máx 16,7 ms) |
| Final da tarde, céu aberto, Rosberg | Sim | 8,3 / 9,4 ms |
| Dia com céu aberto | **Não** | Sem amostra com o mesmo método |
| Câmera traseira ampla | **Não** | Sem amostra com o mesmo método |
| Pista molhada em dia | **Não** | — |

**Leitura:** as condições mais pesadas visualmente (chuva e noite com reflexos) e a condição de céu limpo tiveram a mesma cadência. Isso sugere que o custo visual não é o gargalo nesta máquina. Não é prova para hardware menor.

## 6. Hipóteses não medidas

| Tema | Status | Como medir |
|---|---|---|
| Tempo de GPU por quadro | Hipótese | Timestamp queries do WebGPU ou captura de GPU |
| Shader compilation stutter | Hipótese | Medir o primeiro quadro após trocar clima e horário |
| Consumo de memória | Não medido | Heap do JS e memória de GPU, em sessões de 10 minutos |
| Latência de entrada | Não medido | Tempo entre tecla e mudança de velocidade no HUD |
| Custo de trocar traçado | Não medido | Trocar traçado recarrega a página (ver UX-16 em `UI-UX-AUDIT.md`); medir tempo até a primeira cadência estável |
| Garbage collection | Não medido | Perfil de alocação durante corrida |
| Desempenho em hardware de faixa média | Não medido | Notebook com GPU integrada, 1080p, 60 Hz |

## 7. O que não recomendo agora

- **Reduzir qualidade visual sem evidência.** A cadência medida não justifica reduzir sombras, reflexos ou chuva.
- **Otimizações de código sem perfil.** Não há gargalo de CPU nas medições; otimizar sem perfil seria chute.
- **Trocar o renderer.** WebGPU está funcionando e é requisito do produto.

## 8. Prioridades

1. **PERF-01**: medir a compressão dos dois GLBs e aplicar se o resultado visual for aprovado. É o maior ganho para o primeiro acesso.
2. **PERF-02**: corrigir o progresso, que hoje engana o jogador (barato, e faz parte da mesma entrega de PERF-01).
3. **Medir em hardware de faixa média** antes de decisões de qualidade gráfica.
4. **PERF-04**: limitar HUD a 30 Hz só se a medição de reflow justificar.

## 9. Limitações

- Uma máquina, uma resolução de display (1728×907 em CSS), um navegador.
- Sem medição de GPU, memória ou latência de entrada.
- Sem medição em mobile (fora do escopo desta etapa).
- Produção não executada: o comportamento de `assets/kart/mixamo-kart.glb` em host de produção vem do código.
- A cadência de 120 fps não representa o pior caso; o pior caso só aparece em hardware mais fraco.
