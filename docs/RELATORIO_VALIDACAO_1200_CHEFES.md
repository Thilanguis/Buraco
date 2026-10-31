# Validação pareada dos seis chefes — sementes novas

## Resumo executivo e decisões recomendadas

**A otimização melhorou o custo de processamento e alguns resultados, mas esta amostra não demonstra melhora geral consistente da inteligência.** Foram 31 vitórias do BOT antes e 34 depois, entre 600 partidas válidas por política: 5,17% → 5,67%. Sete pares passaram de derrota para vitória e quatro fizeram o caminho inverso. O teste binomial exato bilateral nos 11 pares discordantes resulta em p≈0,549; isso não sustenta uma afirmação de melhora global pelo resultado terminal. A Dominadora teve quatro melhorias e quatro regressões, mantendo oito vitórias. Nehelenia ganhou duas vitórias e Nemesis uma. As outras taxas ficaram iguais.

Os tempos somados das partidas válidas caíram de 92,61 para 64,22 minutos (30,6%), sob concorrência e com coleta de evidências. Essa soma não é a duração de relógio do lote. O P95 do planejamento caiu nos seis chefes, porém o pior planejamento da Dominadora chegou a **23,80 segundos**. Houve um timeout técnico de 120 segundos na política anterior da Dominadora, semente **401035**. O par inteiro foi excluído da análise principal e substituído por **401101**, preservando o resultado válido da outra política apenas como tentativa não pareada. Assim, são **1.202 tentativas registradas, 1.200 batalhas na análise pareada, um timeout e zero divergências de baralho**. Não apresentar o lote como tecnicamente isento de falhas.

| Chefe | Classificação de diagnóstico | Fundamentação e prioridade |
|---|---|---|
| Banqueiro | Possivelmente excessivamente difícil | 81 derrotas otimizadas por Dívida máxima; HP médio nas derrotas ≈1.398. Juros Compostos e Auditoria concentram pressão registrada. Candidato a experimentar menor pressão de recurso, com confiança limitada pela estratégia do BOT e pelo Especial ausente. |
| Dominadora | Evidência insuficiente | 63 derrotas por esgotamento, 27 por Dominação, quatro vitórias ganhas e quatro perdidas. Cura/restauração média observada ≈467 HP; custo computacional ainda alto. Investigar decisões e sustentação antes de converter 92% de derrotas do BOT em nerf humano. |
| Matriarca Esmeralda | Possivelmente excessivamente difícil | 99 derrotas por Flores máximas e uma vitória; HP médio nas derrotas ≈1.488. Raízes, raízes duplas e Orvalho têm muitas falhas. É a prioridade mais clara para testar menor pressão/cobrança de objetivos, mantendo dez Flores e identidade. |
| Nehelenia | Evidência insuficiente | 94 derrotas por Espelhos e cinco vitórias, mas foi comprovado um conflito entre planejamento e escolha obrigatória de Jogo Espelhado. Corrigir o fluxo do BOT em tarefa separada antes de atribuir a taxa ao balanceamento. |
| Nemesis | Evidência insuficiente | 63 derrotas por esgotamento e 31 por Infecção, com seis vitórias. Caçada, Extermínio e Tentáculo lideram punições registradas; 39 partidas otimizadas encerraram com ao menos 100 pontos de Especial não usados. Não há evidência de vitória humana fácil nem base para aumentar HP. |
| Lady Dimitrescu | Possivelmente excessivamente difícil | 67 derrotas por esgotamento, 27 por Sede, três por Ataque Final insuficiente e três vitórias. Cura/restauração observada média ≈733 HP; Marca e Tributo lideram pressão. Candidata a testar sustentação/pressão em dupla humana usando itens e Especial, sem presumir equivalência com o BOT. |

Nenhum chefe pode ser declarado “potencialmente equilibrado” ou “fácil demais” para humanos com confiança a partir destes BOTs. A referência de 70% de vitórias dos chefes não foi estimada para humanos nesta bateria.

### Erro de BOT comprovado: Jogo Espelhado

Na política otimizada, foram **370 resoluções sem sucesso de Jogo Espelhado**. O código do motor exige escolher o reflexo antes de validar a contribuição (`validateBossMeldPlay`); o executor canônico de extensão em `app.js` sabe fazer essa escolha antes da validação final. O planejador, porém, chama a validação antes de chegar ao executor e descarta os candidatos ainda sem escolha. Isso cria um conflito de fluxo, não uma penalidade excessiva demonstrada.

Reprodução determinística separada: **Nehelenia, semente 401001, turno 42, jogador 1, carta deck_18**, que forma uma sequência válida no alvo. A validação devolve “Jogo Espelhado: escolha primeiro qual dos dois reflexos é o jogo verdadeiro”. Estado observável e decisão em [reprodução](metrics/boss-validation-mirrored-meld-repro.json); gerador `scripts/boss-validation-mirror-repro.mjs`. O replay de diagnóstico não foi somado às 1.200 partidas. **Nenhuma correção de produção foi aplicada nesta etapa.**

Outros casos para replay: a Dominadora otimizou vitórias nas sementes 401056, 401072, 401080 e 401098, mas perdeu vitórias anteriores em 401006, 401030, 401062 e 401079. Os estados/ações comprimidos e motivos terminais estão ligados no JSON de cada partida. A Nehelenia ganhou vitórias em 401051 e 401093. A auditoria dirigida de 54 estados observáveis amostrados da política otimizada não encontrou uma extensão natural positiva omitida nem uma alternativa natural com score superior ao Joker escolhido. Isso não prova ausência desses erros em todas as decisões: a coleta limita exemplos por categoria/partida. Descartes obrigatórios mal preservados, sacrifícios dispensáveis e oportunidades de Morto não foram confirmados como falhas generalizadas por essa auditoria; não foram classificados por suposição.

### Quanto o Especial ausente pode distorcer

Todas as ativações automáticas permaneceram em zero. Entre as partidas otimizadas, terminaram com **pelo menos 100 pontos não usados**: Banqueiro 28, Dominadora 38, Matriarca 8, Nehelenia 11, Nemesis 39 e Dimitrescu 30. Esses saldos indicam oportunidade potencial, não resgates garantidos: faltam comprovar cinco cartas no Lixo, bloqueios, efeitos e momento útil. Não foi simulado um BOT com Especial nem calculada uma taxa humana contrafactual. Logo, não se pode atribuir todas essas derrotas ao chefe ou afirmar quantas seriam revertidas pelo recurso.

### Sugestões futuras — nenhuma aplicada

