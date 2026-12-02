# Curadoria visual do box de kart — plano de implementação

> **Para execução:** usar `executing-plans` ou `subagent-driven-development`, conforme a escolha do usuário, após a revisão deste plano. As caixas registram o progresso.

**Objetivo:** transformar a garagem existente em um box profissional de kartódromo realista e visualmente coerente, mantendo sua estrutura, câmera e identidade.

**Arquitetura:** manter a cena e o sistema de condições em `src/garage-view.js` e a montagem dos objetos importados em `src/workshop-props.js`. A curadoria ajusta os objetos e o acabamento existentes; não cria uma segunda cena nem altera a pista. Cada alteração visual será avaliada na renderização WebGPU existente.

**Tecnologia:** Three.js/WebGPU, JavaScript, Vite e navegador; nenhum pacote novo previsto.

**Design aprovado:** `docs/superpowers/specs/2026-12-02-direcao-arte-box-design.md`.

## Restrições gerais

- Preservar a arquitetura da garagem, enquadramentos, presets, controles, kart, piloto, sinalização e paleta azul-marinho/amarela; não alterar a interface ou a pista.
- Permitir remoção, reposicionamento ou substituição pontual de adereços, mantendo uma oficina funcional e crível.
- Preservar dia, entardecer e noite, com e sem chuva; não introduzir um efeito que faça a noite parecer dia.
- Não prometer reflexos completos ou recriar a estrutura: o renderizador e o orçamento de desempenho são compartilhados com o jogo.
- Mudanças nos materiais devem respeitar o ciclo de vida dos recursos e o carregamento existente; não compartilhar mutações inadvertidas com os modelos de pista.
- Não tratar a imagem conceitual como geometria, enquadramento ou nível de fotorrealismo obrigatório.

## Pontos de revisão

1. Adereços importados e clones: verificar escala, apoio, interseções e possíveis materiais compartilhados após a curadoria (tarefa 2).
2. Pano de graxa, manchas de piso e pneus: confirmar sua aparência em movimento e de outros ângulos antes de atribuir a causa ou removê-los (tarefas 1 e 2).
3. Dia/entardecer/noite e chuva: evitar perda de contraste, materiais excessivamente brilhantes ou luz noturna de aparência diurna (tarefas 3 e 4).
4. Redimensionamento e câmera: preservar projeção, controles e presets em 1280 × 720 e tela ampla, com painel visível (tarefas 1 e 4).
5. Retorno da pista e troca repetida de condições: verificar que recursos e adereços continuam corretos, sem sobreposição ou falha visual (tarefa 4).

## Arquivos e responsabilidades

- `src/workshop-props.js`: posições, agrupamento, escala e acabamento dos GLBs, pneus, panos e poças.
- `src/garage-view.js`: piso procedural, materiais da oficina, iluminação e ambiente exterior da garagem. O sol de entardecer tem `SUN_PEAK = 0` por uma regressão documentada na cor do letreiro: não reativá-lo sem resolver e verificar esse problema.
- `docs/visual-evidence/2026-12-02-curadoria-box/`: capturas e registro das condições, resoluções e medições. Usar o mesmo navegador, máquina e cena nas comparações.
- Testes existentes em `test/` e `package.json`: validar regressões; acrescentar testes somente para lógica nova que tenha comportamento relevante e testável.

---

### Tarefa 1: Registrar a referência atual

**Arquivos:** criar evidências em `docs/visual-evidence/2026-12-02-curadoria-box/`; nenhuma alteração de produto.

- [ ] Iniciar `npm run dev -- --host 127.0.0.1` e abrir o jogo em navegador com WebGPU funcional. Registrar navegador, GPU, resolução, escala de pixels e revisão Git.
- [ ] Capturar a garagem com o painel aberto em 1280 × 720 e em uma resolução ampla; registrar também os presets/ângulos existentes para avaliar apoio e interseções.
- [ ] Capturar a matriz de seis condições: dia, entardecer e noite, cada um seco e com chuva. Identificar separadamente os panos `greaseRag`, pneus soltos, suporte, poças e marcas de piso: são candidatos à curadoria, não remoções pré-decididas.
- [ ] Medir tempo de quadro ou FPS durante uma janela estável de 30 segundos na mesma cena, com viewport e condições registrados; anotar método e limitações. Não comparar números obtidos em máquinas, navegadores ou resoluções diferentes.
- [ ] Confirmar que a volta da pista à garagem e a troca de condições funcionam antes de editar. Se WebGPU não funcionar, registrar a falha e não afirmar validação visual ou de desempenho.

