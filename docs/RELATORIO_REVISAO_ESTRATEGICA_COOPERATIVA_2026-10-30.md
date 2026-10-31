# Revisão estratégica do BOT cooperativo — 30/10/2026

## Conclusão e limite da entrega

Foram auditados o ciclo completo, os candidatos, a avaliação e as consequências reais de partidas completas. Há correções pontuais ativas e um auditor reproduzível. **Ainda não foi demonstrada competência estratégica geral. Não usar este BOT para inferir dificuldade humana ou rebalancear chefes.**

A correção de Jogo Espelhado anterior foi preservada. A referência “antes” desta revisão já contém essa correção; não é a política antiga da bateria de 1.200 partidas.

Expansões de busca com melhores notas heurísticas pioraram partidas completas e foram rejeitadas. A versão ativa conserva a busca anterior de até três ações; a exploração de até seis ações ficou restrita ao auditor, mediante `extendedSearch:true`. Não declarar planejamento geral de turno completo entregue.

## Auditoria do ciclo

| Etapa | Código/conclusão | Tratamento nesta revisão |
| --- | --- | --- |
| Monte versus Lixo | `rankBossDiscardPickups` compara cotação canônica do topo, custos, isolamento e continuações conhecidas; `bossStockOpportunityValue` estima oportunidade sem olhar o Monte | Preservado; os 64 candidatos e o orçamento de continuações continuam limitados. Não existe otimizador exaustivo de compra |
| Novos jogos | Geração de trincas e shortlist podem favorecer prefixos da mão; orçamento global de pares pode se esgotar nos primeiros jogos | Gerador suplementar por naipe/janela de valores disponível no auditor. A substituição geral em produção foi rejeitada por regressão |
| Extensões | O filtro final confundia “cartas novas naturais” com “jogo inteiro limpo” | Permite resgatar a última carta natural em jogo já sujo, sujeito à pontuação e validade canônicas; não esvazia arbitrariamente a mão em jogos sujos |
| Joker e 2 | Custo de sujar construções e reposição natural conhecida/pública já existiam; proteção não é veto absoluto | Preservados os custos e as exceções de vitória/emergência. Sem mudança de dano/pontuação |
| Limpa → Real → Ás-a-Ás | `teamFutureValue` é uma aproximação; maior nota local não provou melhor desenvolvimento | Cotação adicional de desenvolvimento natural conhecido somente diagnóstica. Não somada ao score ativo nem tratada como dano garantido |
| Morto | Busca interrompe na mão desconhecida e avalia saída/descarte legal | Preservado; nenhum planejamento com identidades ocultas do Morto |
| Descarte | Carta Morta de Fish Eye ainda recebia valor de Joker utilizável; carta marcada que morreria podia receber preservação inadequada | Corrigidos valor da mão e oportunidade de descarte; empate prefere menos cartas mortas. Descarte canônico é considerado no prazo de Fish Eye/Olho do Falcão |
| Ataque Final | Esvaziar sem Morto exige prova canônica de finalização segura | Preservado, inclusive teste de sacrifício de canastra para vitória |
| Objetivos dos seis chefes | Motor determina progresso, penalidades, auxiliares e derrotas | Preservados. Auditor registra progresso e risco; não concede sucesso por ter Joker ou por supor ajuda do parceiro |
| Cooperação | Mão do parceiro não é observável; ações públicas sugerem interesse, não posse de carta | Preservada avaliação pública e separação de obrigações ainda abertas ao parceiro |
| Especial | Motor permite BOT beneficiário, mas proíbe BOT como ativador | Sem ativação automática: implementá-la contrariaria a regra vigente |

## Correções ativas e experimentos rejeitados

