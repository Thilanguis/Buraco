# Auditoria técnica dos bots do Buraco — 29/10/2026

**Escopo:** estudar a estratégia dos bots das partidas normais, da Dominadora/Amigas e do cooperativo contra os seis chefes; diagnosticar decisões potencialmente ruins como sujar uma canastra para liberar a mão ou pegar o Morto; propor correções **somente para o bot cooperativo**. **Nenhum código de produção, regra do jogo ou personalidade de bot foi alterado nesta auditoria.**

**Base inspecionada:** cópia do Buraco no Google Drive sincronizada até 12–13/10/2026 (últimas modificações dos módulos relevantes). O código atualmente publicado no GitHub é um espelho antigo, não fonte segura para julgar o jogo local de 29/10. Não houve execução da suíte integral nem acesso ao snapshot da partida do tablet.

## 1. O que a captura demonstra (e não demonstra)

- Batalha cooperativa contra Nemesis. O topo da imagem menciona **Devorador**; o indicador exibe **Morto (1/2)**.
- Há um jogo limpo ainda em formação em copas, duas canastras classificadas como **Sujas** e outro jogo em formação.
- Uma das Sujas é uma sequência **A♦–7♦ naturais + Joker**, mostrada como **170**: 50 de cartas naturais + 20 de Joker + 100 de Suja. A versão natural de sete cartas valeria 50 + 200 = **250** como Limpa na pontuação exibida. A diferença de pontuação exibida é **−80** após introduzir o Joker, além de perder a progressão para Real e Ás-a-Ás enquanto a sequência permanecer suja. Isso não prova que o motor tenha retirado 80 de dano já causado: o dano acumulado tem ledger próprio.
- Outra Suja tem sequência de paus com **2♥ usado como coringa**, igualmente impedindo a progressão natural nesse estado.
- **A imagem não contém a mão anterior do BOT nem o histórico da ação.** Portanto não é possível provar que Letícia introduziu especificamente o Joker dos ouros, ou se cumpria um objetivo urgente do Devorador. O evento exato precisa ser reproduzido com um snapshot/histórico.

## 2. Mapa dos motores (não confundir)

| Contexto | Motor/caminho | Política observada | Escopo permitido |
|---|---|---|---|
| Partida normal 1×1 | `bot.js` → `BuracoBot` | Heurísticas para Monte/Lixo, descarte, progresso, Morto, fechamento e pressão do adversário; sem VIP padrão. | **Somente observar**, não alterar. |
| Duplas 2×2 | `bot.js` | Ativa modo `isDuo`: protege mais jogos limpos e controla o uso de coringas; conserva cartas para o parceiro. | **Somente observar**. |
| 1×2 e 1×3 | `bot.js` | Integrantes bots do time 1 entram no perfil `isVip`, com `isVipSniper` enquanto há folga e podem ativar `isFarming`. | **Somente observar**. |
| 1×1 Duplo Morto | `bot.js` | Bot adversário tem `isVip`; há proteção adicional em cenários de vantagem. | **Somente observar**. |
| 1×1 Dominação | `bot.js`, `domination-strategy.js` | Proprietário adversário recebe estratégia de Ás-a-Ás, habilidades especiais e endgame mais tardio (Monte ≤4 sem Mortos). | **Somente observar**. |
| Amigas (Bruna, Nathalia, Thayanne) | `js/game/domination-friend.js` | Motor separado: planejamento de sequências, busca em profundidade limitada, conservação de naturais, descarte/estoque privado e regras de despedida. Só existe no modo Dominação. | **Não tocar.** |
| Cooperativo contra seis chefes | `boss-bot.js` → `BossBuracoBot`, `boss-bot-strategy.js`, `js/game/bot-planner.js` | Escolhe compras/descartes com pontuações de risco de habilidade, dano, futura qualidade da mesa e custo de coringas; simula consequências via engine. | **Único candidato a mudança.** |

**Importante:** `BossBuracoBot.playTurn` possui blocos históricos semelhantes aos de `BuracoBot`, mas em modo Chefe a formação de jogos entra em `processCooperativeBossMelds` e a compra/descarte entram nos rankings de `boss-bot-strategy.js`. Não copiar diretamente os atalhos `isVip`, `isFarming` ou `isRushingMorto` do jogo normal: o avaliador do chefe é distinto.

## 3. Problemas concretos, com linhas e confiança

### P0 — A rede de segurança de extensões naturais está desligada no modo Chefe (**confirmado no código**)

