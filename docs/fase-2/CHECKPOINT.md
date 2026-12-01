# Checkpoint · Fase 2 · Garagem reage a clima e hora

Data: 2026-12-01. Sem commits. Não publicado. Status: implementada, NÃO aprovada.

## Implementado e verificado no navegador (Chrome do DevTools, 1920×1080)

- Troca de clima e hora sem tela de carregamento e sem bloqueio de seletores.
- Trocas rápidas não empilham: dusk → night → day terminou em Dia, sem aria-busy e sem overlay.
- Garagem: halo dos refletores à noite, luzes do teto com interior mais escuro à noite, poça na faixa do portão (mais visível), transição de 1,25 s (reduced-motion 0,3 s).
- Pista: luz e umidade interpoladas em 1,1 s; reduced-motion 0,3 s.
- Pré-carga das seis combinações depois do primeiro quadro, sem overlay.
- Áudio ambiente por hora e clima (`sound.setConditions`), sintetizado.
- Entrar na pista mostra a mesma condição da garagem ("Noite · Chuva").
- Garagem reabre na condição salva.

## Decisão de identidade: sol do fim de tarde desligado (`SUN_PEAK = 0`)

- Testado: qualquer intensidade do sol acima de zero descolore o banner "MOTOR LAB / 06 BOX" da parede (6, 16 e 34 viram ocre, bege ou cinza). Com o sol em zero, o banner volta a azul-marinho.
- Identidade visual é restrição explícita da Fase 2. Por isso o sol fica desligado.
- Consequência: as sombras longas do fim de tarde NÃO aparecem.
- Substituto para o calor dentro da garagem: `buildSunBeam`, um decal aditivo âmbar no piso, em faixa saindo do vão do portão até o kart. Não é luz: não ilumina a parede do banner nem projeta sombra. Intensidade 1,2 em seco e menor com chuva. Testado: 0,6 ficou fraco; 1,6 ficou clareamento geral sem faixa definida; 1,2 com faixa estreita ficou legível.
- Para religar o sol de verdade: ver `SUN_PEAK` em `src/garage-view.js`; continua descolorindo o banner.
- Capturas do teste: `capturas/diagnostico/` (`exp-sol-cor-neutra`, `exp-sol-16`, `controle-sol-zero-dusk`, `exp-sol-6`).

## Frame time (mediana / p95), linha de base antes → depois

| Combinação | Antes | Depois |
|---|---|---|
| Céu aberto · Dia | 8,3 / 9,6 ms | 8,3 / 9,4 ms |
| Céu aberto · Final da tarde | 8,3 / 9,6 ms | 8,3 / 9,0 ms |
| Céu aberto · Noite | 8,3 / 9,4 ms | 8,3 / 8,5 ms |
| Chuva · Dia | 8,3 / 9,6 ms | 8,3 / 8,5 ms |
| Chuva · Final da tarde | 8,3 / 9,4 ms | 8,3 / 8,8 ms |
| Chuva · Noite | 8,3 / 9,1 ms | 8,3 / 8,4 ms |

Durante uma troca Dia com chuva: mediana 8,3 ms, p95 9,1 ms, máximo 10,3 ms, nenhum quadro acima de 16,7 ms.
Console: zero erros; um aviso antigo do three.js (`iridescenceThicknessRange`).

## Revisões visuais independentes (três revisores novos)

- Primeira rodada: 4 PASS, 5 PARTIAL, 1 NO-GO (captura parcial mal nomeada; estado final correto), 2 sem evidência.
- Segunda rodada: 5 PASS, 5 PARTIAL, 2 NO-GO (reduced-motion e áudio, sem evidência visual).
- Terceira rodada: 5 PASS, 7 PARTIAL, 1 NO-GO: identidade do banner no fim de tarde. Corrigido pelo `SUN_PEAK = 0`.
- Quinta rodada (com o feixe de piso, código atual): 6 PASS, 5 PARTIAL, 0 NO-GO, 2 sem evidência (reduced-motion e áudio). Identidade do banner: PASS. Faixa quente no piso: visível no fim de tarde. PARTIAL restantes: interior igual entre as condições (principal), sem sombras longas, piso molhado junto ao portão não aparece, chuva de dia pouco distinta de céu aberto, um único refletor visível à noite.
- Quarta rodada (código final): 6 PASS, 5 PARTIAL, 2 NO-GO. Identidade do banner: PASS. PARTIAL: interior quase igual entre as condições (fim de tarde sem calor dentro, noite sem dominância das luminárias), poça discreta, refletor sem luz no chão, volta e transição não provadas. NO-GO só por falta de evidência: reduced-motion e áudio.

## Pontos em aberto (PARTIAL)

- Sombras longas do fim de tarde: ausentes (ver decisão acima).
- Noite: interior mais escuro, mas as luminárias do teto ainda não dominam como fonte principal.
- Noite: refletores externos só têm halo no poste; sem luz no chão do pátio.
- Chuva: poça junto ao portão visível, mas discreta.
- Chuva · Noite: halo do poste é o ponto mais claro da tela e compete com o capacete.
- Comparação antes × depois afetada pelo balanço da câmera em movimento normal (já existia).

## Não verificado

- Áudio: não ouvido. Os níveis são de projeto.
- Reduced-motion: pelo código; não vista em imagem.
- Volta completa na pista: só entrar e voltar.
- Contraste 4.5:1: não medido.
- Duração das transições: pelo código; a ferramenta de captura leva ~3 s.
- Um quadro isolado de 16,7 ms apareceu uma vez no fim de tarde antes da remoção do sol; a mediana e o p95 não mudaram.

## Arquivos

- `src/garage-view.js`: halos, luzes do teto, poça, transição da garagem, escurecimento noturno, `SUN_PEAK = 0`.
- `src/main.js`: troca sem overlay, pré-carga.
- `src/world.js`: interpolação da pista e pré-carga.
- `src/track-lighting.js`: transição de 1,1 s.
- `src/weather-effects.js`: chuva com fade.
- `src/sound.js`: `setConditions` e zumbido de refletores à noite.

## Capturas

- `capturas/antes/`: seis combinações, linha de base.
- `capturas/depois/`: seis combinações, código final.
- `capturas/diagnostico/`: diagnóstico da troca Dia → Noite com chuva, pista ao entrar, quadro parcial de transição e os testes do sol.

## Próximos passos

1. Iluminar o piso no fim de tarde sem tocar a parede do banner (para recuperar as sombras longas).
2. Luz no chão do pátio à noite e interior noturno com luminárias dominantes.
3. Volta completa, contraste 4.5:1 e captura de reduced-motion.