1. `strategyValue` deixa de valorar cartas Mortas persistentes de Fish Eye como cartas utilizáveis da mão.
2. `discardOpportunity` não protege indevidamente Joker morto nem a carta própria marcada por Fish Eye. Projeção do prazo considera o descarte verdadeiro nos casos relevantes. Empates usam quantidade de cartas mortas antes do desempate por ID, sem criar nova penalidade no motor.
3. A avaliação final diferencia carta natural de jogo limpo. A abertura para jogo já sujo é restrita à **última carta da mão** que seria descartada; continua dependendo de plano positivo e execução canônica. Mantém o limite anterior de três avaliações. O caso geral de encaixar cartas retidas continua uma oportunidade de planejamento, não uma correção generalizada declarada concluída.
4. Auditor somente de leitura compara a decisão com candidatos adicionais e até seis contribuições conhecidas. O orçamento extra é separado: até 12 nós além do orçamento anterior. `extensionNodes`, `extensionBudget` e `totalNodes` tornam essa diferença explícita. No BOT ativo, `extensionBudget` é zero.

### O que falhou nas partidas reais

| Candidato de desenvolvimento | Amostra pareada | Achado | Decisão |
| --- | --- | --- | --- |
| Busca ampla, cotação futura ativa e redistribuição de candidatos | 60 pares, 403101–403110 | Vitórias 7→5; Nemesis 2→1 e Dimitrescu 1→0; Mortos e dano caíram em vários chefes | Rejeitado |
| Preservar busca anterior e adicionar orçamento extra | Mesmos 60 pares | Continuou perdendo vitórias de Banqueiro, Nemesis e Dimitrescu | Rejeitado como política ativa |
| Busca extra desligada, extensões genéricas no final | Mesmos 60 pares | Banqueiro 403109 passou de vitória a derrota; 7♥ entrou em jogo sujo após compra do Lixo, alterando o desenvolvimento posterior | Rejeitado |
| Resgatar qualquer carta destinada ao descarte | 60 pares de desenvolvimento + 30 pares 403201–403205 | Melhorou Nehelenia, mas Nemesis 403201: dano principal 1.575→1.355, cura 195→325 e HP final 1.120→1.470, apesar de +100 de dano auxiliar | Rejeitada essa extensão geral; restringida à última carta |

Esses resultados são desenvolvimento, não confirmação independente. As três primeiras rodadas piloto de 24 partidas também estão preservadas em `cooperative-deep-pilot`, `-ablation` e `-terminal-pilot`. Nenhum desses candidatos foi adotado por aumento agregado de vitórias.

## Casos reproduzíveis e auditoria automática

- **Nehelenia 403001, turno 40:** `deck_17` (5♦) tem contribuição legal no jogo sujo 7, com score de referência 16,25. O auditor a encontra. Ela não era o primeiro descarte ranqueado: a versão final não força seu uso só para satisfazer este caso. A lacuna de avaliação geral permanece documentada.
- **Banqueiro 403109:** o primeiro desvio do candidato de extensões genéricas foi 7♥ `deck_45`, após `drawDiscardFechado`. A versão final evita essa drenagem de cartas retidas.
- **Fish Eye:** testes dirigidos demonstram que um Joker morto não deve superar naturais conectadas no descarte e que descartar a carta marcada deve ser simulado antes de concluir que ela ficará morta.
- **Morto/última carta:** teste canônico mostra a contribuição natural em jogo sujo, em vez de descartar inutilmente a última carta; a nova mão é observada somente após execução real.
- **Jogo Espelhado:** as nove regressões anteriores continuam cobrindo escolha verdadeira/falsa, perda física, Desorientação, ausência de carta legal, bloqueios simultâneos, reload/undo/cancelamento e independência de `realSlot`.

`auditCooperativeDecision` informa plano escolhido, score sob a mesma referência, melhor plano **entre os candidatos avaliados**, dano imediato, desenvolvimento, custos de curinga/sacrifício, progresso de objetivos, risco de derrota e motivo. A cotação de desenvolvimento conhecido é uma aproximação diagnóstica descontada; não é uma probabilidade aprendida nem promessa de bônus futuro.

Classificações: ação que não passa na projeção canônica (`legality`), oportunidade de planejamento segundo referência limitada (`planning-opportunity`), escolha canônica obrigatória e ausência de dominância encontrada. “Melhor avaliada” não significa ótimo global ou decisão humana comprovadamente superior.

A análise verifica se a primeira contribuição sinalizada foi executada depois no mesmo turno. Sinalizações intermediárias atendidas pela revisão final **não são contabilizadas automaticamente como erros do BOT**. Os traços conservam os estados e as alternativas para inspeção.

