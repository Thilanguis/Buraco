# Correção do planejamento de Jogo Espelhado — Nehelenia

## Resultado

Conflito corrigido exclusivamente na política cooperativa. Motor, `app.js`, balanceamento, bots normais, Dominação, Amigas, Especial e assets não mudaram. Sem commit, push ou deploy.

O estado registrado em **401001 / turno 42 / jogador 1 / deck_18** agora produz um plano com escolha anterior à contribuição. Antes, `validateBossMeldPlay()` rejeitava todos os candidatos enquanto `realChosen` estava falso. O executor canônico já sabia resolver essa etapa, mas nunca recebia a ação.

O replay integral de desenvolvimento 401001 continua sendo uma derrota: antes, ignorava uma escolha com carta legal; depois, executou uma escolha **falsa**, perdeu a carta e sofreu Desorientação/avanço dos Espelhos. Isso demonstra correção de fluxo sem sucesso garantido. A trajetória posterior muda; o estado exato do turno 42 também é testado isoladamente. Esses replays não integram a amostra nova.

## Implementação

`planBossMirrorChoice()` reconhece a escolha ainda pendente do próprio jogador. Remove o `realSlot` da cópia usada no planejamento e constrói duas hipóteses sintéticas: a escolha pública corresponde ao reflexo verdadeiro ou ao falso. Ambas passam por `resolveNeheleniaMirroredMeldChoice()`. No ramo verdadeiro, somente depois da escolha é chamada a simulação normal da contribuição e todas as suas validações. No falso, não há contribuição: o resolvedor canônico move a carta ao fundo do Monte e aplica as penalidades.

O valor esperado usa pesos iguais de 50%, sem consultar a identidade verdadeira. Esses pesos são uma hipótese estratégica sobre a escolha oculta, não uma garantia ou medição de acerto. Quando existe contribuição legal segura, a política tenta a opção de maior valor esperado; os scores incluem o custo da escolha em relação a encerrar sem cumprir. Não concede dispensa de penalidade ou sucesso automático.

O lado escolhido usa a mesma fórmula pública que o executor existente de `app.js`: turno, sequência pública de ações e comprimento do ID da carta. Nenhuma regra especial por semente. A execução real continua por `executeMeldExtend()`, que resolve a escolha e aplica a contribuição/armadilha pelos métodos canônicos existentes. As projeções não alteram o estado real nem são gravadas no save.

`BossBuracoBot.processCooperativeBossMelds()` trata essa etapa antes de gerar contribuições comuns. Revalida fingerprint/cancelamento após o yield e antes da execução. Depois de escolha falsa, encerra a tentativa de baixar cartas e segue para o descarte normal. Depois da verdadeira, recalcula o restante do turno. Se não houver carta legal segura, preserva a restrição e não inventa uma saída.

Não houve alteração na barreira de informação do planejador compartilhado. Os testes trocam `realSlot` e identidades ocultas do parceiro/Monte e exigem a mesma decisão. Os dois ramos são hipóteses em cópias; nenhum usa o slot real para selecionar a ação executada.

## Comparação nas sementes novas

**402001–402100**, 100 partidas por política: **200 batalhas completas, 100 pares válidos**, sem erro técnico, timeout ou divergência de baralho. Os hashes congelados de políticas, motor, regras, app e harness conferiram ao fim. Políticas anteriores congeladas em dois snapshots, sem substituir arquivos do workspace durante a comparação.

| Medida | Antes | Corrigida |
|---|---:|---:|
| Vitórias / derrotas | 5 / 95 | 12 / 88 |
| Derrotas por cinco Espelhos | 91 | 77 |
| Derrotas por esgotamento | 4 | 10 |
| Derrotas por Ataque Final insuficiente | 0 | 1 |
| Jogo Espelhado ignorado com contribuição legal segura observada | 337 | **0** |
| Ignorado sem contribuição legal segura observada | 3 | 15 |
| Escolhas verdadeiras executadas | 0 | 184 |
| Escolhas falsas executadas | 0 | 180 |
| Mundo do Espelho final médio, escala 0–100 | 98,00 | 94,22 |
| Dano efetivo principal médio | 865,10 | 1.329,50 |
| HP médio nas derrotas | 1.615,68 | 1.216,48 |
| Turnos médios | 44,41 | 54,17 |
| Mediana do planejamento | 14,91 ms | 9,36 ms |
| P95 do planejamento | 62,06 ms | 63,87 ms |
| Pior planejamento | 185,54 ms | 155,70 ms |
| Tempo médio da partida | 3.028,17 ms | 3.564,05 ms |

