import { MATRIARCH_GARDEN, MATRIARCH_MAX_FLOWERS } from '../boss-balance.js';

const ability = (id, name, weight, phases, describe) => ({ id, name, weight, phases, describe });

export const matriarchDefinition = Object.freeze({
  id: 'matriarca_esmeralda',
  mode: 'boss_matriarca',
  name: 'A Matriarca Esmeralda',
  portrait: 'assets/images/boss-elfa.png',
  tableTheme: 'feltro',
  deckTheme: 'holografico',
  accent: '#34d399',
  maxHp: 2300,
  dangerType: 'bloom',
  maxDanger: MATRIARCH_MAX_FLOWERS,
  phaseNames: Object.freeze({ 1: 'Germinacao', 2: 'Jardim Voraz', 3: 'Primavera Eterna' }),
  phaseTaunts: Object.freeze({
    1: 'Toda mesa pode virar um jardim. A de voces ja comecou a criar raizes.',
    2: 'Voces cortaram um galho. Eu trouxe a floresta inteira.',
    3: 'Agora cada carta de voces alimenta a minha primavera.',
  }),
  healReactions: Object.freeze(['A floresta sempre recupera o que lhe pertence.']),
  damageReactions: Object.freeze(['Podem cortar as folhas. As raizes continuam.']),
  finalSpeeches: Object.freeze({
    victory: 'Ate a primavera... pode terminar.',
    defeat: 'Nao restou mesa. Apenas o meu jardim.',
  }),
  phaseIntroAbilities: Object.freeze({
    2: Object.freeze(['twin_vines', 'graft', 'discard_pollen', 'harvest']),
    3: Object.freeze(['royal_bloom', 'emerald_cocoon', 'spring_crown']),
  }),
  abilities: Object.freeze([
    ability('living_seed', 'Semente Viva', 5, [1, 2, 3], () => 'Use a carta marcada no proximo turno para impedir que a semente floresca.'),
    ability('hungry_root', 'Raiz Faminta', 5, [1, 2, 3], () => 'Adicione uma carta legal ao jogo marcado antes do fim da rodada. Se falhar, ela pode gerar uma única nova Raiz na rodada seguinte; uma Raiz já propagada não se propaga novamente.'),
    ability('restorative_dew', 'Orvalho Restaurador', 3, [1, 2, 3], () => 'A cura prevista cai por faixas conforme cartas novas entram legalmente na mesa e zera com 6 cartas.'),
    ability('twin_vines', 'Trepadeiras Gemeas', 4, [2, 3], ({ targetCount = 2 }) => `${targetCount} jogo(s) precisam receber uma carta legal nesta rodada. Uma ou duas falhas: +1 Flor no total.`),
    ability('graft', 'Enxerto', 3, [2, 3], ({ partialHeal = MATRIARCH_GARDEN.graftPartialHeal } = {}) => `Alimente os dois jogos ligados nesta rodada: dois evitam a punição; apenas um cura até ${partialHeal} HP, sem Flor; nenhum gera +1 Flor e pode propagar uma Raiz.`),
    ability('discard_pollen', 'Polen do Lixo', 3, [2, 3], () => 'Se o topo contaminado for pego, ganho +1 Flor e curo ate 30 HP.'),
    ability('harvest', 'Colheita', 2, [2, 3], () => 'A quantidade de cartas na mao do alvo sera avaliada no fim do turno.'),
    ability('royal_bloom', 'Florescimento Real', 4, [3], ({ targetCount = 0 }) => `Cumpra os ${targetCount} objetivos marcados. Falhar em um ou mais dá apenas 1 Flor à Matriarca.`),
    ability('emerald_cocoon', 'Casulo Esmeralda', 3, [3], () => 'Um casulo de 180 pontos absorvera o dano ate ser rompido.'),
    ability('spring_crown', 'Coroa da Primavera', 3, [3], ({ markedThreatName = 'uma ameaça' }) => `A Coroa reforça ${markedThreatName}. Se esse objetivo falhar, nasce uma Raiz Fortalecida na próxima rodada. Essa nova Raiz não cria outras.`),
    Object.freeze({ id: 'rebirth', name: 'Renascimento', weight: 0, phases: Object.freeze([3]), debugOnly: true, describe: () => 'Na fase final, se morrer e tiver pelo menos uma Flor, a Matriarca consome 1 Flor e volta com 300 HP. Só pode renascer uma vez por batalha.' }),
  ]),
});
