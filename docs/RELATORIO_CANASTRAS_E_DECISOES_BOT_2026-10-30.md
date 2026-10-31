# Canastras, coringas e decisões do BOT cooperativo — 30/10/2026

## Resposta principal

**Há uma correção comprovada em uma classe de decisões de Buraco, mas ainda não há evidência de evolução geral na preservação de canastras.** O BOT agora prefere uma vitória imediata certificada pelo motor a uma abertura grande seguida dessa mesma vitória. A nota heurística por baixar mais cartas não pode inverter essa prioridade. Isso não equivale a aprender uma política geral de longo prazo.

Não foi aumentado nenhum peso de `teamFutureValue()` ou `wildcardCost()`. A busca ativa continua em três ações. A busca experimental de seis ações permanece exclusiva do auditor. Jogo Espelhado, Fish Eye, descarte, extensão natural restrita e proibição de ativação automática do Especial foram preservados.

## Bateria independente: 301 situações

Manifesto: `docs/metrics/buraco-strategy-cases.json`, com SHA-256 comum nos resultados antes/depois. Todos os estados passam por `bossObservableState`; Monte, Mortos e mão do parceiro conservam contagens, sem revelar identidades.

- **167 estados reais distintos**: 160 da amostra ampla de replays, mais sete compras reais do Lixo que transformaram canastras prontas em Sujas.
- **134 estados controlados**: 80 variações nas dez categorias e 54 combinações de nove perfis de capital nos seis chefes.
- **Desenvolvimento: 151 estados**; **validação separada: 150 estados**. Os estados reais de desenvolvimento usam sementes 403301–403307; os de validação, 403308–403315, sem interseção de sementes ou IDs de estado.
- Categorias: preservação; Joker/2; extensões; aberturas; Monte/Lixo; descarte; Morto; Ataque Final; emergência; cooperação.
- Perfis adicionais: natural de 3, 6, 7, 12, 13 e 14 cartas; jogo já sujo; oportunidades públicas esgotadas; exceção letal. Não são 54 padrões de erro diferentes: são cobertura parametrizada de nove perfis.

Os replays já existiam no workspace. A divisão reserva estados separados para esta bateria, **não é um holdout histórico cego nem uma coleta humana nova**. Os controles foram ampliados durante o desenvolvimento da instrumentação. As partidas posteriores usam sementes novas e não dependem desses controles.

Cada registro tem estado, origem, categoria, decisão, alternativas legais, consequências e justificativa. O estado completo fica no manifesto; os resultados referenciam seu ID. Os controles são estados parciais dirigidos, não batalhas com baralhos artificiais. As batalhas completas posteriores usam o baralho físico verdadeiro.

## Como julguei as decisões

O comparador em `tests/buraco-strategy-oracle.mjs` **não chama `teamFutureValue`, `strategyValue` nem usa aumento de score como certificado de acerto**.

Ele observa consequências canônicas: vitória/derrota, HP principal, proteção e HP dos auxiliares separadamente, recurso do chefe/barras, categorias e elegibilidade natural dos jogos, cartas físicas gastas/retidas, Morto e continuações conhecidas. Nas compras usa a cotação real do topo, notificações canônicas e transição normal, sem inventar o resultado da compra do Monte.

Certificados possíveis:

1. Uma contribuição legal encerra a batalha agora, mas a primeira ação escolhida não encerra. Um plano que só vence depois de outra execução não é vitória imediata.
2. Uma alternativa evita derrota canonicamente determinada no mesmo prazo.
3. Com as mesmas cartas físicas gastas e retidas, uma alternativa tem consequências melhores sem piorar HP/recursos, elegibilidade natural, categorias, Morto, obrigações ou continuações conhecidas. Trocas entre recursos diferentes não recebem automaticamente esse certificado.

O terceiro critério é deliberadamente conservador. Por exemplo, ganhar 100 de dano sujando uma sequência natural de seis cartas **não prova dominância**, porque elimina uma construção plausível. O comparador rejeita essa conclusão, mesmo que o score ou dano local seja maior.

Sem certificado, o resultado é **discutível**, não “correto”. A bateria não é um oráculo de ótimo global. Não simula que o parceiro passará nem consulta sua mão. Escolhas pendentes de espelho não são resolvidas com informação secreta.

### Capital e futuro conhecido

`capitalBefore` registra comprimento, categoria, elegibilidade natural, um limite superior teórico de bônus ainda possível e um caminho testemunhado com cartas naturais da própria mão, quando encontrado. O bônus incremental desse caminho vem da tabela vigente 100/200/500/1.000. Nenhum bônus de carta ou canastra é concedido no jogo por essa inspeção.

O limite superior é apenas um teto solto, **não expectativa de dano**. Um caminho encontrado prova possibilidade conhecida sob as validações simuladas; não encontrar caminho não prova impossibilidade futura. Contagens de cartas ocultas indicam incerteza e nunca são transformadas em compra garantida. Essa evidência é diagnóstica; não foi inserida no score de produção.

## Correções pequenas e isoladas

