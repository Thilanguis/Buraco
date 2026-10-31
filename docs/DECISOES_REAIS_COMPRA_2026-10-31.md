# Compra do BOT: correção observada — 31/10/2026

## Causa e alteração

Retirada exclusivamente a proteção de dez cartas. Antes de prosseguir, `git diff --no-index` confirmou identidade entre a estratégia revertida e `tests/fixtures/clean-lixo-before-strategy.txt` (SHA-256 `6c3fb7c32931c76c07b874d75e48eb777911b2253ed3786150447ce0e1904087`). O teste dessa política retirada foi arquivado em `tests/fixtures/clean-lixo-policy-retired.txt`, sem manter expectativas obsoletas na suíte ativa. Jogo Espelhado, Fish Eye, vitória imediata e demais correções anteriores permanecem intactos.

**Erro real comum aos sete estados:** uma carta na mão, dois Mortos usados, compra ainda obrigatória. `rankBossDiscardPickups` chamava a projeção de fim de turno que tentava descartar a última carta **antes de comprar**, provocando um Ataque Final insuficiente fictício. Assim, todas as compras do Lixo pareciam salvar uma derrota, com vantagem heurística perto de 100 mil pontos, mesmo sem emergência real. Essa vantagem eclipsava o custo já existente de sujar a Limpa.

Correção de critério, não de peso: somente nessa referência de compra, chamar `deadlineProjection(s,botIndex,{planDiscard:false})`. Mantém a avaliação dos prazos reais do chefe, mas não inventa o descarte pré-compra. A identidade da carta do Monte permanece desconhecida; não é simulado sucesso garantido de suas futuras jogadas. O motor e as ações legais não foram alterados.

## Sete estados: observação e julgamento estratégico

Todas as construções eram Limpas. Os dois Mortos já tinham sido conquistados em todos os casos. A mesa inteira, os IDs/cartas da mão, Lixo, obrigações, alternativas legais e consequências constam de **`docs/metrics/real-purchase-details.json`**; não foram consultadas faces do Monte ou da mão do parceiro.

| Chefe / semente / turno | Mão observável | Construção sacrificada | Lixo: cartas / restantes após a jogada inicial | Dano principal inicial | Julgamento da compra antiga |
| --- | --- | --- | --- | --- | --- |
| Lady / 403301 / 47 | 2♠ | 4♠–Q♠, 9 cartas | 3 / 2 | 25 | Inconclusiva: poucas cartas, mas recupera 4♦ marcado; Marca Carmesim precisa ser considerada |
| Dominadora / 403302 / 52 | Joker | 3♦–9♦, 7 | 4 / 3 | 30 | Provavelmente ruim: perde construção natural por ganho modesto; Separação não prova derrota inevitável |
| Dominadora / 403302 / 58 | 2♥ | 3♠–J♠, 9 | 6 / 5 | 20 | Inconclusiva: perde elegibilidade natural, mas recebe Q♠ e outras cartas utilizáveis; avaliar recuperação do curinga exige cuidado |
| Dominadora / 403304 / 48 | 2♥ | 5♠–A♠, 10 | 7 / 6 | 15 | Provavelmente ruim: sacrifica construção avançada sem a emergência que o score anunciava; há 25 cartas no Monte |
| Nemesis / 403308 / 63 | 2♣ | 7♦–A♦, 8 | 11 / 10 | 15 | Inconclusiva: Extermínio exige dano e contribuição do parceiro; ganho de mão relevante, sem prova de superioridade global |
| Nemesis / 403309 / 40 | Joker | A♠–7♠, 7 | 3 / 2 | 30 | Provavelmente ruim: mão cresce pouco, Monte tem 31 cartas; falhar Caçada a partir de Infecção 20 não prova derrota |
| Nemesis / 403311 / 65 | 2♣ | A♦–9♦, 9 | 37 / 36 | 20 | Justificável como tentativa de prolongar recursos: só uma carta no Monte; rejeitar essa compra traz risco importante |

Esses julgamentos são estimativas estratégicas, **não erros certificados de ótimo global**. Nos sete estados, não foi encontrada uma compra legal do Lixo com sacrifício zero entre os candidatos avaliados. A alternativa preservadora é comprar do Monte; isso é legal, mas seu dano futuro é desconhecido.

Perda de oportunidade: a construção Suja deixa de evoluir naturalmente para Real/Ás-a-Ás enquanto permanecer assim. Depois da Limpa, os incrementos possíveis são +300 e +500; **800 é um teto de bônus, não dano esperado perdido**. Com apenas Joker/2 na mão, nenhum caso apresenta uma evolução natural pronta que garanta esses bônus. Há ainda a possibilidade de preencher lacunas/recuperar curinga no fluxo real; não declarar a perda irreversível sem avaliar essa sequência.

## Replays antes/depois

