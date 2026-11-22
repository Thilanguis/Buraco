# Tarefa para Codex — diagnóstico dirigido da IA cooperativa (22/11/2026)

Você está no projeto **Buraco**, em `D:\Sistemas DEV\Buraco`. O objetivo NÃO é recomeçar a otimização por força bruta. Queremos identificar e corrigir **erros reais de decisão** do BOT cooperativo contra os seis chefes, gastando o mínimo possível de créditos e testes.

## Restrições inegociáveis
- **Trabalhe sobre o estado local real**, inclusive modificações não commitadas. Comece com `git status --short` e leia o diff; NÃO restaure, reverta, resete, limpe, sobrescreva nem faça stash de trabalho pré-existente. Preserve também arquivos ainda não rastreados.
- **NÃO rode** suítes de 60, 180, 600 ou 1.200 partidas. NÃO repita baterias completas "para ter certeza". Não execute `scripts/boss-balance-current-60.mjs`, pois sobrescreve evidências.
- **Sem** commit, push, deploy, mudanças externas, alterações de regras, HPs, bônus, probabilidades, habilidades dos chefes ou outros modos.
- Evite elevar a complexidade e piorar a latência do planejador. Não acrescente heurísticas ou horizontes maiores sem falha concreta reproduzível e evidência de benefício.
- Evite logs/simulações caros; se for preciso um experimento maior, explique o motivo e PARE para aprovação. Máximo de **dois pequenos ciclos** de correção/validação nesta tarefa.

## Referências obrigatórias (ler o necessário)
1. `docs/HANDOFF_DESENVOLVIMENTO_BURACO.md` e `docs/RELATORIO_REVISAO_ESTRATEGICA_COOPERATIVA_2026-10-30.md` (se existir), além de `docs/CHECKLIST_REGRESSOES_E_ATUALIZACOES.md`.
2. `docs/BALANCEAMENTO_ATUAL_60_PARTIDAS_2026-10-31.md` e `docs/metrics/boss-balance-current-summary.json` como **baseline histórico separado** (55 vitórias de chefes em 60 partidas; NÃO misturar com comparações posteriores).
3. Diffs e código atual de `js/boss/boss-bot-strategy.js`, `js/boss/castle-bot-strategy.js`, `app.js`, `js/game/played-meld.js` (arquivo novo), `scripts/canastra-hp-battle.mjs`, `tests/boss-bot-playtest-decisions.test.mjs` e seu fixture, além de testes pertinentes.
4. Localize no repositório, logs ou replays a comparação recente mencionada no histórico: 60 casos pareados, 56 iguais, 4 divergentes e vitórias 3→2. **Verifique se essa comparação realmente está disponível e se os números são comparáveis. Não presuma nem invente caminhos, seeds ou causas.**

## Trabalho nesta ordem

### Fase 1 — diagnóstico barato e verificável
- Identifique as **quatro partidas divergentes**, se os artefatos existirem. Para cada uma, localize a primeira jogada em que as políticas diferiram, estado observável legal, jogada escolhida, alternativa(s), ameaça do chefe, impacto e custo de processamento.
- Separe comportamento incorreto de simples variação de partida; não confunda correlação com causalidade.
- Classifique falhas por categoria: preservação de canastras, Morto/Lixo, descarte, sequência de construções, oportunidade de dano, proteção do parceiro, ameaça específica do chefe, Especial (com ativador humano), ou erro de regra. Não afirme que existe uma falha sem evidência.
- Se os replays ou comparativos não estiverem disponíveis, **não reexecute 60** para recriá-los. Use fixtures e estados do repositório; relate claramente o que falta.
- Escolha **uma ou duas falhas de maior impacto**, com posição reproduzível. Se nenhuma for demonstrada, pare com um diagnóstico e não altere a estratégia.

### Fase 2 — teste dirigido e correção mínima
- Construa pequenos testes determinísticos das decisões com estados e cartas reais, assegurando legalidade e independência do conhecimento oculto.
- Primeiro mostre uma expectativa justificável (não "a jogada preferida de quem programa"). Corrija o mínimo possível no planejador e garanta que regras e outros chefes não regridam.
- Teste apenas os novos casos e regressões diretamente relacionadas. Informe comandos e duração aproximada. Não rode bateria de partidas completas.
- Compare latência e decisões nas mesmas posições antes/depois; se houver regressão, reverta **somente sua própria mudança**, preservando integralmente alterações preexistentes.

### Fase 3 — preparação do playtest humano + BOT
- Sem lançar simulação grande, defina um checklist enxuto para observar parceria humano+BOT contra os seis chefes, com registro de: decisão do BOT, alternativas, causa da derrota, HP, cura, canastras, Mortos, Especial, desempenho e percepção do humano.
- Não confunda resultados de BOT vs BOT com meta de vitória de 70% da dupla humana competente; não rebalanceie chefes com base somente nesses dados.

## Entrega final
Responda em português claro com:
1. Estado real da pasta e fontes usadas (incluindo se os replays das quatro divergências foram encontrados).
2. Tabela curta: caso/semente, primeira decisão divergente, por que era falha ou não, e ação.
3. Mudanças feitas (arquivos e motivação) ou motivo para não alterar código.
4. Testes dirigidos executados e resultado, regressões/latência.
5. Próximo passo de playtest humano+BOT; riscos e perguntas realmente pendentes.
6. Créditos/tempo economizados: confirme explicitamente que **nenhuma bateria grande** foi executada.

Importante: não apresente vitórias em amostra pequena como prova de inteligência geral. O foco é ter decisões explicáveis, corretas e verificáveis antes de qualquer nova otimização.
