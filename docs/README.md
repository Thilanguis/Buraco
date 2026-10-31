# Guia da documentação do Buraco

> Estado vigente em 31/10/2026: avaliação do Lixo reconhece contribuições naturais longas conhecidas, preserva a referência pré-compra corrigida e não usa a proteção absoluta de dez cartas. [Fechamento e playtest local](FECHAMENTO_LIXO_PLAYTEST_2026-10-31.md). Última suíte: 1.673 testes, 1.669 aprovados (após remover três testes duplicados idênticos), zero falhas e quatro ignorados históricos. [Rodada final de 60 partidas](BALANCEAMENTO_ATUAL_60_PARTIDAS_2026-10-31.md): 55 vitórias dos chefes contra BOTs; isso não estima a meta humana de 70%. HPs e regras mantidos. Não reabrir a otimização nesta fase; próximo passo: playtest humano. Referências datadas abaixo descrevem seus respectivos lotes.

## O que ler hoje

[Revisão estratégica profunda de 30/10](RELATORIO_REVISAO_ESTRATEGICA_COOPERATIVA_2026-10-30.md): correções comprovadas, auditor limitado, candidatos rejeitados e validação pareada da política final. Busca de seis ações não foi ativada por regressões; competência geral ainda não demonstrada. Especial automático permanece proibido ao BOT pelo motor vigente.

[Correção de Jogo Espelhado e validação em 100 sementes novas](RELATORIO_CORRECAO_JOGO_ESPELHADO.md): substitui a pendência de fluxo identificada na bateria de 1.200 batalhas; não altera balanceamento.

Bateria estatística concluída: [1.200 batalhas válidas, limitações do BOT e diagnóstico dos seis chefes](RELATORIO_VALIDACAO_1200_CHEFES.md). Nenhum rebalanceamento aplicado; separar a taxa dos BOTs da referência para humanos.

BOT cooperativo de 29/10: [lote inicial](ARQUIVO_HISTORICO/BOT_COOPERATIVO_2026-10-29.md) e [correções estratégicas/otimização](ARQUIVO_HISTORICO/BOT_COOPERATIVO_OTIMIZACAO_2026-10-29.md). Regras/HP preservados; dados em `docs/metrics/bot-cooperativo-otimizacao-2026-10-29.json`. A bateria maior foi executada posteriormente e está no relatório de 1.200 batalhas acima. Resultados de BOT não estimam vitórias humanas.

| Documento | Papel |
| --- | --- |
| [Regras do modo Chefe](DOCUMENTACAO_CHEFE_DA_MESA.md) | Especificação funcional vigente: combate, chefes, itens, Especial, BOT, apresentação e saves |
| [Inventário](INVENTARIO_HABILIDADES_CHEFES.md) | Catálogo curto de habilidades/fases/pesos; não outro relatório de sessão |
| [Checklist do playtest](CHECKLIST_PLAYTEST_CHEFES_2026-10-10_ATUALIZADO.md) | Único status: concluído técnico, pendente e homologação humana |
| [Checklist permanente](CHECKLIST_REGRESSOES_E_ATUALIZACOES.md) | Prevenção de regressões antes de mudanças |
| [Handoff](HANDOFF_DESENVOLVIMENTO_BURACO.md) | Contexto curto para retomar; não autorização nem especificação duplicada |
| [Histórico consolidado](ARQUIVO_HISTORICO/HISTORICO_CHEFES_2026-10.md) | Etapas1/2, relatórios datados, métricas explicadas, decisões antigas e propostas, com índice por nome original |

## O que foi reunido

Os 21 documentos datados antes soltos na raiz, incluindo o catálogo paralelo [REGRAS_VIGENTES_SEIS_CHEFES_2026-10-13.md](ARQUIVO_HISTORICO/HISTORICO_CHEFES_2026-10.md#arquivo-regras-vigentes-seis-chefes-2026-10-13), e seis relatos da antiga pasta histórica estão integralmente no mesmo arquivo. O checklist original e os contextos anteriores também foram preservados lá. Relatos antigos podem dizer “final”, “atual”, “pendente” ou trazer números superados: valem para sua data, não para a implementação vigente.

Métricas, traços comprimidos e JSON de experimentos **não foram movidos**: `docs/metrics/` e `docs/experiments/` continuam nos caminhos usados pelos testes/scripts. Originais dos documentos são recuperáveis no Git até005ff9d.

Alguns geradores históricos, como `scripts/boss-consolidated-report.mjs`, ainda escrevem nomes datados antigos. Não os executar só para “atualizar docs”: isso pode recriar relatórios fora do arquivo e misturar medições de versões diferentes. Nova execução exige escopo/versão próprios; não alterar esses scripts nesta revisão documental.

O.gdoc é ponteiro remoto histórico. Nenhum Google Doc/Drive foi atualizado. Logs em.cache são evidências locais ignoradas pelo Git, não resultados de outra rodada.

## Demais áreas do projeto

- [Login/Firebase](login-firebase.md): autenticação, perfis, persistência, regras e publicação.
- [Acesso ao DevTools](devtools-firebase.md): trava de interface e suas limitações de segurança; prioridade dos comandos está na documentação funcional.
- [Histórico/perfil](historico-perfil.md) e [confrontos](confrontos-perfil.md): comportamento atual dessas telas.
- [Importação do histórico legado](importacao-historico-legado.md) e [correção em tempo real](correcao-historico-tempo-real.md): registros técnicos específicos, não regras dos chefes.

Esses documentos de infraestrutura/perfil foram mantidos separados porque tratam de assuntos diferentes, não das etapas repetidas do modo Chefe.

## Regra de manutenção

Código/testes são a fonte executável. Alteração de regra estável atualiza especificação e inventário quando pertinente; status muda somente no checklist. Resultado datado vai ao histórico, sem reescrever medições antigas. Handoff aponta para esses arquivos e registra só contexto/limites.

Não declarar homologação humana por testes de BOT, fixtures ou duas telas simuladas. Não reabrir tarefa concluída por encontrar um checkbox antigo no arquivo histórico. Documentação não autoriza commit, push, deploy, escrita remota ou implementação de propostas.

Antes de substituir/remover feature, consultar o checklist permanente e auditar dependências: som, animação, HUD, acessibilidade, eventos/saves, BOT/timers, Firebase/revisão, Service Worker/assets e testes. Preserve comportamentos acoplados; sem destino claro, pedir decisão em vez de removê-los.