| Prioridade | Experimento proposto | Efeito esperado | Risco/condição de validação |
|---|---|---|---|
| 1 | Corrigir o encadeamento escolha do reflexo → validação → contribuição do BOT | Remover falhas artificiais de Jogo Espelhado | Manter informação oculta e chance legítima de errar; repetir sementes novas após a correção antes de nerfar Nehelenia |
| 2 | Testar menor cobrança ou maior janela de resposta de Raízes/Orvalho | Permitir progressão antes das dez Flores, sem aumentar HP | Matriarca pode ficar permissiva para humanos; comparar objetivos cumpridos e pressão por rodada |
| 3 | Testar redução pontual de Juros Compostos/Auditoria | Reduzir derrotas por Dívida com muito HP restante | Não tornar Cofre e Lixo escolhas gratuitas; validar com dupla humana usando Especial |
| 4 | Comparar sustentação da Lady e pressão de Marca/Tributo em humanos | Reduzir desgaste sem eliminar estratégia de itens/filhas | O uso humano de Adaga, itens e Especial pode resolver parte da dificuldade; não reduzir tudo simultaneamente |
| 5 | Auditar escolhas/Posse e picos de CPU da Dominadora antes de balancear | Separar erro estratégico, sustentação e custo computacional | Quatro melhorias e quatro regressões impedem extrapolação simples; não alterar regras para acelerar o teste |
| 6 | Comparar controle da Infecção e uso do Especial contra Nemesis | Medir se esgotamento é falta de eficiência/recursos | Preservar três zumbis e surgimento por Invasão; não inferir necessidade de mais HP |

As classificações acima são hipóteses de design para organizar os próximos testes, não estimativas da taxa de vitória humana nem autorização de implementação.

## Escopo e integridade

Status do executor: **completed**. 1202 registros de tentativas; 600 pares completos com baralhos idênticos. 1 registros inválidos; 0 divergências de baralho. A amostra principal começa em 401001; o smoke de 400001–400003 é separado. Sementes 290001/290002 não integram a amostra.

A suíte completa registrou **1.632 aprovações, zero falhas e quatro replays históricos ignorados**, entre 1.636 testes. Nenhuma regra ou política de produção mudou nesta etapa. As políticas são o horizonte anterior e a versão otimizada congelados por hash.

Dados: [partidas e manifesto](metrics/boss-validation-1200.json), [tabelas completas](metrics/boss-validation-1200.analysis.json), [decisões observáveis](metrics/boss-validation-1200.decisions.json), [log](metrics/boss-validation-pool.log), [smoke](metrics/boss-validation-smoke.json) e [testes](metrics/boss-validation-tests.log). Eventos, ações e amostras de estado estão nos arquivos gzip indicados por cada registro em metrics/boss-validation-raw.

A coleta começou com processos por chefe e foi redistribuída para uma fila de oito processos independentes. Checkpoints anteriores foram reaproveitados; a interrupção administrativa e os logs foram preservados. O worker de combate e seus hashes não mudaram durante a execução. Tempos representam execução sob concorrência, não latência de tablet.

## Resumo por chefe

| Chefe | Pares | Vitórias BOT antes/depois | IC95% BOT antes | IC95% BOT depois | Pares melhoraram/pioraram/iguais |
|---|---:|---:|---|---|---|
| Banqueiro | 100 | 11/11 | 6.25%–18.63% | 6.25%–18.63% | 0/0/100 |
| Dominadora | 100 | 8/8 | 4.11%–15.00% | 4.11%–15.00% | 4/4/92 |
| Matriarca Esmeralda | 100 | 1/1 | 0.18%–5.45% | 0.18%–5.45% | 0/0/100 |
| Nehelenia | 100 | 3/5 | 1.03%–8.45% | 2.15%–11.18% | 2/0/98 |
| Nemesis | 100 | 5/6 | 2.15%–11.18% | 2.78%–12.48% | 1/0/99 |
| Lady Dimitrescu | 100 | 3/3 | 1.03%–8.45% | 1.03%–8.45% | 0/0/100 |

ICs binomiais de Wilson de 95%, marginais por política. Não são intervalos para a diferença pareada. As contagens melhorou/piorou referem-se somente à mudança do resultado vitória/derrota; não resumem a qualidade estratégica inteira.

## Banqueiro

| Medida | Antes | Depois |
|---|---|---|
| Vitórias/derrotas BOT | 11/89 | 11/89 |
| Vitória BOT | 11.00% | 11.00% |
| Vitória chefe / IC95% | 89.00% (81.37%–93.75%) | 89.00% (81.37%–93.75%) |
| Motivos das derrotas | insufficient_final_strike: 7; max_debt: 81; resources_exhausted: 1 | insufficient_final_strike: 7; max_debt: 81; resources_exhausted: 1 |
| Turnos | média 47.41; mediana 48.00; P95 59.00; máximo 64.00 | média 47.37; mediana 48.00; P95 59.00; máximo 64.00 |
| Rodadas | média 24.28; mediana 24.00; P95 30.00; máximo 33.00 | média 24.27; mediana 24.00; P95 30.00; máximo 33.00 |
| Maior fase alcançada | 2: 33; 3: 67 | 2: 33; 3: 67 |
| HP nas derrotas | média 1397.58; mediana 1540.00; P95 2170.00; máximo 2355.00 | média 1398.09; mediana 1540.00; P95 2170.00; máximo 2355.00 |
| Derrotas com ≤10% HP restante | 2 | 2 |
| Mortos | média 1.22; mediana 1.00; P95 2.00; máximo 2.00 | média 1.22; mediana 1.00; P95 2.00; máximo 2.00 |
| Dano/efeito cards | média 566.00; mediana 540.00; P95 875.00; máximo 910.00 | média 565.40; mediana 540.00; P95 875.00; máximo 910.00 |
| Dano/efeito bonuses | média 840.00; mediana 700.00; P95 1900.00; máximo 2000.00 | média 838.00; mediana 700.00; P95 1900.00; máximo 2000.00 |
| Dano/efeito mainAttack | média 1406.15; mediana 1230.00; P95 2650.00; máximo 2650.00 | média 1405.70; mediana 1230.00; P95 2650.00; máximo 2650.00 |
| Dano/efeito auxiliaryAttack | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito absorbed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito overkill | média 9.85; mediana 0.00; P95 95.00; máximo 220.00 | média 7.70; mediana 0.00; P95 40.00; máximo 195.00 |
| Dano/efeito bossHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bossHealingEvents | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito possessionRestored | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito daughterHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito rebirth | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito dagger | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito itemImpact | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bleed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Canastras finais suja | média 2.53; mediana 2.00; P95 6.00; máximo 8.00 | média 2.51; mediana 2.00; P95 5.00; máximo 8.00 |
| Canastras finais limpa | média 2.03; mediana 2.00; P95 4.00; máximo 6.00 | média 2.03; mediana 2.00; P95 4.00; máximo 6.00 |
| Canastras finais real | média 0.17; mediana 0.00; P95 1.00; máximo 2.00 | média 0.17; mediana 0.00; P95 1.00; máximo 2.00 |
| Canastras finais asas | média 0.09; mediana 0.00; P95 1.00; máximo 1.00 | média 0.09; mediana 0.00; P95 1.00; máximo 1.00 |
| Itens usados |  |  |
| Itens por partida | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Processamento partida (ms) | média 3494.03; mediana 3400.63; P95 5912.12; máximo 6298.48 | média 2558.22; mediana 2541.47; P95 4205.59; máximo 5761.58 |
| CPU partida (ms) | média 4141.27; mediana 4126.00; P95 6782.00; máximo 7203.00 | média 3250.66; mediana 3188.00; P95 5141.00; máximo 7140.00 |
| Planejamento (ms) | média 24.86; mediana 20.24; P95 65.18; máximo 117.84 | média 17.37; mediana 15.17; P95 44.58; máximo 91.99 |
| Turno inteiro (ms) | média 72.85; mediana 50.48; P95 214.39; máximo 851.20 | média 53.19; mediana 37.33; P95 154.05; máximo 584.43 |
| Especial ativado | 0 | 0 |
| Pontos de Especial não usados | média 70.00; mediana 50.00; P95 175.00; máximo 200.00 | média 70.00; mediana 50.00; P95 175.00; máximo 200.00 |

