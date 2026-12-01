# Scorecard da auditoria

Notas de 0 a 10, com base em evidência. Onde não consegui avaliar, a categoria está marcada como **N/A** e não recebe nota. Nenhuma nota é atribuída por complacência: quem tirar 9 precisa ter o que está em "Para chegar a 9/10".

Média calculada apenas sobre as categorias avaliadas.

---

## Resumo

| # | Categoria | Nota | Confiança | Documento |
|---|---|---|---|---|
| 1 | Identidade visual | 6 | Alta | VISUAL-IDENTITY-AUDIT |
| 2 | Branding | 4 | Alta | VISUAL-IDENTITY-AUDIT |
| 3 | Direção de arte | 6 | Média | VISUAL-IDENTITY-AUDIT |
| 4 | UI design | 5 | Alta | UI-UX-AUDIT |
| 5 | UX design | 5 | Alta | UI-UX-AUDIT |
| 6 | Design system | 3 | Alta | DESIGN-SYSTEM-AUDIT |
| 7 | Tipografia | 3 | Alta | DESIGN-SYSTEM-AUDIT, UI-UX-AUDIT |
| 8 | Hierarquia visual | 6 | Alta | UI-UX-AUDIT |
| 9 | Consistência | 6 | Alta | VISUAL-IDENTITY-AUDIT |
| 10 | Garagem | 6 | Alta | UI-UX-AUDIT |
| 11 | HUD | 6 | Alta | GAME-EXPERIENCE-AUDIT |
| 12 | Onboarding | 4 | Média | UI-UX-AUDIT |
| 13 | Motion design | **N/A** | — | — |
| 14 | Imersão | 6 | Média | GAME-EXPERIENCE-AUDIT |
| 15 | Realismo | 5 | Média | GAME-EXPERIENCE-AUDIT |
| 16 | Áudio | **N/A** | — | — |
| 17 | Acessibilidade | 4 | Média | UI-UX-AUDIT, DESIGN-SYSTEM-AUDIT |
| 18 | Frontend architecture | 5 | Alta | FRONTEND-ARCHITECTURE-AUDIT |
| 19 | System design | 4 | Média | FRONTEND-ARCHITECTURE-AUDIT |
| 20 | Performance | 6 | Média | PERFORMANCE-AUDIT |
| 21 | Originalidade | 5 | Média | VISUAL-IDENTITY-AUDIT, CREATIVE-DIRECTION |
| 22 | Maturidade do produto | 5 | Média | EXECUTIVE-SUMMARY |

**Média das 20 categorias avaliadas: 5,0.**

Leitura honesta: o projeto está num ponto de protótipo bem acabado. A base técnica e a identidade inicial são acima da média para um projeto web, mas faltam tokens, legibilidade mínima, largada, câmera legível e limpeza de conteúdo antes de se parecer com produto comercial.

---

## 1. Identidade visual — 6/10

- **Principais problemas:** amarelo usado em seis papéis (VIS-02); marca sem arquivo vetorial (VIS-01); mistura de acabamentos no 3D (VIS-03).
- **Pontos positivos:** tema de pit-lane coerente; navy e creme com contraste alto; estados de tela com a mesma voz.
- **Evidências:** `evidence/01-tela-inicial.png`, `evidence/13-menu-pausa.png`, `evidence/18-chuva-noite-gameplay.png`.
- **Para chegar a 9/10:** logotipo vetorial, regra de acento de um elemento por tela, nível de detalhe por classe de objeto 3D, e conteúdo de marca sem textos de terceiros.
- **Potencial realista:** 8/10 em 2 a 3 meses com a Fase 2 e a parte de asset da Fase 4.

## 2. Branding — 4/10

- **Principais problemas:** logotipo é texto HTML (VIS-01); nomes de pilotos e equipes reais em circuitos e grafias erradas (VIS-05); textos de fornecedor no 3D (VIS-04).
- **Pontos positivos:** o nome "Motor Lab Racing" aparece com a mesma composição em todas as telas; "PIT BOX 06" dá personalidade.
- **Para chegar a 9/10:** marca registrada com símbolo, wordmark e regras de uso; nomes de circuitos com decisão jurídica; conteúdo 3D limpo.
- **Potencial realista:** 7/10 após Fase 0 e Fase 2.