### A. Vitória imediata antes de passos desnecessários

Estado controlado reproduzível: `controlled:development:preservation:0`. Mesa natural A–K de Paus; Ás de Paus disponível na mão; outra abertura natural grande disponível; HP suficiente para sobreviver à abertura, mas não à evolução para Ás-a-Ás.

- **Antes:** abrir outro jogo com seis naturais de Copas e só depois jogar o Ás na construção existente.
- **Alternativa:** jogar o Ás imediatamente, concedendo o incremento canônico de 500 e o dano da carta, encerrando a batalha.
- **Causa:** ambos os caminhos atingem o valor terminal de vitória, mas os bônus heurísticos acumulados por cartas baixadas favoreciam o caminho mais longo.
- **Depois:** a vitória imediata é uma prioridade certificada, independente de score positivo; entre vitórias imediatas, preserva curinga e usa menos cartas quando possível.
- **Prova:** o motor encerra a batalha na primeira contribuição, sem depender de outra ação, compra ou informação oculta. A proteção de canastra continua permitindo Joker quando ele é a única contribuição letal.
- **Risco:** antecipar o encerramento pode deixar de formar uma canastra adicional que a política anterior fazia antes de vencer. Isso é intencional para o objetivo de ganhar a batalha, não aumento de dano ou recurso.

### B. Extensão decisiva fora da shortlist

Teste dirigido: mesa A–K de Paus, Ás correspondente na mão e 14 aberturas físicas distintas de oito cartas de Copas. As aberturas têm rough score maior que a pequena extensão; individualmente não matam o chefe, enquanto a extensão mata.

Vagas livres do teto anterior de 20 raízes permitem até oito verificações canônicas de extensões de uma carta, priorizadas pelo incremento de categoria. Uma alternativa omitida só entra por esse caminho se a transição provar vitória imediata. `rootChecks` e `victoryChecks` explicitam o custo. Não substitui candidatos anteriores por melhor nota, não cria árvore maior nem habilita seis ações. Se as 20 vagas estiverem ocupadas, não promete investigar todas as alternativas.

Os dois ajustes tratam **uma família de erro**, com efeitos distintos na ordenação e cobertura de candidatos. Não são uma reformulação validada de toda a estratégia.

## Resultados da bateria

| Conjunto | Estados | Erros certificados antes | Depois | Discutíveis depois |
| --- | ---: | ---: | ---: | ---: |
| Desenvolvimento | 151 | 10 | 0 | 133 |
| Validação separada | 150 | 9 | 0 | 134 |
| Total | 301 | 19 | 0 | 267 |

**19 instâncias corrigidas, nenhuma regressão certificada nessa bateria.** Todas as 19 pertencem à família controlada de adiar uma vitória já disponível. **Não são 19 erros reais distintos encontrados em replays.** Os 167 estados reais não apresentaram dominância certificada sob este comparador; isso não demonstra que o BOT jogou bem nesses 167 estados.

As sete compras reais que sujaram canastras continuam classificadas como discutíveis: há troca entre capital futuro e cartas/benefícios conhecidos, e a alternativa Monte tem resultado desconhecido. Não foram rotuladas como corretas pelo score, nem proibidas por uma nova trava absoluta. O problema prioritário de avaliar essas trocas de longo prazo permanece aberto.

Os demais 34 estados têm primeira ação vencedora certificada após a correção; antes eram 15. Não interpretar 34/301 ou 282/301 como “taxa de acerto”: a maioria não tem gabarito demonstrado.

## Partidas completas posteriores

Primeiro piloto: **60 partidas/30 pares**, sementes novas 404001–404005 por chefe, resultados em `buraco-strategy-battles.json`. Vitórias 3→3; nenhuma melhoria agregada demonstrada. Seus resultados não foram misturados à confirmação final.

Após o fechamento da prioridade terminal, confirmação da versão congelada: **60 partidas/30 pares válidos**, sementes novas **404101–404105** por chefe. Zero partidas incompletas ou pares excluídos. Mesmo hash do baralho em cada par, motor e `botEngine` reais, regras, Mortos, Lixo, itens e habilidades atuais. Conservação das 108 cartas verificada durante os commits. DOM/áudio/rede e pausas visuais usam adaptadores; isso não homologa Firebase real, humanos ou tablets físicos.

Totais por cinco partidas de cada versão; o dano abaixo é ataque efetivamente aplicado ao HP principal, separado de cura/absorção/auxiliares:

| Chefe | Vitórias antes→depois /5 | Dano antes→depois | Mortos antes→depois | P95 planejamento antes→depois, ms |
| --- | --- | --- | --- | --- |
| Banqueiro | 0→0 | 6.770→6.770 | 7→7 | 48,7→56,5 |
| Dominadora | 1→1 | 10.085→10.085 | 10→10 | 400,3→317,8 |
| Matriarca | 0→0 | 6.935→6.935 | 9→9 | 66,9→76,9 |
| Nehelenia | 2→2 | 7.825→7.825 | 8→8 | 100,3→79,3 |
| Nemesis | 0→0 | 7.270→7.270 | 9→9 | 122,3→128,8 |
| Dimitrescu | 1→1 | 4.250→4.250 | 8→8 | 88,1→92,7 |