Objetivos com resultado estruturado; “não classificado” inclui efeitos imediatos, informação e eventos sem indicador de sucesso. Não foi inferida falha apenas pela redação da mensagem.

| Habilidade/evento | Antes: sucesso/falha/não classificado | Depois: sucesso/falha/não classificado |
|---|---|---|
| credit_block | 0/0/361 | 0/0/360 |
| maintenance_fee | 0/0/352 | 0/0/351 |
| fixed_interest | 0/0/505 | 0/0/505 |
| credit_limit | 0/0/452 | 0/0/452 |
| compound_interest | 0/0/221 | 0/0/222 |
| suit_audit | 42/168/0 | 41/169/0 |
| discard_surcharge | 0/0/120 | 0/0/121 |
| pledge | 0/0/107 | 0/0/106 |

Última habilidade anunciada nas derrotas (associação temporal, não causalidade provada): antes fixed_interest: 16; suit_audit: 26; compound_interest: 27; discard_surcharge: 7; credit_block: 3; maintenance_fee: 3; pledge: 3; credit_limit: 4; depois fixed_interest: 16; suit_audit: 26; compound_interest: 28; discard_surcharge: 7; credit_block: 2; maintenance_fee: 3; pledge: 3; credit_limit: 4.

Pressões positivas por canal/evento, maiores fontes depois: bossAbility: compound_interest: 2379; bossAbility: suit_audit: 1709; bossAbility: fixed_interest: 273. Estes canais podem descrever a mesma resolução em níveis diferentes; não somar como um ledger único.

Reanimações/regenerações de auxiliares anunciadas: antes ; depois .

Sementes de derrotas quase letais na política otimizada: 401036: HP 265, resources_exhausted; 401039: HP 95, insufficient_final_strike.

## Dominadora

| Medida | Antes | Depois |
|---|---|---|
| Vitórias/derrotas BOT | 8/92 | 8/92 |
| Vitória BOT | 8.00% | 8.00% |
| Vitória chefe / IC95% | 92.00% (85.00%–95.89%) | 92.00% (85.00%–95.89%) |
| Motivos das derrotas | both_players_dominated: 29; insufficient_final_strike: 1; resources_exhausted: 62 | both_players_dominated: 27; insufficient_final_strike: 2; resources_exhausted: 63 |
| Turnos | média 69.10; mediana 71.00; P95 78.00; máximo 89.00 | média 69.69; mediana 71.00; P95 79.00; máximo 89.00 |
| Rodadas | média 34.97; mediana 36.00; P95 40.00; máximo 45.00 | média 35.28; mediana 36.00; P95 40.00; máximo 45.00 |
| Maior fase alcançada | 2: 4; 3: 96 | 2: 2; 3: 98 |
| HP nas derrotas | média 1288.42; mediana 1295.00; P95 2170.00; máximo 2430.00 | média 1372.72; mediana 1425.00; P95 2230.00; máximo 2580.00 |
| Derrotas com ≤10% HP restante | 3 | 1 |
| Mortos | média 1.81; mediana 2.00; P95 2.00; máximo 2.00 | média 1.76; mediana 2.00; P95 2.00; máximo 2.00 |
| Dano/efeito cards | média 766.70; mediana 805.00; P95 910.00; máximo 935.00 | média 761.55; mediana 805.00; P95 915.00; máximo 920.00 |
| Dano/efeito bonuses | média 1220.00; mediana 1100.00; P95 2100.00; máximo 2700.00 | média 1178.00; mediana 1100.00; P95 2100.00; máximo 2500.00 |
| Dano/efeito mainAttack | média 2057.65; mediana 1985.00; P95 3230.00; máximo 3430.00 | média 2004.45; mediana 1985.00; P95 3060.00; máximo 3340.00 |
| Dano/efeito auxiliaryAttack | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito absorbed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito overkill | média 7.30; mediana 0.00; P95 50.00; máximo 375.00 | média 10.60; mediana 0.00; P95 60.00; máximo 380.00 |
| Dano/efeito bossHealing | média 443.00; mediana 410.00; P95 905.00; máximo 1220.00 | média 467.35; mediana 415.00; P95 1005.00; máximo 1445.00 |
| Dano/efeito bossHealingEvents | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito possessionRestored | média 210.80; mediana 205.00; P95 550.00; máximo 830.00 | média 215.35; mediana 210.00; P95 530.00; máximo 710.00 |
| Dano/efeito daughterHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito rebirth | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito dagger | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito itemImpact | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bleed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Canastras finais suja | média 4.49; mediana 5.00; P95 6.00; máximo 7.00 | média 4.72; mediana 5.00; P95 7.00; máximo 8.00 |
| Canastras finais limpa | média 2.20; mediana 2.00; P95 4.00; máximo 5.00 | média 2.12; mediana 2.00; P95 4.00; máximo 6.00 |
| Canastras finais real | média 0.27; mediana 0.00; P95 2.00; máximo 3.00 | média 0.22; mediana 0.00; P95 1.00; máximo 3.00 |
| Canastras finais asas | média 0.19; mediana 0.00; P95 1.00; máximo 2.00 | média 0.16; mediana 0.00; P95 1.00; máximo 2.00 |
| Itens usados |  |  |
| Itens por partida | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Processamento partida (ms) | média 33292.36; mediana 28274.33; P95 66578.91; máximo 89449.29 | média 20378.13; mediana 16499.87; P95 44013.88; máximo 99316.20 |
| CPU partida (ms) | média 34566.90; mediana 29547.00; P95 68249.00; máximo 89078.00 | média 21756.20; mediana 18220.00; P95 45859.00; máximo 98954.00 |
| Planejamento (ms) | média 207.59; mediana 58.57; P95 717.47; máximo 14385.02 | média 120.35; mediana 23.09; P95 315.37; máximo 23802.11 |
| Turno inteiro (ms) | média 480.02; mediana 130.80; P95 1712.08; máximo 47899.30 | média 290.77; mediana 56.91; P95 854.21; máximo 64129.26 |
| Especial ativado | 0 | 0 |
| Pontos de Especial não usados | média 90.25; mediana 75.00; P95 175.00; máximo 250.00 | média 85.00; mediana 75.00; P95 200.00; máximo 225.00 |