**Sete escolhas passaram de Lixo para Monte**, preservando as sete construções nessa decisão inicial, sem limites de comprimento ou nova penalidade. O descarte pré-compra deixou de gerar uma falsa derrota nos sete casos.

Scores das melhores compras, depois: aproximadamente −694, −701, −686, −713, −599, −693 e −168, respectivamente; antes estavam em torno de +99 mil. Esses números explicam a mudança, não certificam superioridade estratégica.

Consequência canônica imediata: a Limpa não é sujada pela compra, e a compra normal do Monte continua obrigatória. Abrem-se mão de 25/30/20/15/15/30/20 de dano da contribuição inicial do Lixo, além das cartas públicas daquela pilha. **Não é correto somar isso como perda líquida de 155**, pois ainda haverá compra e jogadas com cartas desconhecidas do Monte.

Riscos concretos: falhar objetivos que o Lixo ajudaria a cumprir, perder uma pilha rica, esgotar o Monte ou ignorar uma recuperação natural possível. O caso 403311/65 é a maior ressalva: preservar a Limpa ali pode ser uma escolha pior, apesar da referência anterior estar tecnicamente errada. O patch corrige a referência inválida; não declara todas as sete decisões novas como melhores na partida inteira.

## Validação econômica

Somente **24 partidas completas / 12 pares**, sementes inéditas **406101–406102**, duas por chefe/versão. Mesmos baralhos por par, motor e regras reais; zero pares excluídos. Baseline exclusivo existente de antes da proteção retirada corresponde exatamente à estratégia imediatamente anterior a esta correção de referência.

| Chefe | Vitórias antes→depois /2 | Dano principal | Mortos | Categorias finais S/L/R/AA antes→depois |
| --- | --- | --- | --- | --- |
| Banqueiro | 0→0 | 1.025→1.025 | 0→0 | 2/1/0/0→2/1/0/0 |
| Dominadora | 0→0 | 3.485→3.555 | 4→4 | 10/4/0/0→9/3/1/0 |
| Matriarca | 0→0 | 2.210→2.210 | 2→2 | 3/0/0/1→3/0/0/1 |
| Nehelenia | 0→0 | 1.265→1.265 | 1→1 | 1/2/0/0→1/2/0/0 |
| Nemesis | 0→0 | 2.985→2.985 | 4→4 | 6/6/0/0→6/6/0/0 |
| Lady | 0→0 | 690→690 | 4→4 | 8/2/0/0→8/2/0/0 |

Mudança observada na partida **Dominadora 406102**: primeira divergência na ação 82 do traço, compra do Lixo (6♦ usado com 2♠ na mesa) → compra do Monte. Dano dessa partida 1.940→2.010; categorias 4/3/0/0→3/2/1/0. Isso registra uma Real adicional, **não prova que uma Limpa sacrificada tenha sido salva naquela primeira divergência**. Os cinco outros chefes e Dominadora 406101 mantiveram seus totais.

Não houve perda de vitória na amostra; todos os resultados foram derrotas em ambas as políticas. Nenhum evento de sujar canastra concluída ocorreu nas duas versões dessa coorte, portanto não alegar redução de sacrifícios nas 24 partidas. A evidência direta de preservação está nos sete replays; a coorte nova mostra apenas um pequeno ganho observado e ausência de regressão nos totais medidos. Isso não homologa competência geral.

Suíte completa após estabilizar: **1.676 testes, 1.672 aprovados, zero falhas, quatro ignorados históricos**, 99 arquivos. Sete novas regressões usam os sete estados reais, comprovando ausência da derrota fictícia e mudança de compra sem mutação do estado. O total diminuiu pela retirada dos nove testes da política rejeitada e adição dessas sete regressões.

## Arquivos e próxima hipótese

- Produção: apenas `js/boss/boss-bot-strategy.js`: remoção da proteção rejeitada e ajuste da referência pré-compra.
- Teste: `tests/boss-purchase-baseline.test.mjs`; teste antigo arquivado como texto.
- Instrumentação reutilizada: `scripts/clean-lixo-seven.mjs` ganhou `--investigate` e `--output`.
- Evidências: `docs/metrics/real-purchase-details.json`, `real-purchase-seven-after.json`, `real-purchase-battles.json`/`.analysis.json`, `real-purchase-suite.log` e traços `real-purchase-raw/`.

**Próxima hipótese concreta**, sem implementar nesta rodada: comparar a oportunidade do Monte com o Lixo após uma compra desconhecida, considerando explicitamente esgotamento de recursos e planos de recuperação natural do curinga. Isso evita tanto a falsa emergência antiga quanto a conclusão simplista de que preservar sempre é melhor. Priorizar o estado Nemesis 403311/65 se essa hipótese for trabalhada.

Sem branch, worktree, commit, push ou deploy. Nenhuma regra, chefe, HP, habilidade, bônus, Especial, bot normal, Dominação ou Amigas foi alterada.
