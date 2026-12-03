# Codex — Reorganização do perfil do jogador (22/11/2026)

## Objetivo

**Implementar** uma melhoria cuidadosa de UX/UI da área **Meu Perfil** do jogo Buraco, deixando-a mais clara, agradável e útil, **sem remover funções existentes**. O usuário aprovou a proposta de transformar o perfil numa central do jogador. Preserve a identidade visual **escura com dourado**, mas modernize espaçamento, hierarquia, componentes e legibilidade de forma moderada. Não recrie o jogo, não altere o menu de configuração da partida além do pequeno cartão de conta e não redesenhe a mecânica.

**Projeto local de referência:** `D:\Sistemas DEV\Buraco`.

## Segurança e escopo (obrigatório)

- Inspecione `git status --short` antes de editar. Existem modificações NÃO COMMITADAS em BOT/chefes, `app.js`, `service-worker.js`, testes e arquivos novos. **Preserve integralmente o trabalho existente**; não use reset, clean, checkout, restore, stash ou substituições de arquivos alheios.
- Antes de mudar código, leia o suficiente de `js/account-page.js`, `js/account-auth.js`, `js/account-profile.js`, `js/history-store.js`, `js/history-totals.js`, `js/history-comparison.js`, `js/match-history.js`, `styles/profile.css`, `styles/account.css`, `tests/account-page.browser.mjs`, `tests/history-*.test.mjs` e da seção principal de `index.html`.
- Escopo principal: **perfil, seu cartão de acesso no menu, CSS e testes pertinentes**. Evite tocar no `app.js` ou no `service-worker.js` porque há alterações locais de outra tarefa. Não altere o BOT, os chefes, cartas, jogabilidade, placares originais, balanceamento, dados históricos ou esquema Firebase.
- **Sem commits, push, deploy, operações externas ou migrações de banco.** Não inclua bibliotecas, rastreadores ou assets remotos novos.
- **Não rode simulações de partidas** e não rode a suíte global pesada. Execute somente testes unitários/browser direcionados ao perfil/histórico/confrontos. Não alegue testes que não realizou.

## O que implementar (prioridade)

### 1. Navegação clara em QUATRO abas
Reorganize a janela de perfil para estas abas com rótulos em português:
- **Resumo** — primeira aba ao abrir; identidade, estatísticas principais, breve panorama do desempenho e partidas recentes.
- **Partidas** — histórico completo com filtros e detalhes expansíveis.
- **Confrontos** — comparações com outro jogador, adversários vs parceiros e histórico relacionado. Preserve o cálculo atual por UID.
- **Conta** — edição de nome, chave Pix, email somente leitura, reset de senha; preserve validações e fluxo atual.

Reaproveite a estrutura de `dialog`, os controles de acessibilidade (tablist, tab, tabpanel, setas, Home/End), a restauração de foco, a animação com `prefers-reduced-motion` e o botão voltar. Faça a nova estrutura compatível com desktop e celular; não deixe abas cortadas ou controles impossíveis de tocar.

### 2. Resumo objetivo e verdadeiro
- Cabeçalho com monograma/nome como hoje; se quiser, subtítulo neutro.
- Cards compactos para **Partidas**, **Vitórias**, **Taxa de vitórias**, **Melhor placar** e/ou último resultado. Só mostre números que podem ser calculados de maneira confiável dos dados existentes. Não invente níveis, troféus, rankings, conquistas, avatares customizados ou sequências sem fonte confiável.
- Deixe explícito o **escopo** das estatísticas: "Entre jogadores" como padrão ou seletor segmentado `Entre jogadores / Contra bots / Chefes`, se puder calcular sem ambiguidades. **Nunca** misture os grupos silenciosamente. Se não houver partida, mostre estado vazio útil em vez de zeros enganadores.
- Mostre um bloco de **últimas partidas** curto (ex.: até três) com acesso evidente à aba Partidas; reaproveite o mesmo cartão de partida para evitar duplicação.
- O cartão no menu principal atualmente mostra apenas partidas **entre jogadores**; mantenha isso consistente com o resumo e **explicite o escopo no texto visível** para evitar que "68% vitórias" pareça a taxa de TODOS os modos.
- **Não ponha dados demonstrativos ou números fictícios em produção.**