## Validação final

**180 partidas completas, 90 pares válidos, zero pares excluídos**, com política congelada e sementes novas **403301–403315**, 15 por chefe e por versão. As coortes anteriores foram usadas para desenvolver/rejeitar candidatos e não são validação nova desta versão. Mesmos baralhos/hash em cada par; nenhuma partida foi substituída porque perdeu.

As quantidades de dano e Mortos abaixo são **totais das 15 partidas por versão**, não médias ou novos valores de balanceamento. Dano principal é dano de ataques efetivamente aplicado ao HP do chefe, separado de dano auxiliar, absorção e cura.

| Chefe | Vitórias antes→depois /15 | Dano principal antes→depois | Mortos antes→depois | Canastras finais S/L/R/AA antes→depois |
| --- | --- | --- | --- | --- |
| Banqueiro | 1→1 | 23.515→23.515 | 26→26 | 47/33/4/1→47/33/4/1 |
| Dominadora | 2→2 | 28.565→28.565 | 29→29 | 71/32/2/2→71/32/2/2 |
| Matriarca | 0→0 | 18.430→18.430 | 20→20 | 49/20/3/0→49/20/3/0 |
| Nehelenia | 1→1 | 17.290→19.825 | 19→24 | 46/15/1/1→45/22/4/0 |
| Nemesis | 3→3 | 26.095→26.095 | 30→30 | 70/38/3/5→70/38/3/5 |
| Dimitrescu | 0→0 | 17.110→17.110 | 24→24 | 56/35/4/3→56/35/4/3 |

**Vitórias totais: 7→7 em 90 partidas por política.** Os cinco chefes sem mudança observada também mantiveram dano auxiliar, cura, compras, itens e evolução final nesta coorte; isso não prova invariância em todas as sementes. Nehelenia melhorou dano em 2.535 e acesso a cinco Mortos, mas **Ás-a-Ás caiu de uma para zero** e houve troca de resultados individuais:

- **403301: vitória→derrota.** Primeiro desvio no turno inicial: a versão anterior descarta 5♠ `deck_4`, deixando 5♥ `deck_43` falhar na marca de Fish Eye; a corrigida descarta a carta marcada pelo fluxo canônico. Corrigir essa incoerência local não garantiu vitória posterior. A perda está preservada, não excluída da análise nem escondida pelo dano agregado.
- **403314: derrota→vitória.** Não compensa nem elimina automaticamente a regressão anterior.

Os motivos de derrota da Nehelenia passaram de 11 por cinco Espelhos e três por esgotamento para 14 por cinco Espelhos. Os sete resultados positivos totais e a pequena amostra não demonstram melhora geral, nem permitem estimar taxa humana. O pacote amplo continua rejeitado; as correções locais não equivalem a aprovação estratégica do BOT.

### Decisões, recursos e desempenho

- **108 estados amostrados** por chefe/política/fase/tipo de decisão; 11 oportunidades sinalizadas pelo auditor. Todas as primeiras contribuições sinalizadas foram realizadas depois no mesmo turno. Não são 11 erros comprovados, nem auditoria exaustiva de todas as decisões.
- Nas coortes anteriores, Matriarca 403201/turno40 e Nemesis 403201/turno54 ainda exibiram oportunidades não atendidas; estados e notas permanecem nos JSON. Nenhuma melhoria futura foi declarada só porque o candidato adicional recebeu nota maior.
- Nehelenia: curinga efetivamente jogado 65→72; 2 natural 31→31; eventos de construção limpa concluída que terminou suja 2→1. Sujar uma construção não foi automaticamente classificado como erro: exceções canônicas continuam possíveis.
- Dimitrescu: **122 itens efetivamente usados em cada política**, dano auxiliar 8.536 em ambas. Nemesis: dano auxiliar 5.585 e cura principal 1.200 em ambas. Ativações automáticas do Especial: zero, conforme restrição vigente.
- P95 do planejamento, em ms, antes→depois: Banqueiro **33,0→37,9**, Dominadora **269,0→266,5**, Matriarca **42,0→41,0**, Nehelenia **34,3→53,5**, Nemesis **85,9→95,3**, Dimitrescu **65,1→64,8**. Nehelenia teve máximo **53,8→353,6 ms**, custo real da projeção adicional do descarte. Dominadora ainda tem máximo **12,22→11,08 s**, limitação já presente na referência. Não declarar desempenho resolvido em dispositivos reais.

