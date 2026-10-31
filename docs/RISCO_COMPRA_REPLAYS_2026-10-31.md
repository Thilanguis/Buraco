# Validação curta do risco da compra — 31/10/2026

**Conclusão: efeito misto, com regressão importante no Nemesis 403311. A referência pré-compra deve ser preservada, mas sua correção isolada não demonstrou melhora geral destes replays.**

Foram executadas exatamente **12 partidas completas: seis pares**, sem sementes adicionais e sem contar duas vezes a Dominadora 403302, que contém os estados dos turnos 52 e 58. Mesmas regras e hash do baralho por par, todas completas. Baseline exclusivo `tests/clean-lixo-before-loader.mjs`: versão anterior à correção pré-compra, incluindo Jogo Espelhado, Fish Eye e prioridade de vitória imediata. A proteção de dez cartas continua retirada.

## Resultado até o final

Todos os pares tiveram Lixo→Monte como primeira divergência. Dano é ataque efetivamente aplicado ao HP principal; HP final também reflete curas e outros efeitos, por isso não é seu simples complemento. Ambos pegaram os dois Mortos em todas as partidas. Todas terminaram em derrota nas duas versões; isso não torna equivalentes os resultados estratégicos.

| Chefe/semente | Primeiro turno divergente | Dano antigo→corrigido | HP final antigo→corrigido | Canastras finais S/L/R/AA antigo→corrigido | Fim antigo→corrigido |
| --- | ---: | --- | --- | --- | --- |
| Lady 403301 | 47 | 1.285→1.260 | 1.190→1.384 | 4/3/0/0→3/4/0/0 | Esgotamento→esgotamento |
| Dominadora 403302 | 52 | 1.865→2.045 | 1.900→1.760 | 7/1/0/0→7/2/0/0 | Ambos dominados→esgotamento |
| Dominadora 403304 | 48 | 1.470→2.160 | 1.550→1.425 | 6/0/0/0→7/0/1/0 | Ambos dominados→ambos dominados |
| Nemesis 403308 | 63 | 965→1.435 | 1.770→1.300 | 4/2/0/0→5/4/0/0 | Esgotamento→esgotamento |
| Nemesis 403309 | 40 | 1.655→1.555 | 845→1.155 | 4/3/0/0→4/4/0/0 | Infecção máxima→esgotamento |
| **Nemesis 403311** | **65** | **1.985→825** | **570→1.730** | **5/1/0/1→4/1/0/0** | **Esgotamento→esgotamento** |

Há sinais favoráveis em três pares (Dominadora 403302/403304, Nemesis 403308), desfavoráveis na Lady e no Nemesis 403311, e troca mista no Nemesis 403309: evita Infecção máxima e dura mais, mas termina com menos dano e mais HP no chefe. Não reduzir isso a um score agregado ou contar mais Limpas como sinônimo de melhor batalha.

## Recursos após a primeira divergência

L/M são **cartas recebidas do Lixo/Monte**, não número de compras. Turnos restantes = turnos totais processados menos o índice inicial, que começa em zero; incluem o turno divergente. Os números abaixo são observação posterior do replay, não previsão fornecida ao planejador.

| Par | L/M antigo→corrigido | Turnos restantes antigo→corrigido | Monte final antigo→corrigido |
| --- | --- | --- | --- |
| Lady 403301 | 3/20→0/20 | 21→20 | 0→0 |
| Dominadora 403302 | 10/18→21/22 | 20→24 | 4→0 |
| Dominadora 403304 | 17/9→32/24 | 13→28 | 16→1 |
| Nemesis 403308 | 11/9→19/9 | 10→11 | 0→0 |
| Nemesis 403309 | 22/19→21/31 | 22→33 | 12→0 |
| Nemesis 403311 | 37/1→0/1 | 2→1 | 0→0 |

Sacrifícios observados de canastras concluídas: Lady 1→0; Dominadora 403302 2→1; Dominadora 403304 1→1; Nemesis 403308 1→0; Nemesis 403309 1→0; Nemesis 403311 1→0. São eventos, não provas de erro: o último sacrifício era estrategicamente útil.