Objetivos com resultado estruturado; “não classificado” inclui efeitos imediatos, informação e eventos sem indicador de sucesso. Não foi inferida falha apenas pela redação da mensagem.

| Habilidade/evento | Antes: sucesso/falha/não classificado | Depois: sucesso/falha/não classificado |
|---|---|---|
| exposure | 231/199/0 | 254/201/0 |
| iron_etiquette | 0/0/467 | 0/0/467 |
| discard_suit | 601/58/0 | 609/52/0 |
| forced_choice | 0/0/561 | 0/0/562 |
| collar | 0/0/487 | 0/0/455 |
| favorite | 0/0/276 | 0/0/278 |
| forced_swap | 0/0/270 | 0/0/291 |
| feed_specific_meld | 30/56/1 | 2/2/0 |
| reduce_hand | 23/16/0 | 20/14/0 |
| possession | 0/0/183 | 0/0/193 |
| hands_tied | 0/0/258 | 0/0/249 |
| separation | 0/0/156 | 0/0/142 |
| absolute_control | 0/0/153 | 0/0/157 |
| break_will | 0/0/134 | 0/0/144 |
| double_collar | 0/0/63 | 0/0/73 |
| final_order | 0/0/14 | 0/0/14 |
| evolve_specific_meld | 0/1/0 | 0/0/0 |

Última habilidade anunciada nas derrotas (associação temporal, não causalidade provada): antes forced_choice: 18; forced_swap: 13; absolute_control: 13; exposure: 2; separation: 4; final_order: 1; favorite: 25; hands_tied: 2; possession: 5; break_will: 6; iron_etiquette: 3; depois favorite: 29; forced_choice: 14; hands_tied: 4; forced_swap: 13; absolute_control: 11; final_order: 2; break_will: 8; iron_etiquette: 2; possession: 5; separation: 3; exposure: 1.

Pressões positivas por canal/evento, maiores fontes depois: chainChange: favorite_punishment: 2177; chainChange: forced_choice: 2112; chainChange: exposure_failed: 1864; chainChange: iron_etiquette:discard_suit:obeyed: 888; chainChange: absolute_control: 722; chainChange: forced_choice:accepted: 522; chainChange: iron_etiquette:discard_suit: 366; chainChange: exposure_obeyed: 251; chainChange: forced_choice:reduce_hand: 162; chainChange: overflow:forced_choice: 117; chainChange: forced_choice:discard_suit: 96; chainChange: overflow:absolute_control: 59. Estes canais podem descrever a mesma resolução em níveis diferentes; não somar como um ledger único.

Reanimações/regenerações de auxiliares anunciadas: antes ; depois .

Sementes de derrotas quase letais na política otimizada: 401086: HP 120, resources_exhausted.

## Matriarca Esmeralda

| Medida | Antes | Depois |
|---|---|---|
| Vitórias/derrotas BOT | 1/99 | 1/99 |
| Vitória BOT | 1.00% | 1.00% |
| Vitória chefe / IC95% | 99.00% (94.55%–99.82%) | 99.00% (94.55%–99.82%) |
| Motivos das derrotas | max_bloom: 99 | max_bloom: 99 |
| Turnos | média 44.50; mediana 44.00; P95 62.00; máximo 72.00 | média 44.49; mediana 44.00; P95 62.00; máximo 72.00 |
| Rodadas | média 23.22; mediana 23.00; P95 32.00; máximo 37.00 | média 23.22; mediana 23.00; P95 32.00; máximo 37.00 |
| Maior fase alcançada | 2: 49; 3: 51 | 2: 49; 3: 51 |
| HP nas derrotas | média 1484.40; mediana 1480.00; P95 2170.00; máximo 2300.00 | média 1488.34; mediana 1490.00; P95 2170.00; máximo 2300.00 |
| Derrotas com ≤10% HP restante | 2 | 2 |
| Mortos | média 1.19; mediana 1.00; P95 2.00; máximo 2.00 | média 1.19; mediana 1.00; P95 2.00; máximo 2.00 |
| Dano/efeito cards | média 517.15; mediana 520.00; P95 790.00; máximo 855.00 | média 515.75; mediana 515.00; P95 790.00; máximo 855.00 |
| Dano/efeito bonuses | média 609.00; mediana 500.00; P95 1300.00; máximo 2300.00 | média 607.00; mediana 500.00; P95 1300.00; máximo 2300.00 |
| Dano/efeito mainAttack | média 1101.40; mediana 1095.00; P95 2085.00; máximo 3090.00 | média 1098.00; mediana 1065.00; P95 2085.00; máximo 3090.00 |
| Dano/efeito auxiliaryAttack | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito absorbed | média 24.75; mediana 0.00; P95 180.00; máximo 285.00 | média 24.75; mediana 0.00; P95 180.00; máximo 285.00 |
| Dano/efeito overkill | média 1.00; mediana 0.00; P95 0.00; máximo 100.00 | média 1.00; mediana 0.00; P95 0.00; máximo 100.00 |
| Dano/efeito bossHealing | média 267.96; mediana 240.00; P95 560.00; máximo 794.00 | média 268.46; mediana 245.00; P95 560.00; máximo 794.00 |
| Dano/efeito bossHealingEvents | média 267.96; mediana 240.00; P95 560.00; máximo 794.00 | média 268.46; mediana 245.00; P95 560.00; máximo 794.00 |
| Dano/efeito possessionRestored | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito daughterHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito rebirth | média 3.00; mediana 0.00; P95 0.00; máximo 300.00 | média 3.00; mediana 0.00; P95 0.00; máximo 300.00 |
| Dano/efeito dagger | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito itemImpact | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bleed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Canastras finais suja | média 2.87; mediana 3.00; P95 5.00; máximo 6.00 | média 2.85; mediana 3.00; P95 5.00; máximo 6.00 |
| Canastras finais limpa | média 1.21; mediana 1.00; P95 3.00; máximo 4.00 | média 1.21; mediana 1.00; P95 3.00; máximo 4.00 |
| Canastras finais real | média 0.04; mediana 0.00; P95 0.00; máximo 1.00 | média 0.04; mediana 0.00; P95 0.00; máximo 1.00 |
| Canastras finais asas | média 0.05; mediana 0.00; P95 1.00; máximo 1.00 | média 0.05; mediana 0.00; P95 1.00; máximo 1.00 |
| Itens usados |  |  |
| Itens por partida | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Processamento partida (ms) | média 3239.57; mediana 3087.28; P95 6031.39; máximo 9237.16 | média 2353.26; mediana 2275.36; P95 4249.54; máximo 5880.18 |
| CPU partida (ms) | média 3969.95; mediana 3750.00; P95 7360.00; máximo 10609.00 | média 3061.66; mediana 2937.00; P95 5187.00; máximo 7469.00 |
| Planejamento (ms) | média 22.94; mediana 12.18; P95 73.07; máximo 273.68 | média 15.72; mediana 8.12; P95 50.38; máximo 217.10 |
| Turno inteiro (ms) | média 71.46; mediana 44.64; P95 227.82; máximo 1626.86 | média 51.62; mediana 31.48; P95 161.74; máximo 1293.04 |
| Especial ativado | 0 | 0 |
| Pontos de Especial não usados | média 39.75; mediana 25.00; P95 125.00; máximo 225.00 | média 39.75; mediana 25.00; P95 125.00; máximo 225.00 |

