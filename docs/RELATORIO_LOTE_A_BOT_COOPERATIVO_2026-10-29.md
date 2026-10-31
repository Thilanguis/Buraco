# Bot cooperativo contra chefes — Lote A (29/10/2026)

## Escopo rigoroso

Alterado **somente** `js/boss/boss-bot-strategy.js`. Não alterar `bot.js`, `js/game/domination-friend.js`, as políticas de 1×1/1×2/1×3/2×2 ou as regras das habilidades, HP, dano e baralhos.

## Modificações realizadas

1. **Descarte de recuperação para todos os seis chefes**: antes, apenas Dimitrescu usava `rankBossDiscards`, e os outros cinco descartavam a primeira carta legal. Agora todos tentam a mesma avaliação normal de descarte. Se o motor de estratégia falhar, existe fallback limitado com custo de Joker/2, carta extensível em jogo existente, custo marginal da própria mão e proteção de item da Dimitrescu; não consulta mãos ocultas.
2. **Custo explícito de sujar uma canastra já limpa e completa** na heurística `wildcardCost`: Limpa 650, Real 900, Ás-a-Ás 1300 de oportunidade futura. Mantém classificação e pontos reais da produção e preserva exceções para uma ação que comprovadamente evita derrota ou mata o chefe, pois o ranking continua comparando projeções canônicas.
3. O mesmo custo é aplicado à avaliação de colocar carta da mão e à compra do Lixo, sem modificar regras de compra.

**Os números 650/900/1300 são pesos de avaliação, não dano novo nem penalidades ao jogador.** São hipóteses de engenharia para validar com seeds pareadas; não foram calibrados por playtest humano.

## Testes

- `node --check` do módulo atualizado: OK.
- Testes isolados da função real extraída do módulo, com dependências simuladas: OK (Limpa=650, recovery preserva Joker e extensão natural).
- Adicionado `tests/boss-cooperative-protection-oct29.test.mjs` com regressões de canastra e descarte de recuperação para rodar na árvore completa do Buraco.
- **Não executei a suíte integrada do projeto**, nem afirmo que o novo teste Node passou no projeto inteiro. O container não tem todos os arquivos do workspace atualizado (o GitHub público está defasado em relação ao Drive). A simulação de milhares de partidas também não foi executada.

## Pendências antes do Lote B/C

- Executar `node --test tests/boss-cooperative-protection-oct29.test.mjs` e depois regressão integral na cópia local atual, comparando as mesmas seeds.
- Testar em particular cartas naturais úteis que o planner ranqueado optou por preservar. **Não habilitar cegamente `playImmediateNaturalExtensions` no modo boss:** essa passagem foi desativada justamente para não desfazer decisões intencionais do planner. Criar uma validação de descartes e extensões naturais em nível de simulação de turno, não um segundo passe irrestrito.
- Rever planejamento com Morto, prioridades entre Real/Ás-a-Ás e objetivos coletivos sem acesso à mão privada do parceiro.
- Medir impacto em performance de tablet e nas vitórias de BOT; não recalibrar HP com base apenas nessas vitórias.

## Distribuição

Alterações no **Google Drive do projeto** não modificam automaticamente código publicado no GitHub ou instalado no tablet. Não realizar deploy/commit/push por conta deste lote.