- Vitórias **4→4/30**, dano principal **43.135→43.135**, Mortos **51→51**.
- Categorias finais exclusivas S/L/R/AA: **116/64/3/2 em ambas**. Não somar novamente categorias intermediárias ou bônus já pagos.
- Joker efetivamente jogado: **70→70**. Joker + 2 usado como curinga: **162→162**. Eventos de canastra concluída que terminou Suja: **5→5**. Esses cinco eventos não foram automaticamente classificados como erros.
- Compras, descartes, uso de itens e resultados finais não demonstraram ganho estratégico global. As decisões de descarte da bateria não ganharam certificado de superioridade; não foram declaradas ótimas por permanecerem iguais.
- Auditoria terminal adicional: **2.876 estados de decisão por política**, 3.610 verificações de naturais em cada, 20 estados de espelho pendente preservados sem consultar a resposta. Nesse recorte: **0→0 finais naturais imediatos perdidos e 0→0 Jokers evitáveis numa finalização certificada**. Isso não significa zero extensões perdidas ou zero Jokers desperdiçados em toda a estratégia; as outras trocas permanecem sem prova.
- Nenhuma mudança de vitória/derrota na confirmação final. A amostra é pequena e não exclui regressões fora dela. Tempos incluem instrumentação e concorrência; variações entre políticas não provam otimização de hardware.

Não ampliei para centenas ou milhares de batalhas: o ganho certificado é específico, e as amostras completas não mostram melhora geral que justifique essa expansão agora.

## Testes, arquivos e reprodução

Suíte completa: **1.669 testes, 1.665 aprovados, zero falhas e quatro ignorados históricos**, em 98 arquivos. Log `docs/metrics/buraco-strategy-tests.log`. Oito regressões novas cobrem prioridade terminal, shortlist genuinamente preenchida por aberturas físicas distintas, exceção letal de Joker, recusa de falsa dominância, informação oculta/reload, composição da bateria, Morto pelo descarte e curinga físico na compra do Lixo. Os testes anteriores continuam cobrindo undo, cancelamento/snapshot, motor e demais modos.

Arquivos deste lote:

- **Produção:** `js/boss/boss-bot-strategy.js`. `boss-bot.js` permanece igual ao snapshot do início deste pedido; alterações anteriores do workspace não foram revertidas.
- **Testes:** `tests/buraco-strategy-consequences.test.mjs`, `tests/buraco-strategy-oracle.mjs`, `tests/buraco-strategy-before-loader.mjs` e snapshots `tests/fixtures/buraco-strategy-before.txt`/`buraco-class-before.txt`.
- **Instrumentação:** `scripts/buraco-strategy-cases.mjs`, `buraco-strategy-battery.mjs`, `buraco-strategy-report.mjs`, `buraco-strategy-terminal-audit.mjs`. O executor/analista anteriores ganharam seleção explícita de baseline/pasta de traços e contagem física de Jokers, mantendo os defaults antigos.
- **Evidências:** `docs/metrics/buraco-strategy-cases.json`, `-before.json`, `-after.json`, `-summary.json`, `-battles-final.json`, `-battles-final.analysis.json`, `-terminal-audit.json`; replays comprimidos em `buraco-strategy-raw/`. O piloto também foi preservado.

```powershell
node scripts/buraco-strategy-battery.mjs --before
node scripts/buraco-strategy-battery.mjs
node scripts/cooperative-deep-validation.mjs --count=5 --start=404101 --output=docs/metrics/buraco-strategy-battles-final.json --before-loader=../tests/buraco-strategy-before-loader.mjs --raw-root=docs/metrics/buraco-strategy-raw
node scripts/cooperative-deep-analysis.mjs docs/metrics/buraco-strategy-battles-final.json
node scripts/buraco-strategy-report.mjs
node scripts/buraco-strategy-terminal-audit.mjs
node scripts/verificar_suite_chefes.mjs --all
```

Execução registrada com Node 24.22.1. Os comandos sobrescrevem seus arquivos de saída; usar outros nomes para preservar outra rodada. O manifesto já está congelado; seu gerador depende dos replays locais referenciados. Hashes identificam manifesto, política real carregada por loader, motor e instrumentação. O relógio lógico da bateria é fixado a partir do anúncio público, sem usar o tempo de CPU como regra.

**Conclusão:** a avaliação independente foi entregue e uma preferência imediatista concreta foi removida. A preservação geral de Limpa/Real/Ás-a-Ás e a avaliação das compras que trocam canastras por uma mão maior ainda exigem avanço demonstrado. Não declarar competência geral nem iniciar rebalanceamento por estes resultados.

Somente workspace local; sem branch, worktree, PR, commit, push ou deploy. HP, dano, bônus, habilidades, regras, bots normais, Dominação, Amigas, interface, animações e áudio não foram alterados.