Tempos incluem instrumentação de traços em ambas as políticas e concorrência de workers; não são latência de Firebase nem benchmark de tablet. Dano, cura, HP final, causas, categorias, compras, itens, planos e tempos individuais estão em `cooperative-deep-final-holdout-15.json`/`.analysis.json`; resumo em `cooperative-deep-final-summary.json`. Métricas de `decisions` contam **planos escolhidos**, que podem ser recalculados; `observed` reconstrói ações físicas por ID para não confundir planos com gastos reais. Categorias finais são exclusivas; evoluções não somam bônus completos outra vez.

Suíte completa da versão final: **1.661 testes, 1.657 aprovados, zero falhas e quatro ignorados históricos**, em 97 arquivos. Log: `metrics/cooperative-deep-final-tests.log`. Os 16 testes novos não são somados outra vez ao total. O estado inicial real de 403301 também está congelado como fixture, confirmando descarte canônico sem usar o resultado futuro da partida na decisão.

## Especial: restrição confirmada

`getBossSpecialUseStatus` em `js/boss/boss-engine.js` e `consumeBossSpecial` em `js/boss/boss-special.js` exigem ativador humano e retornam “Um humano da equipe deve escolher quem recebe as cartas.” O beneficiário pode ser BOT. Seis regressões confirmam essa condição sem mutação.

`inspectCooperativeSpecial` consulta a regra real, não remove `isBot`, não troca o nome do jogador e não simula um humano. Por isso zero ativações automáticas não foi rotulado como bug estratégico nem contornado. Mudar essa regra requer decisão explícita em outra tarefa.

## Reprodução e arquivos

No workspace, usando Node com suporte a `registerHooks` (a execução registrada usou Node 24.22.1):

```powershell
node scripts/verificar_suite_chefes.mjs --all
node scripts/cooperative-deep-validation.mjs --count=15 --start=403301 --output=docs/metrics/cooperative-deep-final-holdout-15.json
node scripts/cooperative-deep-analysis.mjs docs/metrics/cooperative-deep-final-holdout-15.json --audit
node scripts/cooperative-deep-summary.mjs
```

O comando de validação sobrescreve o arquivo de saída indicado; escolher outro nome para preservar esta rodada. Arquivos de traços são separados por nome da rodada.

- Produção: `js/boss/boss-bot-strategy.js`; a alteração de `boss-bot.js` relativa à avaliação final foi revertida ao fluxo anterior nesta revisão.
- Testes: `tests/cooperative-deep-strategy.test.mjs`, loader “before” e snapshots em `tests/fixtures/cooperative-deep-before-*`. Os snapshots “before” incluem o conserto anterior do espelho.
- Auditoria/execução: `scripts/cooperative-deep-validation.mjs`, `cooperative-deep-analysis.mjs`, `cooperative-deep-summary.mjs`; instrumentação de estados/decisões em `scripts/canastra-hp-battle.mjs`.
- Evidências: `docs/metrics/cooperative-deep-*.json`, traços comprimidos `cooperative-deep-raw/<rodada>/`. Há snapshot textual da primeira política ampla rejeitada em `tests/fixtures/cooperative-deep-rejected-*`.
- Referências de retomada atualizadas: handoff, guia, especificação e checklists. Relatórios históricos e alterações anteriores do workspace preservados.

As batalhas usam baralho físico de 108 cartas, mesma semente e hash do baralho nas duas políticas, motor/`botEngine` reais, Mortos, Lixo, itens, habilidades e finalização. Conservação das cartas é verificada nos commits. DOM, áudio, rede e esperas visuais são substituídos por adaptadores sem efeitos; isso não valida Firebase autenticado, desempenho no tablet nem humanos.

Não houve mudança de regras, HP, bônus, limites de recursos, bots normais, Dominação, Amigas, interface ou assets. Nenhum commit, push ou deploy.
