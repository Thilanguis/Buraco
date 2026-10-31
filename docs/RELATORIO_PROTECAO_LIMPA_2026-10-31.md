# Proteção pontual de canastras avançadas — 31/10/2026

**Resultado: zero decisões efetivas de sujar uma canastra evitadas nesta amostra. Custo observado de combate: zero. Não foi demonstrada melhora prática.**

O arquivo de patch não estava disponível. Conforme orientação posterior do usuário, a política foi implementada diretamente no workspace local, sem mudar regras ou publicar o jogo.

## Implementação e baseline

Antes da edição, foram preservadas cópias byte a byte em `tests/fixtures/clean-lixo-before-strategy.txt` e `clean-lixo-before-class.txt`. SHA-256 da estratégia anterior: `6c3fb7c32931c76c07b874d75e48eb777911b2253ed3786150447ce0e1904087`. Loader exclusivo: `tests/clean-lixo-before-loader.mjs`; não reutiliza o baseline de revisões anteriores.

Em `rankBossDiscardPickups`, enquanto houver Monte, candidatos que transformam Limpa/Real/Ás-a-Ás de pelo menos dez cartas em Suja são retirados da classificação. Compras que preservam as construções continuam concorrendo normalmente. A compra sacrificante permanece permitida se sua projeção ou uma continuação conhecida já investigada provar vitória ou evitar uma derrota canônica. Perigo alto sozinho não constitui prova. As exceções são verificadas independentemente de a continuação ter melhor score. Construções menores e Monte vazio conservam a avaliação anterior.

Foram reutilizados `classifyBossMeldKind`, transições, cotações e projeções existentes. Não aumentamos a profundidade nem o orçamento de continuações. O observador opcional `onCleanProtection` registra rejeições sem gravar dados no estado da partida. Motor, outros bots/modalidades, balanceamento, UI e assets permanecem intactos.

## Sete estados reais anteriores

Todas as decisões continuaram iguais. Nenhuma dessas sete compras vence imediatamente. Os seis casos abaixo de dez cartas não entram na nova regra. A única construção de dez cartas possui exceção comprovada de sobrevivência.

| Chefe / semente / turno | Antes→depois | Construção | Resultado | Dano principal imediato antes→depois | Exceção / decisão mudou? |
| --- | --- | --- | --- | --- | --- |
| Dimitrescu / 403301 / 47 | Lixo→Lixo | Limpa, 9 | Suja→Suja | 25→25 | Fora do limite; não |
| Dominadora / 403302 / 52 | Lixo→Lixo | Limpa, 7 | Suja→Suja | 30→30 | Fora do limite; não |
| Dominadora / 403302 / 58 | Lixo→Lixo | Limpa, 9 | Suja→Suja | 20→20 | Fora do limite; não |
| Dominadora / 403304 / 48 | Lixo→Lixo | Limpa, 10 | Suja→Suja | 15→15 | Sobrevivência canônica; não |
| Nemesis / 403308 / 63 | Lixo→Lixo | Limpa, 8 | Suja→Suja | 15→15 | Fora do limite; não |
| Nemesis / 403309 / 40 | Lixo→Lixo | Limpa, 7 | Suja→Suja | 30→30 | Fora do limite; não |
| Nemesis / 403311 / 65 | Lixo→Lixo | Limpa, 9 | Suja→Suja | 20→20 | Fora do limite; não |

No caso de dez cartas, `lossWithoutAction=true` e `lossAfterAction=false` na projeção existente. A regra não deve proibir essa compra. Não atribuímos dano zero a uma compra hipotética do Monte: suas cartas são desconhecidas. Estados, dano e provas estão em `docs/metrics/clean-lixo-seven-before.json` e `clean-lixo-seven-after.json`.

## Comparação curta: 36 partidas

Sementes **405101–405103**, três por chefe e por política: **18 pares válidos/36 partidas completas**, zero exclusões. Baralhos/hash iguais por par, motor e BOT reais com adaptadores de DOM/rede/pausas. Não houve partidas extras nem simulações extensas.

Totais por três partidas. Canastras são categorias finais exclusivas S/L/R/AA; sacrifícios são eventos observados de canastra concluída que virou Suja, de qualquer comprimento — não todos considerados ruins.