Objetivos com resultado estruturado; “não classificado” inclui efeitos imediatos, informação e eventos sem indicador de sucesso. Não foi inferida falha apenas pela redação da mensagem.

| Habilidade/evento | Antes: sucesso/falha/não classificado | Depois: sucesso/falha/não classificado |
|---|---|---|
| restorative_dew | 0/0/425 | 0/0/425 |
| dew | 55/369/0 | 55/369/0 |
| living_seed | 0/0/471 | 0/0/470 |
| seed | 178/121/172 | 178/120/172 |
| hungry_root | 0/0/484 | 0/0/488 |
| root | 258/757/0 | 258/761/0 |
| harvest | 70/18/88 | 71/18/89 |
| graft | 5/109/114 | 6/108/114 |
| twin_vines | 0/0/183 | 0/0/179 |
| twin_root | 52/276/0 | 50/270/0 |
| discard_pollen | 0/0/130 | 0/0/129 |
| pollen | 0/7/123 | 0/7/122 |
| emerald_cocoon | 0/0/50 | 0/0/50 |
| royal_bloom | 0/0/62 | 0/0/63 |
| royal_seed | 28/26/7 | 27/28/7 |
| royal_root | 24/37/0 | 23/39/0 |
| royal_pollen | 0/14/32 | 0/14/33 |
| spring_crown | 0/0/8 | 0/0/7 |

Última habilidade anunciada nas derrotas (associação temporal, não causalidade provada): antes twin_vines: 32; hungry_root: 28; living_seed: 12; royal_bloom: 10; discard_pollen: 4; graft: 4; emerald_cocoon: 2; harvest: 3; restorative_dew: 3; spring_crown: 1; depois twin_vines: 32; hungry_root: 30; living_seed: 11; royal_bloom: 10; discard_pollen: 3; graft: 4; emerald_cocoon: 2; harvest: 3; restorative_dew: 3; spring_crown: 1.

Pressões positivas por canal/evento, maiores fontes depois: . Estes canais podem descrever a mesma resolução em níveis diferentes; não somar como um ledger único.

Reanimações/regenerações de auxiliares anunciadas: antes ; depois .

Sementes de derrotas quase letais na política otimizada: 401034: HP 165, max_bloom; 401089: HP 215, max_bloom.

## Nehelenia

| Medida | Antes | Depois |
|---|---|---|
| Vitórias/derrotas BOT | 3/97 | 5/95 |
| Vitória BOT | 3.00% | 5.00% |
| Vitória chefe / IC95% | 97.00% (91.55%–98.97%) | 95.00% (88.82%–97.85%) |
| Motivos das derrotas | five_dream_mirrors: 96; resources_exhausted: 1 | five_dream_mirrors: 94; resources_exhausted: 1 |
| Turnos | média 41.82; mediana 39.00; P95 68.00; máximo 73.00 | média 42.61; mediana 40.00; P95 68.00; máximo 73.00 |
| Rodadas | média 21.73; mediana 20.00; P95 34.00; máximo 37.00 | média 22.14; mediana 21.00; P95 35.00; máximo 37.00 |
| Maior fase alcançada | 1: 2; 2: 66; 3: 32 | 1: 2; 2: 63; 3: 35 |
| HP nas derrotas | média 1704.95; mediana 1790.00; P95 2210.00; máximo 2310.00 | média 1680.74; mediana 1790.00; P95 2200.00; máximo 2310.00 |
| Derrotas com ≤10% HP restante | 0 | 0 |
| Mortos | média 0.59; mediana 0.00; P95 2.00; máximo 2.00 | média 0.66; mediana 0.00; P95 2.00; máximo 2.00 |
| Dano/efeito cards | média 363.70; mediana 325.00; P95 800.00; máximo 830.00 | média 382.10; mediana 340.00; P95 755.00; máximo 910.00 |
| Dano/efeito bonuses | média 384.00; mediana 300.00; P95 1100.00; máximo 1700.00 | média 423.00; mediana 300.00; P95 1400.00; máximo 2000.00 |
| Dano/efeito mainAttack | média 746.20; mediana 620.00; P95 1780.00; máximo 2400.00 | média 803.30; mediana 645.00; P95 2400.00; máximo 2400.00 |
| Dano/efeito auxiliaryAttack | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito absorbed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito overkill | média 1.50; mediana 0.00; P95 0.00; máximo 110.00 | média 2.80; mediana 0.00; P95 5.00; máximo 175.00 |
| Dano/efeito bossHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bossHealingEvents | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito possessionRestored | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito daughterHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito rebirth | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito dagger | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito itemImpact | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bleed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Canastras finais suja | média 1.23; mediana 1.00; P95 4.00; máximo 5.00 | média 1.34; mediana 1.00; P95 4.00; máximo 5.00 |
| Canastras finais limpa | média 1.20; mediana 1.00; P95 4.00; máximo 6.00 | média 1.29; mediana 1.00; P95 4.00; máximo 6.00 |
| Canastras finais real | média 0.02; mediana 0.00; P95 0.00; máximo 1.00 | média 0.04; mediana 0.00; P95 0.00; máximo 2.00 |
| Canastras finais asas | média 0.01; mediana 0.00; P95 0.00; máximo 1.00 | média 0.01; mediana 0.00; P95 0.00; máximo 1.00 |
| Itens usados |  |  |
| Itens por partida | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Processamento partida (ms) | média 2509.88; mediana 2192.78; P95 6303.61; máximo 7910.07 | média 1942.00; mediana 1710.12; P95 4302.20; máximo 6002.50 |
| CPU partida (ms) | média 3070.40; mediana 2672.00; P95 7031.00; máximo 9281.00 | média 2545.90; mediana 2265.00; P95 5313.00; máximo 7406.00 |
| Planejamento (ms) | média 20.85; mediana 14.71; P95 56.56; máximo 109.23 | média 15.10; mediana 10.36; P95 41.48; máximo 85.53 |
| Turno inteiro (ms) | média 57.66; mediana 41.03; P95 153.17; máximo 844.34 | média 43.28; mediana 29.62; P95 119.05; máximo 749.57 |
| Especial ativado | 0 | 0 |
| Pontos de Especial não usados | média 32.25; mediana 25.00; P95 100.00; máximo 175.00 | média 35.50; mediana 25.00; P95 125.00; máximo 200.00 |