## 3. Direção de arte — 6/10

- **Principais problemas:** cenário 3D com níveis de acabamento diferentes (VIS-03); céu sem nuvens nem sol definidos (GAME-EXPERIENCE §5); luz diurna chapada.
- **Pontos positivos:** a garagem como tela inicial é a decisão mais forte do projeto; noite com chuva convincente; kart com acabamento alto.
- **Evidências:** `evidence/01`, `evidence/08`, `evidence/12`, `evidence/18`.
- **Para chegar a 9/10:** cenário com nível de detalhe definido; céu com definição; direção de cor de cena e de interface alinhadas.
- **Potencial realista:** 8/10 com Fase 4.

## 4. UI design — 5/10

- **Principais problemas:** 39 de 49 nós de texto abaixo de 12 px na garagem (UI-01); fonte mono que não existe fora do macOS (UI-02); painel de áudio sobrepondo o cartão (UI-06); erro com controles inativos (UI-03).
- **Pontos positivos:** componentes bem desenhados (keycaps, cartões de volta, seletores); contraste alto (9,7 a 16,1:1); primário forte.
- **Evidências:** medição no DOM; `evidence/14-menu-audio.png`, `evidence/19-erro-webgpu-indisponivel.png`.
- **Para chegar a 9/10:** piso de 12 px, alvos de 44 px, sem sobreposição, estados de erro e desabilitado visíveis, e fonte de rótulo multiplataforma.
- **Potencial realista:** 8/10 com Fases 1 e 3.

## 5. UX design — 5/10

- **Principais problemas:** largada sem contagem (UX-06, GX-01); câmera invisível (UI-07); pausa repete a garagem (UX-08); traçados sem agrupamento (UX-10).
- **Pontos positivos:** mensagens de estado com instrução de recuperação; carregamento com progresso real; pausa congela o cronômetro.
- **Para chegar a 9/10:** largada com três estados; câmera com nome visível; configuração em um só lugar; lista de traçados navegável; explicação de clima.
- **Potencial realista:** 8/10 com Fase 3.

## 6. Design system — 3/10

- **Principais problemas:** 148 hexadecimais distintos em 198 ocorrências contra 25 variáveis declaradas (DS-01); 47 tamanhos de fonte sem escala (DS-02); 16 durações de transição; 8 raios; 7 valores de z-index sem nome.
- **Pontos positivos:** variáveis de domínio (`--display`, `--digits`) já separam papel de família; dígitos tabulares no cronômetro.
- **Para chegar a 9/10:** tokens em três camadas, escala tipográfica com piso, raios, sombras, z-index e motion nomeados; zero hexadecimal fora de `tokens.css`; inventário de componentes com variantes.
- **Potencial realista:** 8/10 em 4 a 6 semanas, com Fase 2.

## 7. Tipografia — 3/10

- **Principais problemas:** texto de 8,8 px no teclado e 10 a 11 px nos rótulos (UI-01); SF Mono em 30 de 49 nós (UI-02); 47 tamanhos de fonte (DS-02); três famílias sem papel definido.
- **Pontos positivos:** display condensado pesado dá presença ao título da garagem e da pausa; hierarquia de título e corpo clara.
- **Para chegar a 9/10:** escala de 8 degraus; uma família de corpo e uma de rótulo, autohospedadas; piso de 12 px; caixa-alta restrita.
- **Potencial realista:** 8/10 com Fases 1 e 2.

## 8. Hierarquia visual — 6/10

- **Principais problemas:** o amarelo compete com a ação primária (VIS-02); pílula "PRONTO" repete o botão (UX-03).
- **Pontos positivos:** no HUD, o cronômetro atual é o maior elemento; no CTA, o botão amarelo sólido é o único primário da tela; velocidade grande em mono.
- **Para chegar a 9/10:** um acento sólido por tela; redundâncias removidas; leitura de ordem de importância validada em captura.
- **Potencial realista:** 8/10 com Fases 1 e 2.

## 9. Consistência — 6/10

- **Principais problemas:** escala tipográfica e raios sem regra (DS-02, DS-03); botões com três variantes de nome (DS-07); pausa duplica a garagem.
- **Pontos positivos:** o mesmo painel, o mesmo logotipo e o mesmo conjunto de cores em garagem, carregamento, pausa e erro.
- **Para chegar a 9/10:** componentes com nome único, uma escala e um conjunto de estados em todas as telas.
- **Potencial realista:** 8/10 com Fase 2.

