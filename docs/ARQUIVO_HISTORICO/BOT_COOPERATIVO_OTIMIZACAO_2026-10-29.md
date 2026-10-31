# BOT cooperativo — diagnóstico e otimização de 29/10/2026

## Entrega e escopo

Correções locais na política do `BossBuracoBot`, preservando o motor, HPs, dano, habilidades, baralho, Mortos, itens e dez Flores. Nenhum código de interface, áudio, animação, BOT clássico, Duplo Morto, Dominação ou Amigas foi alterado. Sem commit, push, deploy ou escrita no Drive.

**Resultado final:** 1.636 testes executados, 1.632 aprovados, zero falhas e quatro ignorados históricos. Amostra confirmatória: **24 partidas completas**, duas sementes por chefe em cada política, sem erros, censura, timeout ou travamento. Os replays de diagnóstico e os testes no mesmo estado são evidências separadas, não partidas adicionais da amostra estatística.

Dados: [partidas, versões e tempos individuais](../metrics/bot-cooperativo-otimizacao-2026-10-29.json) e [agregados, 90 casos dirigidos e diagnóstico histórico](../metrics/bot-cooperativo-otimizacao-evidencias-2026-10-29.json).

## Versões e correções dos testes

Há três políticas distintas; não misturar seus resultados:

1. **Lote A:** base anterior ao horizonte, reproduzida pelo loader já existente `tests/boss-cooperative-oct29-baseline-loader.mjs`.
2. **Antes desta otimização:** horizonte entregue anteriormente, congelado nos dois arquivos `tests/fixtures/boss-cooperative-pre-optimization-*.txt`, carregados por `tests/boss-cooperative-pre-optimization-loader.mjs`.
3. **Depois:** código atual, com as correções deste relatório. A comparação final usa 2 contra 3, com o mesmo motor atual nas duas versões.