Objetivos com resultado estruturado; “não classificado” inclui efeitos imediatos, informação e eventos sem indicador de sucesso. Não foi inferida falha apenas pela redação da mensagem.

| Habilidade/evento | Antes: sucesso/falha/não classificado | Depois: sucesso/falha/não classificado |
|---|---|---|
| hawk_suit | 74/197/0 | 70/203/0 |
| fish_marked_card | 36/239/0 | 39/238/0 |
| follow_reflection | 296/109/0 | 298/112/0 |
| mirror_prison | 24/113/0 | 36/103/0 |
| mirrored_meld | 0/360/0 | 0/370/0 |
| tiger_link | 19/238/0 | 31/223/0 |
| hawk_watch | 62/0/0 | 67/0/0 |
| discard_mirror | 0/0/112 | 0/0/125 |
| tiger_prey | 28/125/0 | 27/124/0 |
| fish_inverted | 19/44/0 | 23/42/0 |
| eternal_nightmare | 0/0/22 | 0/0/25 |

Última habilidade anunciada nas derrotas (associação temporal, não causalidade provada): antes mirrored_meld: 52; tiger_link: 15; discard_mirror: 13; follow_reflection: 6; mirror_prison: 10; eternal_nightmare: 1; depois tiger_link: 15; mirrored_meld: 48; discard_mirror: 15; follow_reflection: 8; mirror_prison: 8; eternal_nightmare: 1.

Pressões positivas por canal/evento, maiores fontes depois: dreamMirror: Jogo Espelhado ignorado: 4896; dreamMirror: Laço do Tigre: 2600; dreamMirror: Siga o Reflexo: 1314; dreamMirror: Prisão no Espelho: 856; dreamMirror: Espelho do Lixo: 780. Estes canais podem descrever a mesma resolução em níveis diferentes; não somar como um ledger único.

Reanimações/regenerações de auxiliares anunciadas: antes ; depois .

Sementes de derrotas quase letais na política otimizada: nenhuma.

## Nemesis

| Medida | Antes | Depois |
|---|---|---|
| Vitórias/derrotas BOT | 5/95 | 6/94 |
| Vitória BOT | 5.00% | 6.00% |
| Vitória chefe / IC95% | 95.00% (88.82%–97.85%) | 94.00% (87.52%–97.22%) |
| Motivos das derrotas | max_infection: 31; resources_exhausted: 64 | max_infection: 31; resources_exhausted: 63 |
| Turnos | média 70.23; mediana 71.00; P95 77.00; máximo 84.00 | média 70.30; mediana 71.00; P95 77.00; máximo 84.00 |
| Rodadas | média 35.59; mediana 36.00; P95 39.00; máximo 42.00 | média 35.63; mediana 36.00; P95 39.00; máximo 42.00 |
| Maior fase alcançada | 3: 100 | 3: 100 |
| HP nas derrotas | média 1210.05; mediana 1210.00; P95 1900.00; máximo 2080.00 | média 1210.85; mediana 1205.00; P95 1900.00; máximo 2060.00 |
| Derrotas com ≤10% HP restante | 0 | 0 |
| Mortos | média 1.96; mediana 2.00; P95 2.00; máximo 2.00 | média 1.96; mediana 2.00; P95 2.00; máximo 2.00 |
| Dano/efeito cards | média 810.15; mediana 820.00; P95 920.00; máximo 935.00 | média 810.55; mediana 820.00; P95 920.00; máximo 935.00 |
| Dano/efeito bonuses | média 1185.00; mediana 1100.00; P95 1900.00; máximo 2800.00 | média 1189.00; mediana 1100.00; P95 2000.00; máximo 2800.00 |
| Dano/efeito mainAttack | média 1447.70; mediana 1410.00; P95 2500.00; máximo 2605.00 | média 1460.55; mediana 1425.00; P95 2520.00; máximo 2605.00 |
| Dano/efeito auxiliaryAttack | média 418.05; mediana 470.00; P95 690.00; máximo 835.00 | média 411.85; mediana 420.00; P95 690.00; máximo 765.00 |
| Dano/efeito absorbed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito overkill | média 132.40; mediana 130.00; P95 320.00; máximo 560.00 | média 130.15; mediana 125.00; P95 320.00; máximo 560.00 |
| Dano/efeito bossHealing | média 97.25; mediana 80.00; P95 220.00; máximo 445.00 | média 98.75; mediana 80.00; P95 235.00; máximo 445.00 |
| Dano/efeito bossHealingEvents | média 97.25; mediana 80.00; P95 220.00; máximo 445.00 | média 98.75; mediana 80.00; P95 235.00; máximo 445.00 |
| Dano/efeito possessionRestored | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito daughterHealing | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito rebirth | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito dagger | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito itemImpact | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito bleed | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Canastras finais suja | média 4.72; mediana 5.00; P95 7.00; máximo 8.00 | média 4.71; mediana 5.00; P95 7.00; máximo 8.00 |
| Canastras finais limpa | média 2.40; mediana 2.00; P95 5.00; máximo 6.00 | média 2.35; mediana 2.00; P95 5.00; máximo 6.00 |
| Canastras finais real | média 0.24; mediana 0.00; P95 1.00; máximo 3.00 | média 0.25; mediana 0.00; P95 1.00; máximo 3.00 |
| Canastras finais asas | média 0.09; mediana 0.00; P95 1.00; máximo 2.00 | média 0.10; mediana 0.00; P95 1.00; máximo 2.00 |
| Itens usados |  |  |
| Itens por partida | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Processamento partida (ms) | média 7026.30; mediana 6915.61; P95 10132.44; máximo 12041.31 | média 6592.37; mediana 6482.84; P95 9356.53; máximo 11953.98 |
| CPU partida (ms) | média 8173.31; mediana 8048.00; P95 11469.00; máximo 13844.00 | média 7784.33; mediana 7626.00; P95 10984.00; máximo 13843.00 |
| Planejamento (ms) | média 31.65; mediana 17.06; P95 101.91; máximo 179.72 | média 30.65; mediana 17.13; P95 97.28; máximo 180.58 |
| Turno inteiro (ms) | média 98.22; mediana 52.46; P95 324.38; máximo 2015.01 | média 91.95; mediana 45.80; P95 319.58; máximo 1747.17 |
| Especial ativado | 0 | 0 |
| Pontos de Especial não usados | média 87.00; mediana 75.00; P95 150.00; máximo 275.00 | média 87.00; mediana 75.00; P95 150.00; máximo 275.00 |

Objetivos com resultado estruturado; “não classificado” inclui efeitos imediatos, informação e eventos sem indicador de sucesso. Não foi inferida falha apenas pela redação da mensagem.