### Tarefa 2: Organizar os objetos e o piso

**Arquivos:** modificar `src/workshop-props.js` e, apenas quando necessário para alinhar marcas com os objetos, `src/garage-view.js` (`floorPaint`).

**Interfaces:** preservar `loadWorkshopProps(manager)` e seu retorno; manter carregamento e descarte compatíveis com a cena atual.

- [ ] Usar a referência da tarefa 1 para definir grupos funcionais junto à bancada e ao suporte de pneus, deixando a área imediata ao redor do kart visualmente livre. Ajustar posições, quantidade e orientação de pneus, panos, equipamentos e poças conforme a inspeção; preservar equipamentos que contribuem para a leitura de oficina.
- [ ] Corrigir escala, pontos de apoio e interseções observados. Se um objeto ou material importado for alterado, verificar se é compartilhado por clones ou pela pista antes de modificá-lo.
- [ ] Ajustar ou retirar as marcas e panos que produzam recortes visíveis; alinhar sombras e marcas pintadas às novas posições, sem transformar o piso em superfície sem uso.
- [ ] Inspecionar a garagem renderizada no enquadramento padrão e nos presets existentes, com e sem painel quando aplicável. Confirmar que kart e piloto são o primeiro foco e que os objetos não flutuam nem atravessam outros.
- [ ] Executar `npm test` e registrar resultado; caso uma mudança acrescente lógica comportamental, criar um teste que cubra esse comportamento antes de implementá-la. A composição puramente visual é validada pelas capturas.

### Tarefa 3: Unificar materiais, iluminação e ambiente exterior

**Arquivos:** modificar `src/garage-view.js` e `src/workshop-props.js`, conforme a origem do material ou da luz.

**Interfaces:** preservar o sistema de atualização de condições, sombras e renderização já existente; não mudar o contrato público da cena.

- [ ] Ajustar brilho, rugosidade, saturação e desgaste dos elementos que se destacam por inconsistência com concreto, metal, borracha e madeira. Manter a sinalização azul e amarela reconhecível.
- [ ] Ajustar a iluminação e o contato visual do kart e dos objetos com o piso com os recursos existentes; evitar novos passes ou luzes com sombras por padrão. Manter o ambiente externo visível coerente com a condição selecionada.
- [ ] Comparar as seis condições com a referência da tarefa 1. Garantir que o letreiro não perca o azul no entardecer, que a noite permaneça noturna e que a chuva não torne o box ilegível ou excessivamente reflexivo.
- [ ] Capturar os mesmos ângulos de referência; corrigir diferenças de escala ou posição introduzidas acidentalmente, mantendo o enquadramento original.

### Tarefa 4: Validação integrada e registro

**Arquivos:** evidências em `docs/visual-evidence/2026-12-02-curadoria-box/` e alterações das tarefas anteriores.

- [ ] Repetir a matriz de seis condições em 1280 × 720 e em resolução ampla; comparar antes/depois com o painel aberto, além de inspecionar os ângulos existentes. Registrar qualquer condição não observada.
- [ ] Exercitar troca repetida de clima e hora, redimensionamento, entrada na pista e retorno à garagem; confirmar que câmera, adereços, iluminação e interface permanecem corretos.
- [ ] Repetir a medição de 30 segundos da tarefa 1 na mesma máquina, navegador, viewport e cena; relatar valores antes/depois e quaisquer limitações, investigando uma regressão relevante antes de concluir.
- [ ] Executar `npm test`, `npm run build` e `git diff --check`. Esperado: sem falhas; registrar separadamente o TODO conhecido de luvas da garagem e o aviso de bundle, se persistirem.
- [ ] Registrar uma lista curta de oportunidades observadas na pista para discussão futura, sem alterá-la nesta etapa. Revisar o diff e entregar capturas antes/depois, resultados e limitações ao usuário.