`boss-bot.js` chama `playImmediateNaturalExtensions()` depois de `processMelds()` (por volta das linhas 335–349), descrevendo-a como uma segunda chance para jogar cartas naturais úteis. Porém a própria função **retorna `false` imediatamente se `mode.startsWith('boss_')`** (linhas ~1641–1644). Logo ela não oferece essa segunda chance nos chefes. Comentário e execução divergem.

**Correção proposta:** não simplesmente habilitar a passagem sem verificar riscos de objetivos. Integrar ao planejador uma verificação final de cartas naturais legais, obrigatórias ou fortemente positivas, com comparação de risco e preservação de uma carta de descarte. Criar teste em que A♣–8♣ está na mesa e 9♣ ainda na mão antes de descartar.

### P0 — Recuperação de turno descarta a primeira carta legal fora da Dimitrescu (**confirmado no código**)

`boss-bot-strategy.js` ~342–353: `selectBossRecoveryDiscardIndex()` usa `findIndex(legal)` para todos os chefes exceto Dimitrescu. Nas quedas de planejador, timeout ou falha de descarte, `boss-bot.js` chama essa recuperação. Assim a carta escolhida pode ser Joker, natural para fechar uma canastra ou peça de objetivo, somente porque ocupa a primeira posição na mão. **O código prova o comportamento de fallback; a captura não prova que o fallback foi ativado.**

**Correção proposta:** para todos os chefes, tentar `rankBossDiscards()` com proteção de falha; na última alternativa escolher a carta de menor custo marginal público, preservando itens, naturais fundamentais, carta de objetivo e descarte obrigatório. Não travar o turno se só existir uma opção legal.

### P1 — Subvalorização relativa de Real/Ás-a-Ás e custo de sujar (**confirmado como critério, efeito em partidas por testar**)

Em `boss-bot-strategy.js` ~29–34, `teamFutureValue()` usa valores simbólicos **Suja12/Limpa75/Real160/Ás-a-Ás220**; os bônus reais atuais são **100/200/500/1000**. A heurística não precisa copiar o bônus, mas comprime a diferença entre Real e Ás-a-Ás para 60. `wildcardCost()` ~143–153 cobra por sujar jogo limpo longo aproximadamente `100×reserveWeight` se já houver Limpa na mesa, ou 180 quando não há nenhuma. `reserveWeight` oscila ~0,25–1. O custo é pouco condicionado à posição do Ás, cartas naturais faltantes, Monte, Morto e probabilidade de chegar à próxima categoria.

**Correção proposta:** comparar valor *incremental de dano ainda possível*, preservando estimativas realistas de oportunidade; incluir probabilidade condicionada às cartas visíveis de conseguir completar Real/Ás-a-Ás, sem ler mãos ocultas. Diferenciar sujar jogo de 3, 6, 7, 12 e 13 naturais. Não impor proibição absoluta: um objetivo que evitaria derrota imediata deve poder justificar o sacrifício.

### P1 — Seleção míope: melhor jogada única repetida até 25 vezes (**confirmado**)

`boss-bot.js` ~1060–1145: gera candidatos, classifica via `rankBossMoves`, executa o primeiro com `score>0`, recalcula e repete. Há algumas sequências naturais agrupadas e follow-ups explícitos de combate, mas não um plano global de fim de turno para todas as ações. O valor de jogar um coringa agora contra segurar e baixar naturais na próxima rodada fica subestimado. `rankBossMoves` ~185–227 limita candidatos avaliados (`limit=20`) depois de ordenar por um `rough` que ainda não inclui o custo completo de sacrificar uma canastra.

**Correção proposta:** comparar em um mesmo horizonte pelo menos (a) guardar Joker, (b) estender com natural, (c) abrir jogo próprio, (d) tomar Morto, (e) cumprir objetivo e (f) fazer batida final segura; considerar 2–3 passos e limitar o feixe para rodar bem no tablet.

### P1 — Morto e gestão de partida longa pouco explícitos no valor global (**confirmado no modelo, consequência não medida**)

`strategyValue` ~61–65 combina HP ponderado, perigo, valor futuro dos jogos e potencial **da própria mão**. Não apresenta um prêmio explícito pelo acesso seguro ao Morto nem uma estratégia de conservação alinhada aos Mortos por retirar. `reserveWeight` usa tamanho de Monte/Mortos para alterar o peso da mão, mas não equivale a planejar retirar um Morto. O modo boss calcula sinais `isRushingMorto` em `playTurn`, porém `processCooperativeBossMelds` não usa esse contexto.