| Habilidade/evento | Antes: sucesso/falha/não classificado | Depois: sucesso/falha/não classificado |
|---|---|---|
| infectious_tentacle | 224/445/669 | 222/448/670 |
| stars_hunt | 434/335/769 | 434/343/777 |
| horde_invasion | 0/0/594 | 0/0/597 |
| contaminated_zone | 0/0/285 | 0/0/276 |
| rocket_launcher | 0/0/394 | 0/0/391 |
| viral_reanimation | 0/0/98 | 0/0/92 |
| horde_command | 0/0/165 | 0/0/162 |
| stars_extermination | 11/194/205 | 10/201/211 |
| tentacle_barrage | 75/43/118 | 78/39/117 |
| omega_outbreak | 0/0/132 | 0/0/140 |
| parasite_regeneration | 0/0/44 | 0/0/43 |

Última habilidade anunciada nas derrotas (associação temporal, não causalidade provada): antes viral_reanimation: 4; stars_hunt: 16; rocket_launcher: 8; omega_outbreak: 12; stars_extermination: 26; horde_invasion: 10; contaminated_zone: 12; horde_command: 3; parasite_regeneration: 3; tentacle_barrage: 1; depois viral_reanimation: 3; stars_hunt: 16; rocket_launcher: 9; omega_outbreak: 13; stars_extermination: 27; horde_invasion: 10; contaminated_zone: 9; horde_command: 3; parasite_regeneration: 3; tentacle_barrage: 1.

Pressões positivas por canal/evento, maiores fontes depois: nemesisObjective: stars_hunt: 3445; nemesisObjective: stars_extermination: 2446; nemesisObjective: infectious_tentacle: 2440; nemesisObjective: tentacle_barrage: 644; infection: rocket_launcher:impact:deck_0: 20; infection: rocket_launcher:impact:deck_7,deck_54: 20; infection: rocket_launcher:impact:deck_68: 12; infection: rocket_launcher:impact:deck_46: 10; infection: rocket_launcher:impact:deck_32: 10; infection: rocket_launcher:impact:deck_44: 10; infection: rocket_launcher:impact:deck_26: 10; infection: rocket_launcher:impact:deck_98: 10. Estes canais podem descrever a mesma resolução em níveis diferentes; não somar como um ledger único.

Reanimações/regenerações de auxiliares anunciadas: antes viral_reanimation: 98; parasite_regeneration: 44; depois viral_reanimation: 92; parasite_regeneration: 43.

Sementes de derrotas quase letais na política otimizada: nenhuma.

## Lady Dimitrescu

| Medida | Antes | Depois |
|---|---|---|
| Vitórias/derrotas BOT | 3/97 | 3/97 |
| Vitória BOT | 3.00% | 3.00% |
| Vitória chefe / IC95% | 97.00% (91.55%–98.97%) | 97.00% (91.55%–98.97%) |
| Motivos das derrotas | insufficient_final_strike: 3; max_blood: 24; resources_exhausted: 70 | insufficient_final_strike: 3; max_blood: 27; resources_exhausted: 67 |
| Turnos | média 66.85; mediana 70.00; P95 79.00; máximo 87.00 | média 66.63; mediana 69.00; P95 79.00; máximo 87.00 |
| Rodadas | média 33.82; mediana 35.00; P95 40.00; máximo 44.00 | média 33.72; mediana 35.00; P95 40.00; máximo 44.00 |
| Maior fase alcançada | 2: 4; 3: 96 | 2: 5; 3: 95 |
| HP nas derrotas | média 1571.52; mediana 1700.00; P95 2000.00; máximo 2000.00 | média 1592.85; mediana 1700.00; P95 2000.00; máximo 2000.00 |
| Derrotas com ≤10% HP restante | 0 | 0 |
| Mortos | média 1.83; mediana 2.00; P95 2.00; máximo 2.00 | média 1.83; mediana 2.00; P95 2.00; máximo 2.00 |
| Dano/efeito cards | média 728.40; mediana 770.00; P95 910.00; máximo 920.00 | média 725.70; mediana 770.00; P95 910.00; máximo 920.00 |
| Dano/efeito bonuses | média 1023.00; mediana 1000.00; P95 1900.00; máximo 2200.00 | média 985.00; mediana 900.00; P95 1800.00; máximo 2200.00 |
| Dano/efeito mainAttack | média 923.01; mediana 960.00; P95 2020.00; máximo 2170.00 | média 888.51; mediana 955.00; P95 1886.00; máximo 2160.00 |
| Dano/efeito auxiliaryAttack | média 671.93; mediana 700.00; P95 995.00; máximo 1100.00 | média 669.97; mediana 700.00; P95 955.00; máximo 1080.00 |
| Dano/efeito absorbed | média 116.50; mediana 40.00; P95 440.00; máximo 470.00 | média 105.85; mediana 35.00; P95 430.00; máximo 470.00 |
| Dano/efeito overkill | média 90.92; mediana 77.00; P95 261.00; máximo 486.00 | média 98.32; mediana 84.00; P95 280.00; máximo 530.00 |
| Dano/efeito bossHealing | média 748.26; mediana 804.00; P95 1331.00; máximo 1607.00 | média 732.62; mediana 777.00; P95 1331.00; máximo 1607.00 |
| Dano/efeito bossHealingEvents | média 281.15; mediana 263.00; P95 711.00; máximo 770.00 | média 280.99; mediana 263.00; P95 677.00; máximo 770.00 |
| Dano/efeito possessionRestored | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito daughterHealing | média 296.07; mediana 250.00; P95 720.00; máximo 905.00 | média 294.72; mediana 250.00; P95 720.00; máximo 905.00 |
| Dano/efeito rebirth | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 | média 0.00; mediana 0.00; P95 0.00; máximo 0.00 |
| Dano/efeito dagger | média 300.88; mediana 296.00; P95 644.00; máximo 879.00 | média 299.05; mediana 292.00; P95 644.00; máximo 795.00 |
| Dano/efeito itemImpact | média 170.20; mediana 200.00; P95 300.00; máximo 300.00 | média 170.20; mediana 200.00; P95 300.00; máximo 300.00 |
| Dano/efeito bleed | média 160.00; mediana 120.00; P95 510.00; máximo 720.00 | média 159.14; mediana 120.00; P95 510.00; máximo 765.00 |
| Canastras finais suja | média 4.24; mediana 4.00; P95 7.00; máximo 8.00 | média 4.23; mediana 4.00; P95 7.00; máximo 8.00 |
| Canastras finais limpa | média 1.98; mediana 2.00; P95 4.00; máximo 6.00 | média 1.92; mediana 2.00; P95 4.00; máximo 6.00 |
| Canastras finais real | média 0.20; mediana 0.00; P95 1.00; máximo 2.00 | média 0.21; mediana 0.00; P95 1.00; máximo 2.00 |
| Canastras finais asas | média 0.10; mediana 0.00; P95 1.00; máximo 1.00 | média 0.07; mediana 0.00; P95 1.00; máximo 1.00 |
| Itens usados | anticoagulant: 146; cold_flask: 136; dagger: 141; explosive: 177; relic: 154 | anticoagulant: 146; cold_flask: 138; dagger: 141; explosive: 177; relic: 153 |
| Itens por partida | média 7.54; mediana 7.00; P95 10.00; máximo 12.00 | média 7.55; mediana 7.00; P95 10.00; máximo 12.00 |
| Processamento partida (ms) | média 6003.51; mediana 6299.76; P95 8250.91; máximo 10100.83 | média 4710.75; mediana 4700.80; P95 7164.63; máximo 7587.99 |
| CPU partida (ms) | média 6979.26; mediana 7282.00; P95 9688.00; máximo 11718.00 | média 5660.61; mediana 5718.00; P95 8499.00; máximo 8985.00 |
| Planejamento (ms) | média 29.44; mediana 15.56; P95 94.37; máximo 170.54 | média 22.29; mediana 11.81; P95 73.46; máximo 165.72 |
| Turno inteiro (ms) | média 88.83; mediana 47.77; P95 295.10; máximo 2271.00 | média 69.74; mediana 35.28; P95 231.02; máximo 2126.60 |
| Especial ativado | 0 | 0 |
| Pontos de Especial não usados | média 70.75; mediana 75.00; P95 175.00; máximo 200.00 | média 66.75; mediana 50.00; P95 150.00; máximo 200.00 |