As versões do Drive foram encontradas na pasta de testes e lidas pelo conector. Após normalizar quebras de linha, as três já eram iguais às locais: [laboratório](https://drive.google.com/file/d/1P1TxRRAVsxMRjGBeQdFRQzNUm2KHhozg/view), [pacote](https://drive.google.com/file/d/1YvaUnWNY2fUlLFQnafjLYYupq5pi00I2/view) e [P0](https://drive.google.com/file/d/1dEb7deRKY9Hc4WnVLwcyUSaDUuWhStD1/view). Não houve sobrescrita de trabalho posterior.

A primeira suíte deste lote teve 1.624 aprovações, uma falha e quatro ignorados. O teste do laboratório ainda esperava rejeição de `persistent_corpse` na fase 1. O cenário contém um persistente, um cadáver e espaço para outra invasão; a remoção do limite por fase torna essa invasão legítima. Foi retirada somente essa expectativa antiga. `phase_cap`, com os três persistentes, continua exigindo fallback em todas as fases. Nenhuma regra foi modificada para fazer o teste passar.

## Nehelenia — reconstrução da semente 290002

| Política | Resultado | Turnos | HP final | Dano principal aplicado | Mortos | Suja/Limpa/Real/Ás-a-Ás finais |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Lote A, replay histórico | Vitória | 65 | 0 | 2.400 | 1 | Ver JSON histórico |
| Horizonte anterior | Cinco Espelhos | 64 | 915 | 1.485 | 1 | 6/1/0/0 |
| Otimizada | Vitória | 62 | 0 | 2.400 | 2 | 5/1/0/1 |

### Decisão comprovada no mesmo estado

No turno 15 do horizonte anterior, o padrão público era **uma carta**. O BOT tinha Q♠ (`deck_11`) para uma extensão legal do jogo de Espadas. As combinações maiores ocupavam o shortlist ordenado pelo valor aproximado da construção e excluíam essa solução curta.

Reexecutando a geração de candidatos do próprio `BossBuracoBot` sobre o mesmo estado público, antes de qualquer aplicação:

- Antes: escolhe quatro cartas de Copas, com Q♠ como continuação, total de cinco cartas; score 48. A projeção já mostrava Mundo do Espelho 12.
- Depois: escolhe somente Q♠; score 55,665888. A projeção mantém Mundo do Espelho em zero.

O erro era perder a alternativa antes da avaliação completa, não falta de dano ou mudança de regra. A correção reserva até quatro vagas para contribuições com a quantidade exata ainda devida em **qualquer** Siga o Reflexo. Essa alternativa continua competindo por score: uma vitória canônica ou outro benefício realmente superior pode prevalecer. Não existe condição por semente.

Também havia uma lacuna de prazo: encerrar somente o turno próprio deixava sem custo algumas obrigações que apenas esse jogador podia cumprir, mas cuja cobrança ocorria ao fim da rodada. Agora Jogo Espelhado, Prisão e lados exclusivos do Laço do Tigre usam um cenário canônico de encerramento em uma cópia para calcular a responsabilidade ainda pendente. O estado projetado principal não declara falha/derrota do parceiro nem consulta sua mão.

O histórico anterior acumulou punições de Siga o Reflexo, Prisão, Laço e escolhas do Espelho do Lixo; obteve apenas um alívio de Limpa antes da derrota. Nem toda punição era evitável: havia Reflexos Mortos bloqueados e escolhas de ilusão sem garantia de acerto. Não foi encontrado fundamento para declarar que pegar o Morto, por si só, era o bug. A correção não força nem adia Mortos artificialmente.

Experimentos intermediários com prioridade ampla para extensões naturais e cobrança pessimista do primeiro jogador de Siga o Reflexo pioraram o trajeto desta semente e foram descartados. A versão entregue limita as mudanças às falhas gerais demonstradas, preservando a incerteza legítima do parceiro. A vitória final não é critério suficiente de qualidade isoladamente; o teste no mesmo estado demonstra a decisão corrigida.

## Dominadora — reconstrução da semente 290001

| Política | Resultado | Turnos | HP final | Dano principal aplicado | Mortos | Cura observada da chefe |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Lote A, replay histórico | Recursos esgotados | 73 | 1.480 | 1.950 | 2 | Ver JSON histórico |
| Horizonte anterior | Dois jogadores dominados | 66 | 995 | 2.510 | 2 | 705 |
| Otimizada | Recursos esgotados | 74 | 690 | 2.545 | 2 | 435 |

A Etiqueta foi cumprida nos turnos 18, 22 e 43 do horizonte anterior. O registro não sustenta atribuir essa derrota a uma falha da reserva de naipe. A resistência das canastras também reduziu barras; não foi removida ou ignorada.

O problema comprovado foi a Escolha Forçada: `feed_specific_meld` recebia **0,86 de chance fixa**, independentemente de haver contribuição legal conhecida. Foram aceitas ordens nos turnos 54 e 58. Nos turnos de cumprimento, a mão tinha duas cartas e as opções não passavam pela regra existente de saída segura sem Morto/sem Ataque Final letal. As duas ordens falharam:

- Turno 55: cobrança de 16 pontos, sendo 14 na barra própria e 2 de transbordamento; havia também o custo de aceitar.
- Turno 59: cobrança de 16 transferida ao parceiro já pressionado; o custo de aceitar também transbordou.

Não se trata de proibir Joker. A nova análise testa contribuição conhecida no alvo, restrições, validade da sequência, evolução real de categoria e saída segura. Verifica uma carta e até 120 pontes de duas cartas. Usa pesos 0,9 para uma saída conhecida, 0,8 para ponte conhecida, 0,1 quando depende de uma compra desconhecida e 0,5 para snapshot diagnóstico incompleto. **São pesos heurísticos, não probabilidades empiricamente calibradas.**

As decisões continuam comparando custo de obedecer, falhar, aceitar punição direta, barra própria e transbordamento. Os testes incluem a situação em que é melhor assumir uma chance de ordem para evitar uma punição direta letal; não foi criado veto absoluto.

Posse permanece canônica: a evolução/liberação continua repondo somente dano suspenso. Nesta partida, a cura observada caiu de 705 para 435, e a parcela de reposição de Posse de 525 para 255. Isso resulta do novo trajeto de decisões; nenhuma cura, dano ou regra de Posse foi nerfada. A partida ainda foi perdida por recursos: não foi anunciada uma solução geral da Dominadora.

## Amostra final dos seis chefes

Sementes 290001 e 290002 em ambas as políticas. Os hashes dos baralhos coincidem em cada par. Todos os 24 resultados são terminais legítimos. Cada célula mostra **antes → depois**; dano é dano efetivo no chefe principal, separado dos auxiliares/proteções.

| Chefe / semente | Dano principal | HP final | Mortos | Turnos | Resultado |
| --- | ---: | ---: | ---: | ---: | --- |
| Banqueiro / 290001 | 1.970 → 1.970 | 680 → 680 | 2 → 2 | 50 → 50 | Dívida máxima → igual |
| Banqueiro / 290002 | 700 → 700 | 1.950 → 1.950 | 0 → 0 | 40 → 40 | Dívida máxima → igual |
| Dominadora / 290001 | 2.510 → 2.545 | 995 → 690 | 2 → 2 | 66 → 74 | Dois dominados → recursos esgotados |
| Dominadora / 290002 | 1.855 → 1.855 | 1.125 → 1.125 | 2 → 2 | 66 → 66 | Dois dominados → igual |
| Matriarca / 290001 | 2.615 → 2.615 | 25 → 25 | 2 → 2 | 50 → 50 | Flores máximas → igual |
| Matriarca / 290002 | 1.850 → 1.850 | 960 → 960 | 2 → 2 | 66 → 66 | Flores máximas → igual |
| Nehelenia / 290001 | 1.930 → 1.930 | 470 → 470 | 2 → 2 | 52 → 52 | Cinco Espelhos → igual |
| Nehelenia / 290002 | 1.485 → 2.400 | 915 → 0 | 1 → 2 | 64 → 62 | Cinco Espelhos → vitória |
| Nemesis / 290001 | 2.540 → 2.540 | 0 → 0 | 2 → 2 | 51 → 51 | Vitória → igual |
| Nemesis / 290002 | 1.790 → 1.790 | 750 → 750 | 2 → 2 | 66 → 66 | Infecção máxima → igual |
| Dimitrescu / 290001 | 1.550 → 1.550 | 1.090 → 1.090 | 2 → 2 | 68 → 68 | Recursos esgotados → igual |
| Dimitrescu / 290002 | 1.785 → 1.785 | 1.138 → 1.138 | 1 → 1 | 84 → 84 | Recursos esgotados → igual |

| Métrica agregada, 12 partidas por política | Antes | Depois |
| --- | ---: | ---: |
| Dano individual contabilizado | 8.890 | 9.005 |
| Bônus incrementais contabilizados | 17.200 | 18.100 |
| Dano efetivo no chefe principal | 22.580 | 23.530 |
| Dano efetivo em auxiliares | 2.730 | 2.730 |
| Absorção registrada | 510 | 510 |
| Overkill registrado | 579 | 604 |
| Cura observada do chefe | 4.017 | 3.747 |
| Mortos conquistados | 20 | 21 |
| Sujas / Limpas / Reais / Ás-a-Ás finais | 43 / 24 / 6 / 5 | 44 / 23 / 6 / 6 |
| Turnos | 723 | 729 |
| Vitórias observadas de BOT | 1 | 2 |

Categorias finais são exclusivas por jogo físico; evoluções e bônus concedidos estão em `evolution`, sem somar novamente categorias inteiras. Cartas e bônus contabilizados não devem ser igualados à perda de HP: há proteção, alvos auxiliares, supressão, cura, dano suspenso/reposto, itens e Ataque Final. O JSON mantém esses canais separados. A cura observada inclui reposição de Posse; os eventos de cura explícita também aparecem separadamente. Valores maiores que o HP inicial podem resultar de cura, não de aumento de HP.

Não houve piora do resultado terminal nos outros dez pares desta amostra, mas isso **não prova melhoria uniforme em sementes novas**. As 90 decisões dirigidas por política preservaram as 18 extensões naturais finais, zero escolhas de sujar a canastra protegida e 18 planos de acesso a Morto nos casos dedicados. Não confundir esses casos construídos com batalhas completas.

## Desempenho e limites ainda visíveis

Medição final em processos isolados, políticas alternadas por semente, sem a suíte de testes concorrente. Runtime/CPU e hashes estão no manifesto. O tempo de partida mede `battle()`, exclui a inicialização do processo filho; a execução do lote inteiro inclui essa inicialização. `Date.now()` determinístico atende ao motor, enquanto `performance.now()` e CPU medem custo real.

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Tempo somado das 12 partidas | 92,07 s | 65,52 s |
| CPU somada das partidas | 103,00 s | 75,97 s |
| Mediana de `planBossTurn` | 28,43 ms | 18,90 ms |
| P95 de `planBossTurn` | 164,21 ms | 73,19 ms |
| Pior `planBossTurn` | 2.149,07 ms | 2.356,10 ms |
| Mediana do processamento de turno inteiro | 52,16 ms | 36,85 ms |
| P95 do processamento de turno inteiro | 381,95 ms | 244,93 ms |
| Pior turno inteiro | 6.324,22 ms | 5.646,64 ms |
| Mediana dos 90 casos dirigidos | 2,48 ms | 1,75 ms |
| P95 dos 90 casos dirigidos | 9,45 ms | 6,67 ms |
| Pior caso dirigido | 17,88 ms | 18,23 ms |

Redução de **28,8% no tempo total** e **55,4% no P95 do planejamento** nesta amostra. Não houve melhora garantida do pior caso: Dominadora 290002 ainda produziu uma decisão de 2,36 s e um turno de 5,65 s. Há loops de candidatos/descartes e validações que continuam caros em mãos/mesas grandes. O teto de operações não equivale a um teto de tempo. O arquivo de evidências identifica os picos por chefe/semente. Não declarar fluidez em tablet com base nesses números.

O perfil apontou cópias/serialização como custo dominante. Alterações aplicadas:

- Cópia recursiva de estados já sanitizados, mantendo independência de todos os objetos/arrays, sem serializar repetidamente eventos e cartas.
- Uma sanitização e um baseline por decisão; projeções privadas não repetem a barreira pública já aplicada.
- Reuso das raízes e seus prefixos; bônus naturais dos passos seguintes passam pela mesma contabilidade da comparação final.
- Reuso da aquisição/jogada obrigatória do Lixo na análise de continuações, sem repetir compra/reação em outra cópia.
- Orçamento adaptativo de 12/16/24 nós adicionais, com profundidade máxima três; pressão crítica mantém 24.
- IDs de eventos conhecidos calculados uma vez por decisão. Nenhum cache sobrevive a compra real, snapshot, undo, reload ou troca de turno.

O harness desativa apenas DOM, áudio, rede, pacing e Worker de candidatos. Usa o BOT e os métodos reais de `app.js` com o motor verdadeiro. Não mede Firebase autenticado, latência de rede, Web Worker de navegador ou hardware físico. Os testes de conservação verificam 108 cartas/108 IDs e jogos legais em commits/turnos.

## Testes executados

Comando final: `node --test tests/*.test.mjs`. Resultado: **1636 / 1632 aprovados / 0 falhas / 4 ignorados / 0 cancelados**. Log local `.cache/bot-opt-final-suite.log`.

Os quatro ignorados são replays do experimento histórico de HP/canastras, explicitamente condicionados aos hashes antigos de produção: determinismo/dano principal, cenário proposto, itens da Lady e replay arquivado. Esses hashes mudaram nos pacotes aprovados anteriores. Não foram removidos nem transformados em aprovação; seus contratos atuais são cobertos pelas regressões de produção e pelas batalhas deste lote.

Sete regressões novas em `tests/boss-cooperative-optimization-oct29.test.mjs`: quota exata contra shortlist lotado; quota após restauração; obrigação própria cobrada depois; ordem impossível com Joker; alimentação/evolução e ponte de duas cartas; isolamento de cartas/eventos/ledgers entre cópias; limite adaptativo sem cache obsoleto. Mantidas as regressões de sacrifício emergencial, Etiqueta crítica/transbordamento, descarte de recuperação, Morto, Lixo, natural antes do descarte, carta 2, itens, privacidade, abort/fingerprint, undo e reload.

Houve uma falha intermediária com fixture diagnóstico sem mesa na Dominadora. A análise passou a devolver incerteza nesse caso; os testes antigos foram preservados. A suíte completa foi repetida e passou antes da medição final. Não houve alteração de motor/HP/regras para resolver divergências.

## Experimento maior preparado, não executado

`scripts/boss-cooperative-validation.mjs` inicia em modo de planejamento, sem batalhas. Padrão: 100 partidas completas por chefe **em cada política** — mínimo de 1.200 batalhas para comparar antes/depois. Não foi executada essa bateria nesta tarefa.

Execução futura, quando solicitada:

```bash
node scripts/boss-cooperative-validation.mjs
node scripts/boss-cooperative-validation.mjs --run --count=100 --start=290001 --output=docs/metrics/bot-cooperativo-validacao-100.json
```

Para reproduzir a amostra entregue:

```bash
node scripts/boss-cooperative-validation.mjs --run --count=2 --max-attempts=2 --start=290001 --output=docs/metrics/bot-cooperativo-reproducao.json
node --import ./tests/boss-cooperative-pre-optimization-loader.mjs tests/boss-cooperative-oct29-metrics.mjs
node tests/boss-cooperative-oct29-metrics.mjs
```

O executor alterna as duas políticas com a mesma semente, preserva falhas/tentativas censuradas e só conta pares completos, tecnicamente limpos e com o mesmo baralho. Pode usar até 20% de sementes de reserva; se não atingir o alvo, termina com erro e relatório parcial, sem esconder partidas. Cada processo tem timeout técnico de 120 s. Há hashes de regras, políticas e harness; alteração de versão durante o lote invalida seu status. Não executa variação de HP/dano nem aplica balanceamento.

O JSON mantém motivo terminal, fases, HP, dano/cura/proteção/auxiliares, itens, Mortos, categorias físicas/evoluções, checkpoints de Monte 30/20 e dois Mortos, tempos individuais e custos de CPU. Resultados de BOT continuam separados da hipótese de 70% de vitórias dos chefes contra humanos competentes. O BOT mantém suas limitações, inclusive ausência de gasto automático do Especial, busca não exaustiva e escolha imperfeita de ilusões.

## Arquivos deste lote

- Política: `boss-bot.js`, `js/boss/boss-bot-strategy.js`.
- Instrumentação/execução: `scripts/canastra-hp-battle.mjs`, `scripts/boss-cooperative-validation.mjs`.
- Regressões: `tests/boss-cooperative-optimization-oct29.test.mjs`, `tests/boss-lab-selection-regressions.test.mjs`.
- Reprodução da política anterior: `tests/boss-cooperative-pre-optimization-loader.mjs` e dois snapshots em `tests/fixtures/boss-cooperative-pre-optimization-*.txt`.
- Dados: os dois JSONs de otimização em `docs/metrics/` ligados no início deste relatório.
- Documentos: este relatório, documentação funcional, checklist de playtest, checklist permanente, handoff e guia `docs/README.md`.

As alterações prévias em outros testes/documentos e os backups recebidos foram preservados. Os dois testes corrigidos de pacote/P0 já estavam atualizados e não exigiram edição neste lote. A auditoria de diff confirmou ausência de alterações nos módulos de regras, `bot.js`, planejador compartilhado, Amigas e `app.js`. Validação final de patches: `git diff --check` sem erros.