Penalidades/pressão: Lady terminou com Sede 46→79 e cura principal acumulada 591→760; Nemesis 403308 com Infecção 64→68 e cura 235→235; Nemesis 403309 com Infecção 100→64 e cura 0→210; Nemesis 403311 com Infecção 54→70 e cura 55→55. Na Dominadora, `danger` genérico não representa as barras individuais; os motivos canônicos de derrota e os eventos de ordens devem ser usados. Eventos e evoluções completos estão nos traços e no JSON de resumo.

## Nemesis 403311/65: regressão demonstrada

O prefixo das ações é igual até o turno 65: uma carta na mão, dois Mortos usados, Monte com uma carta, Lixo com 37, chefe com 1.730 HP. Assim, este é um confronto direto do estado investigado, sem atribuir a ele efeitos de uma divergência anterior.

- **Antigo:** pega 37 cartas e sacrifica a Limpa A♦–9♦. No mesmo turno, o motor registra `simple→asas` com bônus de **1.000**, e `simple→limpa` com bônus de **200** em outros jogos. A contribuição que suja a Limpa concede bônus zero. Após a divergência, causa **1.160 de dano principal adicional**; o chefe termina com 570 HP.
- **Corrigido:** compra a última carta do Monte e não produz dano principal adicional antes do encerramento por recursos esgotados. O chefe permanece com 1.730 HP. Evita sujar uma Limpa, mas deixa de formar a Ás-a-Ás que existia no caminho antigo.
- A carta real do Monte foi usada somente pelo executor do replay. O planejador recebeu apenas sua informação observável normal. Não se codificou a carta oculta nem a semente na política.

**Erro contextual identificado:** a compra do Lixo é avaliada com continuações curtas, que não capturam toda a conversão de uma mão pública grande em contribuições naturais longas. O BOT conhece as cartas do Lixo, mas a avaliação da compra não consegue valorar o mesmo encadeamento que o planejador de jogadas executa depois. O custo de capital supera o ganho reconhecido pela busca curta; o encerramento próximo por esgotamento agrava essa omissão.

Não é necessário conhecer a carta do Monte para identificar o risco público: comprá-la esgota os recursos disponíveis, enquanto a pilha conhecida oferece material para continuar atacando. Isso não significa proibir Monte sempre que restar uma carta: ainda pode existir vitória naquela compra. Também não justifica restaurar a derrota pré-compra fictícia.

## Decisão técnica

**Não recomendo tratar a correção isolada como melhora estratégica geral.** Preservar a correção da referência, conforme solicitado, mas a próxima intervenção deve fazer a avaliação de compra reconhecer **contribuições naturais longas comprovadamente disponíveis após receber a pilha**, incluindo suas consequências canônicas e o risco de esgotamento. Essa é uma lacuna concreta, distinta de criar novos pesos genéricos ou proteger Limpas absolutamente.

Nenhuma nova política foi implementada nesta validação: já foram consumidas as 12 execuções autorizadas, e uma alteração contextual adicional não teria comparação completa sob esse orçamento. A produção local permanece com a referência pré-compra corrigida e todas as correções anteriores preservadas; a regressão está documentada, não ocultada nem declarada resolvida.

## Evidências e reprodução

- `docs/metrics/purchase-risk-replays.json`: 12 resultados, hashes de política/motor/baseline.
- `docs/metrics/purchase-risk-summary.json`: primeira divergência, estado observável, dano/cura, HP, recursos, Mortos, categorias e evoluções.
- `docs/metrics/purchase-risk-raw/named-six/`: traços completos antes/depois.
- Instrumentação pequena: `scripts/purchase-risk-replays.mjs` reaproveita o worker existente; `scripts/purchase-risk-summary.mjs` agrega os mesmos arquivos.

`node scripts/purchase-risk-summary.mjs` reanalisa sem executar partidas. `node scripts/purchase-risk-replays.mjs` executa outras 12 partidas e sobrescreve sua saída; não foi repetido nesta tarefa. Não houve nova suíte completa, pois nenhum código de produção foi alterado.

Sem mudanças de regras, balanceamento, bots normais ou Especial. Sem branch, worktree, commit, push ou deploy.
