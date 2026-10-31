# Handoff de desenvolvimento — Buraco

> Estado vigente em 31/10/2026: avaliação do Lixo reconhece contribuições naturais longas conhecidas, preserva a referência pré-compra corrigida e não usa a proteção absoluta de dez cartas. [Fechamento e playtest local](FECHAMENTO_LIXO_PLAYTEST_2026-10-31.md). Última suíte: 1.673 testes, 1.669 aprovados (após remover três testes duplicados idênticos), zero falhas e quatro ignorados históricos. [Rodada final de 60 partidas](BALANCEAMENTO_ATUAL_60_PARTIDAS_2026-10-31.md): 55 vitórias dos chefes contra BOTs; isso não estima a meta humana de 70%. HPs e regras mantidos. Não reabrir a otimização nesta fase; próximo passo: playtest humano. Referências datadas abaixo descrevem seus respectivos lotes.

Atualizado em 30/10/2026 após a revisão estratégica cooperativa. É contexto de retomada, não especificação paralela nem autorização para começar tarefas.

Revisão mais recente: [diagnóstico estratégico, correções ativas e candidatos rejeitados](RELATORIO_REVISAO_ESTRATEGICA_COOPERATIVA_2026-10-30.md). A busca ativa continua em até três ações; seis ações e geração suplementar ficaram no auditor, desligadas em produção por regressões. Cartas Mortas de Fish Eye não recebem valor de Joker utilizável; o descarte do prazo é projetado canonicamente. A extensão final em jogo sujo é restrita à última carta, sem passe genérico. Especial exige ativador humano. Competência geral ainda não demonstrada: não iniciar rebalanceamento a partir destes BOTs.

Coorte final: **90 pares/180 partidas completas**, sementes novas 403301–403315, vitórias totais **7→7**. Nehelenia: +2.535 dano e +5 Mortos, mas vitória perdida em 403301 e recuperada em outra semente, além de uma Ás-a-Ás a menos. Não esconder esse resultado sob uma alegação de melhora geral. Os demais cinco chefes mantiveram resultados nessa amostra. Métricas e limites no relatório.

Contexto anterior: [correções estratégicas e otimização cooperativa](ARQUIVO_HISTORICO/BOT_COOPERATIVO_OTIMIZACAO_2026-10-29.md), após o [horizonte inicial](ARQUIVO_HISTORICO/BOT_COOPERATIVO_2026-10-29.md). Preserva até três ações, extensões finais, Mortos/Lixo, proteção das construções e obrigações públicas. Nenhuma regra, HP ou outro modo mudou.

## Leia somente o necessário

| Pergunta | Referência |
| --- | --- |
| Como funciona hoje? | [Documentação funcional](DOCUMENTACAO_CHEFE_DA_MESA.md) |
| Quais habilidades/fases/pesos existem? | [Inventário](INVENTARIO_HABILIDADES_CHEFES.md) |
| O que terminou e o que falta? | [Checklist de playtest](CHECKLIST_PLAYTEST_CHEFES_2026-10-10_ATUALIZADO.md) |
| O que não pode regredir? | [Checklist permanente](CHECKLIST_REGRESSOES_E_ATUALIZACOES.md) |
| Como chegaram a essas decisões? | [Histórico único de etapas, relatórios e propostas](ARQUIVO_HISTORICO/HISTORICO_CHEFES_2026-10.md) |

Código local em `D:/Sistemas DEV/Buraco` é a fonte executável. Preservar alterações/staging do usuário. Não substituir por cópias remotas nem fazer commit/push/deploy ou escrita externa sem novo pedido.

## Estado de retomada

Jogo Espelhado corrigido no planejador, sem alteração do motor/balanceamento. [Implementação e 100 pares novos](RELATORIO_CORRECAO_JOGO_ESPELHADO.md): omissões artificiais 337→0, vitórias BOT 5→12; escolhas falsas e penalidades preservadas. Suíte daquele lote: 1.645 testes, 1.641 aprovados, zero falhas, quatro ignorados. O achado pendente do relatório de 1.200 batalhas está resolvido; suas métricas históricas permanecem intactas.

Pacote dos seis chefes de 13/10 aplicado; saves sem replay/curas retroativas e cobranças anunciadas preservadas. Itens/BOT da Lady, dez Flores, três zumbis em qualquer fase e Especial dos cinco resgates do Lixo permanecem vigentes. Números e regras ficam na documentação, não são repetidos aqui.

As seis PNGs e MP3s, voo das cinco cartas e barra ao lado do X já estão implementados. Não retomar P3-06 como “criar animação”; falta aceite em hardware/playtest humano. Seleção direta dos itens, prioridade do DevTools e calibração de áudio também foram entregues.

Última suíte completa, 30/10: **1.661 testes, 1.657 aprovados, zero falhas e quatro ignorados históricos**, log `docs/metrics/cooperative-deep-final-tests.log`. As contagens anteriores pertencem às suas execuções datadas. O teste do laboratório foi corrigido no lote anterior, sem restaurar limite de zumbis por fase.

Experimento maior executado a pedido: **600 pares válidos/1.200 batalhas na análise**, mais duas tentativas de um par excluído por timeout. [Diagnóstico completo](RELATORIO_VALIDACAO_1200_CHEFES.md). Vitórias BOT 31→34; não demonstra melhora geral nem estima taxa humana. A bateria identificou o conflito de Jogo Espelhado, posteriormente corrigido no lote indicado em “Estado de retomada”. Nenhum rebalanceamento foi aplicado. Dados, hashes, seeds e logs em `docs/metrics/boss-validation-*`.

Meta 70% contra humanos não medida. Testes de armazenamento/duas telas simuladas não homologam Firebase autenticado ou tablets físicos. Duas propostas da Lady continuam apenas propostas. Google Doc remoto não foi sincronizado; o.gdoc é ponteiro histórico.

## Organização atual

Relatórios datados/Etapas1 e2/experimentos/propostas estão juntos em `docs/ARQUIVO_HISTORICO/HISTORICO_CHEFES_2026-10.md`, com índice por nome original e evidências preservadas. JSON/CSV/traços em `docs/metrics` e `docs/experiments` não mudaram de caminho. Catálogo paralelo de regras foi arquivado: consultar especificação e inventário.

Referências históricas: `6fd9a02` (testes/métricas), `d01b4d7` (balanceamento), `005ff9d` (documentos anteriores) e `0295793` (consolidação documental). O lote de inteligência de29/10 executou os testes e batalhas descritos no relatório próprio, sem novo commit, push ou deploy.