São nove pares que passaram de derrota a vitória e dois no sentido inverso. Melhorias: 402009, 402022, 402029, 402034, 402064, 402069, 402082, 402083 e 402086. Regressões de resultado: 402028 e 402054. Nenhuma foi retirada da amostra. A luta média ficou mais longa; isso explica parte do aumento de tempo total. A mediana do planejamento caiu, mas o P95 ficou ligeiramente maior. Medições em processos concorrentes no Node não homologam tablet físico.

As 15 omissões restantes foram auditadas nos registros observáveis: todas tinham análise registrada sem contribuição legal segura; nenhuma foi presumida legítima apenas por falta de log. Exemplos: 402019/turno 55, 402020/turno 60 e 402024/turno 61. “Artificial” aqui tem definição restrita: encerramento ignorado apesar de uma contribuição válida após a escolha hipotética verdadeira, incluindo as proteções de saída do BOT. Não é classificação de toda decisão subótima possível.

As escolhas falsas são **falhas legítimas da mecânica**, preservadas. As 361 resoluções finais de Jogo Espelhado da política corrigida não somam diretamente as 379 ocorrências de escolha/omissão: 18 escolhas falsas encerraram a batalha imediatamente pelo limite de Espelhos, antes do evento final de resolução do objetivo. Contagens de escolha usam os eventos reais de armadilha/sucesso, não as projeções do planejador. O acerto entre escolhas realizadas foi 184/364, aproximadamente 50,5%, compatível com a ausência de garantia.

Esses resultados confirmam a remoção do conflito e melhora observada nesta amostra. Não estimam a taxa de vitória humana e não fundamentam sozinhos um rebalanceamento. O Especial continua sem uso automático.

## Testes e compatibilidade

Nove novas regressões cobrem: estado exato do relatório; escolha verdadeira e contribuição legal; falsa com perda de carta/penalidades; ausência de carta legal; Desorientação; bloqueio simultâneo de cartas físicas; ignorância do slot real e cartas ocultas; reload; restauração pelo mecanismo real de undo; cancelamento por undo/AbortSignal antes da execução. Alguns casos cobrem mais de uma condição.

Suíte completa: **1.645 testes, 1.641 aprovações, zero falhas, quatro históricos ignorados, zero cancelados**. Os mesmos quatro replays antigos continuam condicionados aos hashes de balanceamento históricos. Regressões dos outros cinco chefes, itens, Mortos, Lixo, saves, canastras, Dominação e Amigas passaram. Não foi executada nova bateria de 100 partidas dos outros chefes; o desvio novo é exclusivo de `nehelenia/mirrored_meld` pendente.

## Arquivos e reprodução

- Código: `js/boss/boss-bot-strategy.js`, `boss-bot.js`.
- Testes: `tests/nehelenia-mirrored-planner.test.mjs`.
- Baseline reproduzível: `tests/nehelenia-mirror-before-loader.mjs`, `tests/fixtures/nehelenia-mirror-before-{class,strategy}.txt`.
- Executor/análise: `scripts/nehelenia-mirror-validation.mjs`, `scripts/nehelenia-mirror-summary.mjs`.
- [Amostra principal e hashes](metrics/nehelenia-mirror-100.json), [resumo](metrics/nehelenia-mirror-summary.json), [log](metrics/nehelenia-mirror-100.log), [desenvolvimento separado](metrics/nehelenia-mirror-development.json), [suíte](metrics/nehelenia-mirror-tests.log).
- Eventos/ações/estados observáveis em `docs/metrics/nehelenia-mirror-raw/{before,after}-{seed}.json.gz`.

```bash
node --test tests/nehelenia-mirrored-planner.test.mjs
node --test tests/*.test.mjs
node scripts/nehelenia-mirror-validation.mjs --count=1 --start=401001 --output=docs/metrics/nehelenia-mirror-development-repro.json
node scripts/nehelenia-mirror-validation.mjs --count=100 --start=402001 --output=docs/metrics/nehelenia-mirror-100-repro.json
node scripts/nehelenia-mirror-summary.mjs
```

O resumo lê o arquivo principal padrão; ajustar seu caminho ao analisar uma reprodução separada. Preservar os resultados desta execução datada. Nenhum commit, push ou deploy.
