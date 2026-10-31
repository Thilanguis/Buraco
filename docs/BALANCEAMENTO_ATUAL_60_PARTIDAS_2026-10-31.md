# Seis chefes: rodada econômica de balanceamento — 31/10/2026

**60 partidas completas, dez por chefe, sementes 408101–408110. Zero partidas excluídas ou substituídas. BOT e regras congelados; nenhum balanceamento aplicado.**

Execução do motor/`botEngine` atuais com baralho físico de 108 cartas, conservação nos commits, Mortos, Lixo, habilidades, auxiliares e itens. Interfaces/rede/pausas visuais são adaptadas. `system=current` não sobrescreve o dano nem os HPs; constantes históricas no loader não são usadas para modificá-los nessa opção. Fonte e baseline estão identificados por hashes. Não foi reaberta a otimização do BOT nem executada nova suíte completa: somente esta rodada e sua análise.

## Resultado observado

Canastras são quantidades finais exclusivas **nas dez partidas**, não médias. Dano e HP restante são médias por partida, incluindo vitórias com HP zero. Dano principal da Lady na tabela não inclui Adaga, mostrada separadamente abaixo.

| Chefe | HP atual | Vitórias do chefe | Reais / Ás-a-Ás finais | Dano principal médio | HP restante médio | Mortos por partida |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Banqueiro | 2.650 | 10/10 | 0 / 0 | 992,5 | 1.657,5 | 0,9 |
| Dominadora | 2.800 | 9/10 | 2 / 2 | 2.162 | 1.205,5 | 1,9 |
| Matriarca | 2.300 | 10/10 | 1 / 0 | 1.122,5 | 1.441,5 | 1,4 |
| Nehelenia | 2.400 | 7/10 | 0 / 3 | 1.644 | 756 | 1,5 |
| Nemesis | 2.500 | 9/10 | 3 / 1 | 1.668,5 | 917,5 | 2,0 |
| Dimitrescu | 2.000 | 10/10 | 3 / 2 | 943,5 | 1.692,2 | 1,6 |

Total: **55 vitórias dos chefes e cinco do BOT**. Os 91,7% são desta amostra de BOTs; **não estimam vitórias contra dupla humana competente**. Dez partidas por chefe são uma triagem pequena. Os 70% da Nehelenia também não confirmam a meta humana.

Foram nove Reais finais e oito Ás-a-Ás finais. Contando categorias alcançadas antes de evoluir, foram 13 visitas únicas de jogos físicos à categoria Real e oito à Ás-a-Ás. Não adicionar novamente bônus completos nessas evoluções. **52 partidas terminaram sem Ás-a-Ás, oito com uma, nenhuma com duas ou mais.** Portanto esta rodada não mede o efeito de duas Ás-a-Ás contra cada chefe.

O sistema atual usa Suja100, Limpa200, Real500 e Ás-a-Ás1.000, com incremento e dano das cartas preservados. Não houve comparação experimental nesta rodada com os bônus antigos; não atribuir causalmente uma diferença de dificuldade ao aumento dos bônus somente por estes resultados.

## Por que cada equipe perdeu

| Chefe | Finais das dez partidas | Implicação |
| --- | --- | --- |
| Banqueiro | 10 Dívida máxima | Monte ainda tinha, em média, 18,5 cartas. A pressão da Dívida encerra a luta antes de desenvolver a mesa |
| Dominadora | 7 esgotamentos, 2 dupla dominada, 1 vitória BOT | Chega perto dos dois Mortos; cura principal média 567,5. Dano acumulado não equivale a progresso líquido |
| Matriarca | 10 Flores máximas | Monte ainda tinha 24,5 cartas em média. O limite de dez Flores e sua alimentação importam mais que inferir HP pelo dano bruto |
| Nehelenia | 6 cinco Espelhos, 1 esgotamento, 3 vitórias BOT | Derrota especial continua predominante, mesmo com boa produção em algumas partidas |
| Nemesis | 6 esgotamentos, 3 Infecção máxima, 1 vitória BOT | Dois Mortos por partida; 409 de dano auxiliar e 86 de cura principal em média desviam/recuperam dano |
| Lady | 8 esgotamentos, 2 Sede máxima | Cura principal média 970,4, regeneração das filhas 390, absorção 170,5, dano auxiliar 634,6 |

Na Lady, somar os 943,5 de ataque principal aos 334,7 de transferência da Adaga dá 1.278,2 de dano principal total médio identificado. A cura de 970,4 recupera aproximadamente 76% disso: o saldo médio é só 307,8, compatível com 1.692,2 HP restantes. O desafio não se resume a HP inicial.

## Proposta pontual, sem aplicar mudanças

**Manter os seis HPs atuais para o primeiro playtest humano. Não aumentá-los por receio dos bônus altos.** A rodada não encontrou uso frequente de Reais/Ás-a-Ás suficiente para fundamentar novo aumento, e não há calibração que converta resultados deste BOT em taxa humana.

Prioridades para fechar o balanceamento:

1. **Lady primeiro:** verificar se humanos também chegam ao esgotamento com pouco progresso líquido. Se isso se repetir, o primeiro parâmetro a revisar é a cura principal, antes de reduzir os 2.000 HP ou mexer nas filhas/itens. Medir cura efetiva e transferência da Adaga no playtest evita alterar o parâmetro errado.
2. **Banqueiro e Matriarca:** verificar se humanos conseguem conter Dívida/Flores enquanto desenvolvem jogos. Se não, revisar a pressão por falha/ritmo do recurso que encerra a luta, antes de usar HP para compensar. Não aumentar limites ou reduzir cobranças automaticamente a partir de BOTs.
3. **Dominadora, Nehelenia e Nemesis:** manter o pacote atual no primeiro teste humano. Registrar cura, alvo dos ataques e causa exata das derrotas. O 7/10 da Nehelenia é apenas um resultado BOT pequeno, não homologação.

**Não proponho um novo número de HP ou de penalidade como se fosse calibrado para 70% humano:** estes dados não identificam esse número. A proposta concreta nesta etapa é manter os HPs, priorizar os três mecanismos acima na validação humana e, se necessário, mudar um parâmetro causal por vez após aprovação. Não houve sinais para reiniciar uma auditoria do BOT.

Para o aceite humano, registrar por chefe: composição da dupla (dois humanos ou humano+BOT), resultado, HP final, causa, canastras, Mortos, cura e rodada da derrota. Manter os dois tipos de dupla separados: humano+BOT testa parceria; a meta de 70% exige observação de dupla humana competente.

## Evidências

- `docs/metrics/boss-balance-current-60.json`: 60 resultados individuais, hashes, sementes e caminhos dos traços.
- `docs/metrics/boss-balance-current-summary.json`: contagens, médias, causas, cura/absorção e distribuição das Ás-a-Ás.
- `docs/metrics/boss-balance-current-raw/sixty/`: replays comprimidos.
- Execução: `scripts/boss-balance-current-60.mjs`; agregação: `scripts/boss-balance-current-summary.mjs`.

`node scripts/boss-balance-current-summary.mjs` apenas reanalisa. Não repetir o executor para atualizar o relatório: ele faz outras 60 execuções e sobrescreve sua saída. As fontes permaneceram inalteradas durante a rodada. Sem commit, push, deploy ou alterações de regras/HP/BOT.