**Correção proposta:** introduzir avaliação explícita de acesso ao Morto, comparada com o custo de perder potencial de Real/Ás-a-Ás; evitar gastar coringa ou destruir Limpa só para reduzir a mão quando outra rota chega ao Morto em 1–2 turnos.

### P1 — A projeção pode ser conservadora demais com o companheiro humano (**confirmado no código**)

`deadlineProjection` ~120–129 encerra virtualmente o turno do BOT e, em chefes diferentes da Dominadora, pode avançar também o turno do parceiro **sem simular contribuição do parceiro**, até resolver a rodada. Isso evita confiar em cartas ocultas, mas pode tratar uma tarefa cooperativa ainda alcançável como fracasso inevitável. O bot pode sacrificar uma Limpa para evitar uma penalidade que o humano ainda poderia cumprir.

**Correção proposta:** avaliar pelo menos cenários neutro/conservador de ajuda pública possível, nunca usar identidades de cartas ocultas; evitar fingir certeza de sucesso. Para tarefas impossíveis de cumprir apenas pelo bot, distinguir `precisa da dupla` de `fracasso certo`.

### P1 — Compra do Lixo não explora um plano completo com as cartas recebidas (**confirmado no código**)

`rankBossDiscardPickups` ~230–289 avalia o uso obrigatório do topo e estima as cartas restantes como potencial de mão, mas não executa um plano real de múltiplas extensões com as novas cartas. Tenta destinos existentes com até uma carta de ponte ou abertura com duas cartas da mão, sob orçamento padrão de até 64 candidatos. Pode aceitar lixo grande demais ou rejeitar uma pilha com sequência valiosa distribuída nas cartas internas. Há testes para lixo cheio e cabeçalho protegido, mas não provam inteligência em todas as fases.

**Correção proposta:** após cotação oficial da compra, permitir uma simulação curta e segura das melhores 2–3 extensões possíveis; penalizar peso morto de cartas em partida curta e comparar com Monte. Manter as regras de compra do modo Fechado intactas.

### P2 — A cooperação é deliberadamente limitada à informação pública (**funcional, não é bug de trapaça**)

`bossObservableState` ~149–169 oculta as cartas do parceiro e do Monte; as pistas de interesse do parceiro em `cooperativeDiscardAdjustment` ~306–318 rendem no máximo 6 de bônus em condições específicas de Lixo grande. Isso respeita jogo justo, mas não produz coordenação estratégica humana em duas mãos. Melhorar uso de sinais públicos e intenções compartilhadas sem olhar cartas escondidas.

### P2 — Duplicação de motores exige cautela de manutenção (**confirmado**)

`bot.js` (~1.546 linhas) e `boss-bot.js` (~1.931) contêm muito código similar de turno, validadores, planner e descarte. Uma alteração global ou refatoração ambiciosa pode mudar comportamento normal e das Amigas por acidente. **Não refatorar isso neste pacote:** mudar apenas `boss-bot.js` e `boss-bot-strategy.js`, com testes que garantam ausência de efeitos nos modos normais.

## 4. O que os testes existentes cobrem — e o que não cobrem

Os arquivos `tests/boss-cooperative-strategy.test.mjs` e `tests/boss-cooperative-second-review.test.mjs` cobrem: prefere corrida Limpa a Joker cedo, fallback para Monte, Lixo grande útil, natural 2, preservação de mão oculta, sinais públicos do parceiro, interrupção do planner e falha de objetivo versus risco fatal.

**Lacunas prioritárias:**

1. Uma canastra **A♦–7♦** já Limpa recebe Joker no turno do BOT. Não deve ocorrer por ganho marginal pequeno ou pressa genérica pelo Morto.
2. Uma canastra de 12/13 naturais prestes a Real/Ás-a-Ás: não consumir coringa sem urgência comprovada.
3. Dois caminhos para tomar o Morto: um preserva Limpa, outro suja. Verificar desempate e janela de perigo.
4. Atividade do Devorador: obrigação cooperativa resolvível pelo parceiro vs objetivo com derrota imediata se não cumprir; permitir sacrificar apenas quando compensa.
5. Erro/timeout de turno com mão `[Joker, 9♣, Q♦]` e A♣–8♣ aberto: recuperação não pode descartar primeira carta por índice.
6. Carta 9♣ na mão com A♣–8♣ na mesa: verificar extensão natural antes de descartar, inclusive se planner tiver pontuado 0.
7. Lixo grande: testar comparação Monte/Lixo quando há sete cartas úteis no interior da pilha, mas topo requer usar uma ponte.
8. Risco em todas as fases dos seis chefes (Dívida, Dominação, Flores, Espelhos, Infecção e Sede), com penalidades efetivamente medidas pelo motor.
9. Limpar/regenerar após reload, undo e sincronização durante planejamento, sem executar ação de snapshot velho.
10. Garantir que `bot.js`, `domination-friend.js` e modos 1×1, 2×2, 1×2, 1×3, Duplo Morto e Dominação não mudaram nem o comportamento nem as pontuações históricas.

