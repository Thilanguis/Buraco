# Fechamento da avaliação do Lixo — 31/10/2026

**APTO para playtest manual local com humano + BOT nos seis chefes.** Não é aprovação de balanceamento, publicação ou competência geral.

## Alteração e decisão observada

Baseline exato preservado antes da edição: `tests/fixtures/known-lixo-before-strategy.txt` e `known-lixo-before-class.txt`; hashes em `docs/metrics/known-lixo-final.json`.

Em `rankBossDiscardPickups`, a continuação de uma compra agora pode conter uma contribuição natural longa com as cartas realmente conhecidas da mão/pilha adquirida. Reutiliza os geradores existentes, classificação de sequências e `projectedMovePath`/`simulateBossMove`, com validação e transições canônicas. Prefixos menores continuam candidatos quando uma obrigação impedir um bloco maior. Itens não consumidos não são sacrificados por esse gerador.

O orçamento permanece em até 12 simulações de continuação e duas camadas por compra, sem ativar a busca experimental de seis ações. A referência pré-compra corrigida foi preservada. Não há proteção absoluta de Limpa nem regra por semente, tamanho do Lixo ou limite de dez cartas.

O risco de esgotamento é visível: no estado crítico, o Lixo preserva a última carta do Monte e, após as duas contribuições conhecidas, mantém 20 cartas na mão. O benefício entra pela avaliação das transições/recursos conhecidos, sem bônus arbitrário por pilha grande. `resourceRunway` registra contagens públicas e o risco da compra da última carta; não presume seu valor nem o da mão do parceiro.

| Estado real | Baseline desta tarefa | Agora | Resultado observado |
| --- | --- | --- | --- |
| Lady 403301/47 | Monte | Monte | Inalterado |
| Dominadora 403302/52 | Monte | Monte | Inalterado |
| Dominadora 403302/58 | Monte | Monte | Inalterado |
| Dominadora 403304/48 | Monte | Monte | Inalterado |
| Nemesis 403308/63 | Monte | Monte | Inalterado |
| Nemesis 403309/40 | Monte | Monte | Inalterado |
| **Nemesis 403311/65** | **Monte** | **Lixo, 37 cartas** | **Ás-a-Ás + Limpa reconhecidas canonicamente** |

No caso crítico: 1.730→640 HP na sequência conhecida avaliada, **1.090 de dano principal**, com o custo de sujar a Limpa original incluído na avaliação. A contribuição inicial causa 20; duas contribuições naturais grandes reconhecem os bônus de Ás-a-Ás e Limpa. Restam 20 cartas conhecidas na mão e uma no Monte. Não afirmar que isso reproduz os 1.160 de dano do replay completo antigo: esse valor envolvia ações posteriores e não foi novamente medido nesta rodada.

Nenhuma escolha piorou nos outros seis estados testados. A regressão de escolha do caso crítico foi corrigida; não foi feita nova comparação de partidas completas antes/depois. A identidade oculta da carta do Monte foi trocada no teste sem alterar a decisão. Todos os IDs usados pelas continuações pertencem à mão/pilha publicamente conhecidas.

## Validação encerrada

- Sete regressões reais existentes: aprovadas, com o caso crítico atualizado para exigir Lixo, Ás-a-Ás, Limpa e 1.090 de dano pelo motor.
- Suíte existente: **1.676 testes, 1.672 aprovados, zero falhas e quatro ignorados históricos**, 99 arquivos. Log `docs/metrics/known-lixo-suite.log`. As duas novas asserções numéricas finais do teste existente também foram executadas e aprovadas em seguida.
- **Somente seis partidas de smoke**, uma por chefe, semente 407101: todas completas, sem erros técnicos. Resultados: Banqueiro/Dívida máxima; Dominadora/recursos; Matriarca/Flores; Nehelenia/Espelhos; Nemesis/recursos; Lady/Sede. Todas derrotas do BOT; o smoke verifica execução, não dificuldade ou taxa humana.
- Dados: `docs/metrics/known-lixo-seven.json`, `known-lixo-final.json`, seis `known-lixo-smoke.*.json` e traços `known-lixo-smoke-raw/`.

Produção alterada: somente `js/boss/boss-bot-strategy.js`. Teste existente alterado: `tests/boss-purchase-baseline.test.mjs`. Chefes, HP, bônus, regras, bots normais, Dominação, Amigas e Especial inalterados. Sem branch, worktree, commit, push ou deploy. Esta fase de otimização está encerrada; a próxima atividade é o playtest humano.

## Iniciar e registrar o playtest

No PowerShell, usar o Python disponível e verificado neste computador:

```powershell
& 'C:\Users\gabri\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' -m http.server 8080 --bind 127.0.0.1 --directory 'D:\Sistemas DEV\Buraco'
```

Abrir **http://127.0.0.1:8080/index.html**. Usar o fluxo habitual de acesso e iniciar modo Chefe com humano + BOT; repetir para os seis chefes. Este comando serve somente os arquivos locais e não publica o jogo.

Registrar por ocorrência: chefe, identificação da partida, rodada/turno, quantidades do Monte/Lixo, compra escolhida pelo BOT, construção afetada, HP antes/depois e resultado final. Incluir print antes da compra e após as jogadas; se houver save disponível, guardar junto. Dar atenção a pilhas grandes perto do esgotamento, uso de Joker/2 e contribuições naturais longas. Distinguir uma escolha ruim observada de simples derrota da equipe.