Objetivos com resultado estruturado; “não classificado” inclui efeitos imediatos, informação e eventos sem indicador de sucesso. Não foi inferida falha apenas pela redação da mensagem.

| Habilidade/evento | Antes: sucesso/falha/não classificado | Depois: sucesso/falha/não classificado |
|---|---|---|
| crimson_brand — marcas individuais | 183/697/0 | 184/708/0 |
| blood_tithe | 0/0/964 | 0/0/963 |
| impure_blood | 0/0/879 | 0/0/877 |
| crimson_clot | 0/0/292 | 0/0/284 |
| three_daughters | 0/0/139 | 0/0/137 |
| daughter_bela | 11/38/16 | 11/34/19 |
| daughter_cassandra | 18/37/19 | 18/36/21 |
| daughter_daniela | 0/0/112 | 0/0/110 |
| castle_lockdown | 0/0/233 | 0/0/233 |
| red_wine | 0/0/247 | 0/0/246 |
| cassandra_dead_feast | 0/0/102 | 0/0/100 |

Última habilidade anunciada nas derrotas (associação temporal, não causalidade provada): antes crimson_brand: 24; impure_blood: 14; crimson_clot: 19; blood_tithe: 16; red_wine: 14; castle_lockdown: 10; depois crimson_brand: 25; impure_blood: 16; crimson_clot: 20; blood_tithe: 14; red_wine: 13; castle_lockdown: 9.

Pressões positivas por canal/evento, maiores fontes depois: bossAbility: crimson_brand: 4077; bossAbility: blood_tithe: 3183; bloodChange: Banquete dos Mortos: 1147; bloodChange: Passiva de Bela: 999; bloodChange: Passiva de Cassandra: 888; bloodChange: Sangue Impuro: 309; bloodChange: Morto Profanado enfraquecido: 100. Estes canais podem descrever a mesma resolução em níveis diferentes; não somar como um ledger único.

Reanimações/regenerações de auxiliares anunciadas: antes ; depois .

Sementes de derrotas quase letais na política otimizada: nenhuma.

## Limites da interpretação

A referência de 70% de vitórias dos chefes é para humanos competentes. A amostra mede o BOT, que não usa o Especial automaticamente. Pontos acumulados não equivalem a resgates garantidos: exigem cinco cartas no Lixo, bloqueios e efeitos legais. A ausência desse recurso pode aumentar derrotas e reduzir acesso a cartas, canastras e controle de objetivos. Não existe contrafactual medido de uso do Especial nesta bateria.

Dano individual, bônus, dano no alvo, proteção, auxiliares, cura, dano suspenso/reposto e overkill são canais distintos. Categorias finais são exclusivas por jogo físico; evoluções incrementais estão em cada partida, sem novo crédito integral. Ressurreição da Matriarca aparece em rebirth; reanimações e lifecycle de auxiliares ficam nos eventos brutos. O BOT não representa a capacidade interpretativa de humanos.

O diagnóstico de decisões usa amostras limitadas de estados observáveis por categoria/partida. Não é auditoria exaustiva de todas as jogadas nem prova de optimalidade. Nenhum estado inclui identidades ocultas do parceiro, Monte ou Mortos. Nenhum rebalanceamento, commit, push ou deploy foi aplicado.

## Reprodução, arquivos e verificação final

O smoke executou 36 batalhas/18 pares válidos em 400001–400003. A principal encerrou com 600 pares válidos nas sementes 401001–401100, substituindo o par da Dominadora 401035 por 401101. Os oito processos da fila não compartilham RNG ou estado de partida. O arquivo `metrics/boss-validation-pool-executed.mjs.txt` preserva exatamente a versão executada do escalonador e confere com seu hash; a versão mantida em scripts contém um tratamento posterior mais robusto para retomada de tentativas inválidas, que não muda o combate.

Comandos de reprodução/análise:

```bash
node --test tests/*.test.mjs
node scripts/boss-cooperative-validation.mjs --run --count=3 --max-attempts=3 --start=400001 --output=docs/metrics/boss-validation-smoke-repro.json
node scripts/boss-cooperative-validation.mjs --run --count=100 --start=401001 --jobs=6 --output=docs/metrics/boss-validation-repro.json
node scripts/boss-validation-report.mjs docs/metrics/boss-validation-1200.json
node scripts/boss-validation-decisions.mjs
node scripts/boss-validation-mirror-repro.mjs
```

O timeout depende do custo computacional: uma reprodução em outra máquina pode concluir o par 401035 ou censurar outra semente; preservar todas as tentativas e parear somente as válidas. A geração de tabelas está em `scripts/boss-validation-markdown.mjs`; o resumo executivo deste relatório foi revisado manualmente e deve ser preservado antes de regenerar o arquivo.

Arquivos alterados/criados nesta etapa: instrumentação em `scripts/canastra-hp-battle.mjs`; executor em `scripts/boss-cooperative-validation.mjs`; escalonador, geradores de análise/tabelas e reprodutor em `scripts/boss-validation-*.mjs`; este relatório e os dados/logs/arquivos comprimidos em `docs/metrics/boss-validation-*`; links de retomada no handoff e guia. Não foram editados os arquivos das políticas nem do motor, regras, UI ou assets nesta tarefa. Seus hashes, assim como os do harness de combate, foram conferidos após o lote.

A suíte foi repetida ao final: **1.636 testes, 1.632 aprovados, zero falhas, quatro ignorados e zero cancelados**, em `metrics/boss-validation-tests-final.log`. Os ignorados continuam sendo os quatro replays históricos condicionados a hashes de balanceamento anteriores. `git diff --check` não apontou erros. Nenhum commit, push ou deploy foi realizado.