## 10. Garagem — 6/10

- **Principais problemas:** 24 traçados numa lista plana (UX-10); traçado provisório sem badge (UX-11); clima sem explicação (UX-12); texto redundante (UX-14); recorde some ao trocar para chuva (UX-09).
- **Pontos positivos:** miniatura do traçado com metragem; recorde formatado corretamente ("00:47.321"); kart real como cenário.
- **Evidências:** `evidence/01`, `evidence/02`, `evidence/17`, `evidence/21`, `evidence/20`.
- **Para chegar a 9/10:** lista agrupada com busca, badges de estado, explicação de clima, recordes e histórico de sessão.
- **Potencial realista:** 8/10 com Fase 3.

## 11. HUD — 6/10

- **Principais problemas:** velocidade repetida no cockpit (GX-05); minimapa pequeno (GX-04); câmera invisível (GX-02); invalidação sem feedback visual (GX-06).
- **Pontos positivos:** hierarquia de cartões correta; velocidade legível; mensagens de estado claras; cronômetro com dígitos tabulares.
- **Evidências:** `evidence/08`, `evidence/09`, `evidence/12`.
- **Para chegar a 9/10:** HUD adaptativo por câmera; uma leitura por informação; feedback de invalidação; minimapa legível a distância.
- **Potencial realista:** 8/10 com Fase 3.

## 12. Onboarding — 4/10

- **Principais problemas:** sem tutorial nem orientação inicial além dos controles; sem contagem de largada (GX-01); erro de WebGPU sem orientação de navegador (UI-04).
- **Pontos positivos:** controles visíveis na primeira tela; dica "Cruze a linha para iniciar a volta" aparece no momento certo.
- **Confiança:** Média. Não testei um primeiro acesso de jogador novo de forma controlada.
- **Para chegar a 9/10:** primeira volta guiada (linha, primeira curva, chegada), largada clara, erro com orientação.
- **Potencial realista:** 7/10 com Fase 3.

## 13. Motion design — N/A

- **Motivo:** não capturei transições entre telas nem o efeito de entrada da garagem. Não há largada para avaliar (GX-01). O código tem `prefers-reduced-motion` em três blocos (`style.css:921`, `menu.css:186`, `menu.css:204`), o que é positivo, mas não é avaliação de motion.

## 14. Imersão — 6/10

- **Principais problemas:** largada sem ritmo (GX-01); textos de terceiros no kart (VIS-04); props de maquete perto do kart (VIS-03); HUD redundante no cockpit (GX-05).
- **Pontos positivos:** noite com chuva e reflexos (`evidence/18`); câmera do piloto com volante e mãos; névoa no horizonte.
- **Para chegar a 9/10:** largada com tensão, cenário sem quebras de escala, HUD que sai do caminho na visão do piloto.
- **Potencial realista:** 8/10 com Fases 3 e 4.

## 15. Realismo — 5/10

- **Principais problemas:** árvores estilizadas com cartões de folhagem; props com sombreamento plano; céu sem nuvens definidas; pneus empilhados possivelmente grandes em relação ao kart (hipótese).
- **Pontos positivos:** kart com materiais PBR e clearcoat; asfalto molhado; chuva convincente.
- **Para chegar a 9/10:** cenário com a mesma densidade de detalhe do kart; sol e nuvens com sombra consistente; escala validada.
- **Potencial realista:** 7/10 com Fase 4, dependendo de asset.

## 16. Áudio — N/A

- **Motivo:** não ouvi o áudio. Medi apenas a interface: "Som: ligado" e quatro canais (Geral, Motor, Efeitos, Ambiente) em 100% por padrão. Não há como dar nota sem escuta. Ver GAME-EXPERIENCE §8.

## 17. Acessibilidade — 4/10