### 3. Histórico organizado e filtros úteis
- Mova o histórico da aba atual para **Partidas**.
- Use rótulos de resultado e categoria claros; mantenha detalhes expansíveis: data, participantes, placar, canastras, Mortos, regras específicas da Dominação, nota sobre histórico antigo etc.
- Preserve os filtros existentes e acrescente somente os simples e sustentados pelos registros (por exemplo: resultado e modalidade; período e adversário apenas se implementação realmente simples e dados íntegros). Não aumente desnecessariamente a complexidade do componente.
- **Clarifique "Todas" x "Testes"**: testes podem aparecer no histórico, mas ficam explicitamente excluídos das estatísticas. Evite interpretar a soma de cards como total em um filtro se a lista está incompleta/carregando; mantenha estados de carregamento/erro e paginação/assinatura.
- Verifique os rótulos de todos os chefes, incluindo **Rainha Nehelenia** e **Nemesis**. No código atual `modes` não contém todos os nomes; use nomes oficiais do menu e ids reais do histórico.
- Não mude a definição de vencedores, empate, bestScore, categoria, resultado legado ou a origem dos dados.

### 4. Confrontos sem regressão
- Preserve seleção de jogador por UID, filtro adversário/parceiro, modalidade, barra, estatísticas, sequência, placar e partidas.
- Deixe filtros/linguagem mais claros e faça a página boa em 320–600px; nomes longos e tabelas não podem estourar.
- Garanta estados vazios quando não há confrontos ou ainda não há histórico suficiente. Evite apresentar comparação parcial como conclusiva se mais registros estão sendo carregados.

### 5. Conta: mais limpa e discreta
- Mantenha `nome`, `chave Pix`, `e-mail` em readonly, `Salvar alterações` e `Redefinir senha por e-mail`.
- Deixe a chave Pix **mascarada inicialmente** com botão `Mostrar/Ocultar` acessível, sem perder o valor ou enviá-lo a terceiros.
- Preserve `normalizeProfile` e salvamento atual; nenhuma mudança em login/Firebase necessária. Estados de salvamento, erro e sucesso compreensíveis.

### 6. Polimento visual
- Reutilizar paleta, tipografia e a linguagem premium escura/dourada do perfil. Melhorar respiro, ênfase numérica, cabeçalhos, estados vazios, mobile, foco por teclado, sem animações excessivas.
- Priorizar **organização** sobre novos recursos. Não criar páginas redundantes ou vários componentes difíceis de manter. Evitar inline CSS/duplicação, sempre que razoável.

## Validação de aceite
1. Desktop e mobile: navegação por toque, teclado, Escape e retorno de foco; a janela abre em Resumo, as outras três abas funcionam.
2. Testar perfil sem partidas, com poucas partidas, com bots, com chefes, com testes, com resultados legados, com nome longo e sem confrontos.
3. Estatísticas, rótulos de filtros e escopo entre jogadores/bots/chefes são honestos; nenhuma partida de teste entra em winRate; dados incompletos são assinalados como tais.
4. Edição de nome/PIX, alternância de visibilidade, reset de senha e histórico paginado/assinado funcionam.
5. Executar apenas testes específicos em `tests/account-page.browser.mjs`, `tests/account-auth.browser.mjs`, `tests/account-profile.test.mjs`, `tests/history-comparison.test.mjs`, `tests/history-totals.test.mjs`, `tests/history-store.test.mjs`, `tests/match-history.test.mjs` conforme alterações, adicionando casos focados. Se a infraestrutura browser não estiver disponível, relate claramente, sem fingir sucesso.
6. Revisar o diff final contra o estado inicial para garantir que alterações do BOT/chefes e outros arquivos preexistentes foram preservados.
7. Não correr testes de batalhas/simulações para avaliar essa tarefa.

## Entrega
Implementar o pacote pequeno com código e testes. Ao concluir, explicar em português:
- o que mudou em cada aba e no cartão do menu;
- quais arquivos foram alterados;
- resultados dos testes direcionados, com falhas/limitações explícitas;
- o que ficou deliberadamente para uma segunda fase (gráficos de evolução, conquistas, ranking, avatares personalizáveis);
- confirmar **sem commit, sem deploy, sem alteração das regras ou dos dados existentes**.

**Evite overengineering**: se uma funcionalidade secundária exigir mudança arriscada de dados ou muita lógica nova, mantenha a existente e sinalize como futura melhoria. A prioridade é uma UI clara, estável e agradável.