| Chefe | Vitórias A→D /3 | Dano principal A→D | Mortos A→D | Canastras S/L/R/AA A→D | Sacrifícios A→D | Compras Lixo A→D | P95 planejamento ms A→D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Banqueiro | 0→0 | 3.235→3.235 | 4→4 | 8/4/0/0→8/4/0/0 | 0→0 | 11→11 | 59,6→53,3 |
| Dominadora | 0→0 | 5.930→5.930 | 6→6 | 16/5/1/0→16/5/1/0 | 0→0 | 19→19 | 1.144,2→1.050,6 |
| Matriarca | 0→0 | 2.325→2.325 | 2→2 | 9/0/0/0→9/0/0/0 | 1→1 | 12→12 | 55,4→87,4 |
| Nehelenia | 0→0 | 2.860→2.860 | 1→1 | 9/2/0/0→9/2/0/0 | 1→1 | 19→19 | 67,3→105,0 |
| Nemesis | 0→0 | 4.880→4.880 | 6→6 | 14/8/2/0→14/8/2/0 | 0→0 | 29→29 | 137,6→108,6 |
| Dimitrescu | 0→0 | 2.690→2.690 | 6→6 | 14/4/1/0→14/4/1/0 | 0→0 | 19→19 | 86,9→97,1 |

Os traços das ações efetivamente executadas são **idênticos nos 18 pares**. Portanto não houve perda/ganho de dano, compras, recursos, Mortos ou categorias finais por esta alteração na amostra. Os dois sacrifícios remanescentes também ocorreram antes. Zero vitórias nesta pequena coorte não estima dificuldade humana.

Os tempos incluem traços e concorrência. Há oscilações de P95, inclusive aumentos em Matriarca/Nehelenia; não são evidência isolada de custo causal do filtro, porque ele não acrescenta projeções e as ações foram idênticas. Não declarar performance homologada em hardware real.

## Quantas vezes a proteção foi acionada?

Reprodução contrafactual das duas políticas sobre **os mesmos 1.068 estados observados de início de turno da política corrigida**, separada da contagem de ações físicas:

- **8 candidatos rejeitados em 5 estados.** Essa é uma contagem reconstruída pelo observador da função, não um contador inserido na execução original.
- **0 escolhas de compra alteradas; 0 sacrifícios efetivamente evitados.** Os oito candidatos já não seriam escolhidos pela política anterior.
- Dimitrescu 405101/turno46: um candidato sacrificante foi retirado; ambas as políticas já escolhiam outro jogo Sujo.
- Nemesis 405102/turnos41 e43: um candidato retirado em cada; ambas já comprariam do Monte.
- Dominadora 405101/turnos54 e66: três e dois candidatos retirados; ambas já comprariam do Monte.

Não confundir oito rejeições de candidatos com oito decisões ruins corrigidas. `clean-lixo-summary.json` separa essas medidas e confirma a igualdade dos traços físicos.

## Testes e recomendação

`boss-clean-lixo-policy.test.mjs`: **9/9 aprovados**. Cobre construção de 10/11/12 cartas, compra legal com Joker recusada pela política, preservação de 7/9 cartas, Monte vazio e exceções de vitória direta, continuação conhecida vencedora e sobrevivência canônica.

Suíte completa: **1.678 testes, 1.674 aprovados, zero falhas e quatro ignorados históricos**, 99 arquivos. Log `docs/metrics/clean-lixo-suite.log`. A primeira expectativa de uma compra de 12 cartas foi corrigida para uma combinação legal; nenhuma regra do motor foi alterada para satisfazer o teste.

**Recomendação: manter provisoriamente como preferência estratégica solicitada, respaldada pelos testes dirigidos, sem anunciar melhora comprovada.** Não apareceu regressão de decisão na amostra, mas ela também não exerceu uma mudança efetiva. Não há base para afirmar que evitamos sacrifícios ruins em partidas completas, nem para calibrar o limite de dez cartas por estes dados. O custo de combate observado foi zero; o benefício prático observado também foi zero.

Arquivos de produção alterados neste lote: somente `js/boss/boss-bot-strategy.js`. Instrumentação/testes: loader e snapshots exclusivos, `tests/boss-clean-lixo-policy.test.mjs`, `scripts/clean-lixo-seven.mjs`, `clean-lixo-activation.mjs`, `clean-lixo-summary.mjs`. Dados completos e hashes em `docs/metrics/clean-lixo-*`; replays em `docs/metrics/clean-lixo-raw/`.

Reprodução da comparação:

```powershell
node --test tests/boss-clean-lixo-policy.test.mjs
node scripts/verificar_suite_chefes.mjs --all
node scripts/clean-lixo-seven.mjs --before
node scripts/clean-lixo-seven.mjs
node scripts/cooperative-deep-validation.mjs --count=3 --start=405101 --output=docs/metrics/clean-lixo-battles.json --before-loader=../tests/clean-lixo-before-loader.mjs --raw-root=docs/metrics/clean-lixo-raw
node scripts/cooperative-deep-analysis.mjs docs/metrics/clean-lixo-battles.json
node scripts/clean-lixo-activation.mjs --before
node scripts/clean-lixo-activation.mjs
node scripts/clean-lixo-summary.mjs
```

Os comandos sobrescrevem os arquivos indicados. Sem branch, commit, push, deploy ou publicação; somente alterações locais.