- **Principais problemas:** 39 de 49 nós abaixo de 12 px (UI-01); botão Áudio com 40 px de altura (UI-05); câmera ativa só no aria-label (UI-07); foco medido em oito controles de HUD e pausa; não medido na garagem.
- **Pontos positivos:** contraste de texto alto (9,7 a 16,1:1); `role="status"` e `aria-live` no carregamento; `role="progressbar"` com valores; regras de `prefers-reduced-motion`; quatro regras `:focus-visible`.
- **Não conformidade declarada:** não declaro conformidade com WCAG 2.2 AA. Nesta rodada medi foco em oito controles de HUD e pausa, mas não a navegação completa por teclado na garagem, nem a semântica de todos os controles.
- **Para chegar a 9/10:** teste de teclado completo, alvos ≥ 44 px, piso de 12 px, nome de estado em texto (não só cor), e auditoria com ferramenta de a11y.
- **Potencial realista:** 7/10 com Fases 1 e 3, mais auditoria de teclado.

## 18. Frontend architecture — 5/10

- **Principais problemas:** `main.js` com 667 linhas e 24 listeners sem remoção (FE-01, FE-02); suíte com 2 falhas e sem script (FE-03).
- **Pontos positivos:** uma dependência de runtime (`three`); WebGPU isolado em módulo com erro tipado; atualização de HUD com guarda de texto; `dispose()` existente em garagem e kart.
- **Para chegar a 9/10:** UI separada do loop; listeners com caminho de remoção; testes rodando por `npm test`; estado de persistência centralizado.
- **Potencial realista:** 8/10 com Fases 0 e 5.

## 19. System design — 4/10

- **Principais problemas:** dados de traçado misturados com coordenadas e URLs (FE-05); três convenções de persistência (FE-04); dois laços de quadros sem escalonador (FE-08).
- **Pontos positivos:** a separação entre simulação, cena e renderer já existe na intenção do código.
- **Para chegar a 9/10:** catálogo, dados e estado separados; contrato de erro; escalonador único; persistência versionada.
- **Potencial realista:** 7/10 com Fase 5.

## 20. Performance — 6/10

- **Pontos positivos (medidos):** 120 fps com p99 entre 9,4 e 10,3 ms, zero tarefas longas, em quatro situações medidas com aba visível.
- **Principais problemas:** cerca de 43 MB de download no primeiro acesso, em dois GLBs de 21,6 MB sem compressão de malha nem textura (PERF-01); 50 MB somando os três GLBs em disco; medição feita em uma só máquina de 120 Hz.
- **Por que não é 8:** a nota alta exige medição em hardware médio, e essa medição não existe ainda. A nota 6 reflete o que foi medido, não o que se presume.
- **Para chegar a 9/10:** download do primeiro acesso abaixo de 15 MB decimal sem perda visível; medição em notebook de GPU integrada a 60 Hz; memória registrada após sessões longas.
- **Potencial realista:** 8/10 com Fase 1 (PERF-01) e Fase 5.6.

## 21. Originalidade — 5/10

- **Principais problemas:** "///" e amarelo de pit-lane são linguagem comum de automobilismo; eyebrows em caixa-alta são padrão de template (VIS-06).
- **Pontos positivos:** a garagem como menu com o kart real é uma escolha rara; traçados reais do kartódromo; chuva e noite autorais.
- **Para chegar a 9/10:** assinatura gráfica própria (glifo de traçado gerado dos pontos, CREATIVE-DIRECTION §E); narrativa de box que aparece no produto.
- **Potencial realista:** 7/10 com a assinatura gráfica.

## 22. Maturidade do produto — 5/10

- **Positivo:** ciclo completo funciona no navegador: escolher, entrar, pilotar, invalidar volta, pausar, reiniciar, voltar à garagem; erro de WebGPU tratado; recorde persistido.
- **Negativo:** largada ausente; estado de erro com controles inativos; suíte de testes com falhas e sem script; conteúdo de terceiros no 3D; sem medição em hardware médio; conclusão de volta não verificada no navegador.
- **Para chegar a 9/10:** Fases 0 e 1 concluídas, Fase 3 com largada e câmera, medição em hardware médio, conteúdo limpo e jurídico resolvido.
- **Potencial realista:** 8/10 após Fases 0 a 3.

---

## Notas de consistência

- A média (5,0) é a média simples das 20 categorias avaliadas. Motion design e Áudio ficam fora.
- Categorias com confiança **Média** podem mudar uma nota com mais evidência. As de confiança **Alta** foram medidas ou verificadas por código.
