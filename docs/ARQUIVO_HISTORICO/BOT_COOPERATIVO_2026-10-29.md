# BOT cooperativo — horizonte curto e preservação de construções —29/10/2026

## Resultado e limites

Implementação local exclusivamente da política cooperativa contra chefes. Nenhum HP, dano, habilidade, regra de compra/canastra, interface, áudio ou animação mudou. Sem commit, push, deploy ou escrita no Drive.

A captura relatada de A♦–7♦ com Joker não permite reconstruir qual ação o BOT fez. Não foi inventada uma reprodução dessa partida. A validação usa estados dirigidos e partidas determinísticas com o motor e o BOT reais.

A mudança melhora os casos demonstrados de extensão natural, comparação de construções/Morto e continuidade após o Lixo. **Não é prova de melhoria uniforme ou de competência humana equivalente.** O custo computacional aumentou; tablets físicos ainda precisam ser medidos.

## Conferência do trabalho anterior

O arquivo do [Drive fornecido pelo usuário](https://drive.google.com/file/d/1BlfOTM5Al2lL3PJxZW4CevnaHliksyLb/view) foi lido pelo conector e comparado com o workspace antes da edição: conteúdo idêntico após normalizar quebras de linha. A base já continha o LoteA: recuperação ranqueada nos seis chefes e custos650/900/1300 de sujar canastra completa.

Os três testes de `boss-cooperative-protection-oct29.test.mjs` passaram antes das alterações. Backups, relatórios recebidos e cópias com “(1)” foram preservados, não substituídos ou apagados. O arquivo-base foi congelado em `tests/fixtures/boss-cooperative-oct29-before.txt`; `BossBuracoBot` anterior é lido do commit0295793 pelo loader de comparação.

Os valores650/900/1300 são **pesos heurísticos**, não dano. Canastras continuam100/200/500/1000, cartas2=10/Ás15/Joker20.

## Implementação

### Planejamento de duas a três ações

`planBossTurn()` compara alternativas de curto horizonte usando `simulateBossMove()` e o motor canônico. Padrão: até3 ações,6 raízes,4 continuações por expansão e24 nós adicionais; configuração externa é limitada a48 nós. O gerador limita a120 verificações por expansão. O orçamento pode encerrar a busca antes de explorar toda a terceira camada.

Há pausas a cada4 nós quando chamado pelo BOT, com cancelamento/fingerprint. Só a primeira ação é executada. Depois de uma confirmação real, o BOT calcula novamente; o plano não é salvo nem enviado ao Firebase. Projeções de raízes são reutilizadas apenas dentro da decisão atual; filhos aplicam somente o passo adicional, evitando repetir o prefixo inteiro.

Não há busca exponencial de compras, identidades do Monte, Mortos ou mão humana. A geração limitada não é exaustiva: pode perder uma combinação melhor fora do shortlist/orçamento.

### Extensões antes do descarte

`playImmediateNaturalExtensions()` continua desativada no modo Chefe. Não foi reativada uma passagem cega.

Antes de descartar, `evaluateFinalBossExtensions()` compara até3 extensões naturais através da mesma avaliação, com busca de uma ação por vez e sem nós extras. Respeita validade, saída para descarte, itens não consumidos, objetivos, restrições, turno, escolhas pendentes e fingerprint. Uma carta que precisa ser reservada para uma ordem cara pode continuar na mão para descarte. Não exige que um adapter sem executor de extensão ofereça esse comando.

### Morto e finalização

`projectBossTurnExit()` usa apenas estado observável: disponibilidade, quantidade e limite público de Mortos. Transfere no máximo11 placeholders, nunca identidades reais, e aplica `applyBossDeadTaken()` para reações do chefe, inclusive a profanação da Lady. A quantidade recebida tem valor heurístico9 por carta, ajustado à reserva; não é previsão de ranks ou de dano futuro.

O horizonte termina ao esvaziar a mão: não planeja dentro do Morto desconhecido. Considera tanto acesso direto quanto acesso pelo último descarte legal. Sem Morto, exige canastra de finalização e prova do Ataque Final pelo motor. Não basta “esvaziar por esvaziar”. O executor real continua validando a ação.

### Cooperação e objetivos

A projeção encerra o turno do próprio BOT. Se o parceiro ainda não agiu, o objetivo coletivo fica **pendente/desconhecido**: não se simula que o humano passou sem contribuir, nem se presume que ele conseguirá salvar a rodada. Quando o BOT é o último ator, o motor resolve a consequência normalmente.

Essa política não estima a probabilidade de o parceiro cumprir. Pode subestimar pressão coletiva futura; a exposição é declarada nos diagnósticos, não escondida como derrota inevitável.

### Canastras e Lixo

`teamFutureValue()` distingue o desenvolvimento natural, especialmente6,12,13 e14 cartas. `wildcardCost()` conserva os pesos do LoteA e acrescenta a proximidade do próximo marco: uma Limpa longa recebe mais proteção que uma de sete cartas. Emergência letal e vitória comprovada continuam superando o custo.

Após a jogada obrigatória do topo, `rankBossDiscardPickups()` compara continuações em até6 candidatos líderes, com **12 simulações adicionais no total**, compartilhadas entre eles. Recalcula as cartas úteis/isoladas restantes. O destino inicial sempre depende de `quoteBossDiscardPickup()`; compra completa/protegida, Lixo Fechado e obrigação do topo não foram alterados.

## Diagnósticos

`planBossTurn()` retorna alternativas com caminho, score, custo de coringa/sacrifício, dano imediato registrado pelo motor, potencial limpo, progresso público de objetivos, descarte previsto, quantidade do Morto, parceiros pendentes e motivo da escolha. Motivos distinguem vitória canônica, resgate de prazo, acesso ao Morto e valor do plano.

Retorna também nós, orçamento, profundidade e tempo. `recordCooperativePlan`, se fornecido pelo adapter de diagnóstico, recebe somente alternativas e métricas; não foi criada UI, log permanente ou campo novo no save. O estado de trabalho é uma cópia observável. Informações ocultas não entram na busca.

Há diagnósticos de objetivos por decisão e testes de consequências; **não foi calculada uma taxa agregada e uniforme de “erro estratégico de objetivo” para todas as habilidades**. Erros técnicos de execução não são a mesma métrica.

## Antes/depois reproduzível

Base: LoteA já aplicado, não o BOT anterior ao650/900/1300. Arquivo completo de métricas: [JSON](../metrics/bot-cooperativo-2026-10-29.json).

###90 decisões dirigidas por versão

São5 famílias de cenário ×6 chefes ×3 fases, com as mesmas sementes/estados em cada versão. Não são90 partidas completas.

| Observação | Antes | Depois |
| --- | ---: | ---: |
| A♣–8♣ +9♣ executado na avaliação final,18 casos | 0 | 18 |
| Sacrifício dispensável escolhido nos casos comparáveis | 0 | 0 |
| Caminhos para o Morto identificados nos diagnósticos,18 casos | não instrumentado | 18 |
| Dano efetivo executado nesses testes de descarte | 0 | 150 |
| Mediana de tempo por caso | 1,04ms | 2,44ms |
| Percentil95 | 3,12ms | 9,08ms |
| Máximo observado | 13,24ms | 19,09ms |
| Percentil95 de CPU por processo/caso | 16ms | 31ms |

CPU do Node/Windows tem granularidade grosseira nesta escala: mediana0 não significa custo zero. Tempos são do computador de desenvolvimento, não de tablet, e não constituem benchmark dedicado de hardware.

O teste de dois caminhos que alcançam o mesmo Morto prefere aquele que preserva a canastra completa. Testes separados provam que sacrificar a Limpa para matar o chefe ou evitar punição letal continua permitido. A proteção contra Joker dispensável já funcionava no LoteA; não foi apresentada como0→18 vitórias novas deste lote.

### Batalhas completas —12 por versão

Sementes290001/290002 em cada chefe, baralho físico e hash inicial idênticos dentro dos pares. O harness existente usa métodos reais de `app.js`, motor, `BossBuracoBot`, Mortos, Lixo, itens e habilidades; apenas DOM/áudio/rede/delays são substituídos. Instrumentação em memória observa eventos/dano sem mudar tabelas ou HP. Rodadas intermediárias de desenvolvimento não compõem esta coorte final.

| Métrica agregada | Antes | Depois |
| --- | ---: | ---: |
| Partidas concluídas | 12/12 | 12/12 |
| Travamentos/censura/erros técnicos | 0 | 0 |
| Mortos conquistados | 12 | 20 |
| Dano efetivo no HP principal | 13.150 | 22.580 |
| Dano efetivo em auxiliares | 2.745 | 2.730 |
| Categorias finais: Limpa / Real / Ás-a-Ás | 23 /1 /1 | 24 /6 /5 |
| Vitórias da dupla de BOTs | 1/12 | 1/12 |
| Turnos totais | 704 | 723 |
| Tempo headless total observado | 46,96s | 99,87s |

Categorias são contagens finais exclusivas, não soma de bônus de evoluções. Dano pode superar HP inicial por cura/restauração/Renascimento. Os dados completos incluem danos absorvidos, cura, itens, fases, motivos, tempos e erros de cada partida. Não são partidas de humanos.

| Chefe, duas sementes | Dano no chefe antes→depois | Mortos antes→depois |
| --- | ---: | ---: |
| Banqueiro | 1445→2670 | 0→2 |
| Dominadora | 2785→4365 | 2→4 |
| Matriarca | 2160→4465 | 1→4 |
| Nehelenia | 2810→3415 | 1→3 |
| Nemesis | 2445→4330 | 4→4 |
| Dimitrescu | 1505→3335 | 4→3 |

**Resultado não uniforme:** a vitória anterior de Nehelenia virou derrota; uma vitória nova apareceu no Nemesis. Na Dominadora290001, exaustão virou derrota por Dominação. Dimitrescu perdeu um acesso ao Morto na segunda semente. Mais dano/canastras não prova melhor gerenciamento de todos os recursos especiais. A amostra é pequena demais para taxa de vitória significativa, sobretudo humana.

O custo aumentou aproximadamente2,13× no total headless. Não há alegação de “mesmo custo” nem de performance homologada no tablet. O orçamento é finito e há yields, mas mãos grandes/scan herdado/pressões da Dominadora ainda podem exigir otimização e perfil físico.

## Testes

- Primeiro teste pedido: **3/3**, antes do patch.
- Novos testes de horizonte: **37**, cobrindo seis chefes/três fases; extensões; reserva para Etiqueta; Morto direto/por descarte; caminhos concorrentes; terminal seguro; emergência; Lixo; Devorador; privacidade; snapshot/reload/undo e cancelamento.
- Último grupo focado registrado: **86 aprovados** (novo horizonte +LoteA +preservação de coringas +Dominadora).
- Suíte completa antes: **1592 testes,1585 aprovados,3 falhas,4 ignorados**.
- Suíte completa final: **1629 testes,1622 aprovados,3 falhas,4 ignorados**. As mesmas três falhas já estavam presentes no início:
  - `boss-lab-selection-regressions.test.mjs:12`: cenário `nemesis/horde_invasion/1/phase_cap`, espera Invasão, recebe Caçada;
  - `cooperative-fixed-package.test.mjs:23`: ainda espera bônus180/300/450, embora produção seja200/500/1000;
  - `playtest-p0.test.mjs:42`: espera máximo400 após Frasco, mas regra vigente160 de petrificação deixa340.
- Quatro ignorados são replays/experimentos históricos condicionados aos hashes do motor antigo. Não foram removidos testes para ocultar falha.
- Um fixture existente de2 natural passou a ter uma carta-reserva adicional: sem Morto/canastra, jogar3 de uma mão de4 deixava apenas um descarte terminal ilegal. A expectativa de2 natural sem custo foi mantida, agora com saída legal.
- Sintaxe e `git diff --check` aprovados. Testes verificam que BOT clássico, planner compartilhado, Amigas, motor e definições não foram alterados.

Logs locais: `.cache/bot-oct29-before-all.log`, `.cache/bot-oct29-final-confirmed.log`, `.cache/bot-oct29-new-final.log` (rodada anterior de36 testes), `.cache/bot-oct29-optimized-focused.log` e JSONs antes/depois. Dados finais duráveis no JSON linkado acima. Nenhuma homologação Firebase autenticada, browser/tablet físico ou nova calibração de dificuldade humana foi feita.

## Reprodução

```powershell
node --test tests/boss-cooperative-protection-oct29.test.mjs
node --test tests/boss-cooperative-horizon-oct29.test.mjs
node --test tests/*.test.mjs
node --import ./tests/boss-cooperative-oct29-baseline-loader.mjs tests/boss-cooperative-oct29-metrics.mjs
node tests/boss-cooperative-oct29-metrics.mjs
node --import ./tests/boss-cooperative-oct29-baseline-loader.mjs tests/boss-cooperative-oct29-battles.mjs
node tests/boss-cooperative-oct29-battles.mjs
```

Executar no runtime Node atual do projeto, com `registerHooks`. O loader não troca arquivos no workspace. A base anterior depende do Git0295793 e do snapshot LoteA; o restante do motor é o workspace. Não comparar novamente esses números após outra mudança de regra sem registrar uma nova versão de entrada.

## Arquivos e funções

- `boss-bot.js`: `processCooperativeBossMelds`, novo `evaluateFinalBossExtensions` e chamada em `processDiscard`. O passe irrestrito antigo permanece desligado.
- `js/boss/boss-bot-strategy.js`: `teamFutureValue`, `wildcardCost`, `simulateBossMove`, `simulateDiscard`, `deadlineProjection`, `objectiveDiagnostic`, `rankBossMoves`, `rankBossDiscardPickups`; novos `cleanRunPotential`, `canReachDead`, `hasCleanFinish`, `projectBossTurnExit`, `bossContinuationMoves`, `projectedMovePath`, `planBossTurn`, `bossFinalNaturalMoves` e orçamento. Recuperação de seis chefes do LoteA preservada.
- `tests/boss-cooperative-horizon-oct29.test.mjs`; correção do fixture em `boss-cooperative-second-review.test.mjs`; scripts de métricas/batalhas e loader `boss-cooperative-oct29-*.mjs`; snapshot em `tests/fixtures/boss-cooperative-oct29-before.txt`.
- Este relatório, JSON de métricas e referências documentais. Arquivos recebidos do usuário não foram reorganizados.

Sem campos novos nos saves, dependências externas, commit, push ou deploy. A política continua local e experimental até revisão/playtest: o resultado não autoriza alterar chefes ou os demais modos para compensar limitações do BOT.