**Critérios para aprovação:** nenhum teste de canastra limpa destruída sem ganho estratégico demonstrável; zero ações ilegais; nenhuma IA consultar cartas ocultas; nenhum erro/timeout que force descarte arbitrário; execução aceitável em tablet; e simulações com **mesmas sementes** antes/depois mostrando menos erros de decisão e comparando motivos de derrota, sem confundir taxa de vitória do BOT com taxa humana.

## 5. Ordem de implementação recomendada

**Lote A — erros determinísticos:** corrigir descarte de recuperação, alinhar a segunda passagem de extensões naturais com o modo Chefe e criar regressões A♦–7♦+Joker e A♣–8♣+9♣. Preservar UI, regras e Amigas.

**Lote B — qualidade estratégica:** reavaliar custo de coringas, bônus futuros de Real/Ás-a-Ás e acesso ao Morto; manter exceções para salvar a partida, medindo consequências reais do motor.

**Lote C — cooperação:** projetar ações do parceiro com informação pública, melhorias na compra de Lixo e planejamento com horizonte curto; testar os seis chefes em modo sem replay de informações ocultas.

**Lote D — validação:** testes unitários, integração, banco de sementes pareadas, análise de vitórias/derrotas e custo de CPU/tempo no tablet. Não mover HP nem habilidades nesta fase: mudança no BOT precisa ser isolada para evitar conclusões falsas de balanceamento.

## 6. Instrumentação do diagnóstico para a jogada da captura

Para comprovar exatamente o que fez o BOT Letícia, é necessário o histórico/snapshot daquela rodada: estado público da mesa, mão do BOT no início do turno, carta do topo do Lixo, Montos/Mortos restantes, objetivo ativo, jogadas candidatas avaliadas e ação executada. O módulo já possui `inspectBossBotDecision`, que retorna `stockScore`, candidatas de Lixo e movimentos ranqueados com `wildcardPenalty`, `deadlineDelta`, `naturalBonus` e `cleanPotentialDelta`; usar apenas dados públicos e a própria mão do BOT, sem vazar cartas humanas ocultas e sem telemetria persistente indevida.

Sem esse snapshot, a foto comprova o **resultado da mesa**, não o raciocínio que levou a ele. Os problemas P0/P1 acima, porém, foram encontrados diretamente na implementação.

## Arquivos de referência consultados

- `bot.js` — https://drive.google.com/file/d/1CS9jDOPW9SD-5Jo5P71Z_o8vm8J4penZ/view
- `boss-bot.js` — https://drive.google.com/file/d/1UIA6i56sEYLI4OR4PlqnxfGAdqLaz5ns/view
- `js/boss/boss-bot-strategy.js` — https://drive.google.com/file/d/1BlfOTM5Al2lL3PJxZW4CevnaHliksyLb/view
- `js/game/bot-planner.js` — https://drive.google.com/file/d/1ubYYFg61RCHwaccVfYiYejh6TYz46qPq/view
- `js/game/domination-friend.js` — https://drive.google.com/file/d/1iEbnKImJzn8D0wdHr0u-NXmbA3TtQbW_/view
- `js/game/domination-strategy.js` — https://drive.google.com/file/d/1nYexWshlA22IrSLmK_6NY67taXveSYIU/view
- `tests/boss-cooperative-strategy.test.mjs` — https://drive.google.com/file/d/1A4Z5Z0EWlMuQnSGG5tgxsGaGtKY2Oick/view
- `tests/boss-cooperative-second-review.test.mjs` — https://drive.google.com/file/d/1d50beQkXwXRTl2QWrJt3dRhMNBqnosre/view

**Estado da entrega:** auditoria estática e relatório concluídos; **sem alteração de código e sem nova bateria de simulações**. O estado local mais recente do PC e o evento exato da foto permanecem sem verificação direta.
