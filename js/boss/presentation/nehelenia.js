import { neheleniaFailurePoints } from '../boss-balance.js';
import { getBossDiscardSuitOptions } from '../boss-engine.js';

const SPEECHES = Object.freeze({
  false_image: 'A verdade é tão vulgar. Escolham algo mais bonito.',
  mirrored_meld: 'Seu jogo fica muito mais interessante quando vocês já não sabem qual é o verdadeiro.',
  follow_reflection: 'Um cria o reflexo. O outro prova que consegue imitá-lo.',
  dream_theft: 'Esse sonho estava desperdiçado com vocês.',
  discard_mirror: 'Até aquilo que vocês rejeitam ainda quer refletir minha beleza.',
  shattered_mirror: 'Três fragmentos. Só um deles ainda se lembra do que era real.',
  mirror_prison: 'Alguém ficou preso do lado bonito do espelho. Venham buscá-lo, se conseguirem.',
  eternal_nightmare: 'No meu pesadelo, a mentira é sempre a coisa mais familiar.',
  tiger_link: "Tiger's Eye já viu onde seus jogos se tocam. Agora eles vão sentir.",
  tiger_prey: "Tiger's Eye não perde a mesma presa duas vezes.",
  hawk_suit: "Hawk's Eye viu seu descarte antes mesmo de vocês decidirem.",
  hawk_watch: "Hawk's Eye fechou uma das saídas. Eu adoraria ver vocês insistirem nela.",
  fish_marked_card: 'Fish Eye escolheu uma carta. Vamos ver quanto tempo conseguem fingir que não perceberam.',
  fish_inverted: 'Comecem pelo reflexo errado. Talvez, por acidente, encontrem o caminho certo.',
});

function dialogueTarget(context = {}) {
  const gameState = context.gameState;
  const targetPlayerId = context.intent?.payload?.targetPlayerId;
  if (targetPlayerId == null) return '';
  return context.helpers?.playerName?.(gameState, targetPlayerId)
    || gameState?.players?.find((player) => player.id === targetPlayerId)?.name
    || '';
}


const RESULT_CATEGORIES = Object.freeze({
  false_image: 'Ilusão resolvida',
  mirrored_meld: 'Jogo Espelhado resolvido',
  follow_reflection: 'Reflexo resolvido',
  dream_theft: 'Roubo de Sonho resolvido',
  discard_mirror: 'Espelho do Lixo resolvido',
  shattered_mirror: 'Espelho Estilhaçado resolvido',
  mirror_prison: 'Prisão no Espelho resolvida',
  eternal_nightmare: 'Pesadelo resolvido',
  tiger_link: 'Laço do Tigre resolvido',
  tiger_prey: 'Presa Marcada resolvida',
  hawk_suit: 'Olho do Falcão resolvido',
  hawk_watch: 'Vigilância encerrada',
  fish_marked_card: 'Mão no Espelho resolvida',
  fish_inverted: 'Reflexo Invertido encerrado',
});

const ACTION_CATEGORIES = Object.freeze({
  false_image: 'Escolha preparada',
  mirrored_meld: 'Objetivo da rodada',
  follow_reflection: 'Objetivo da rodada',
  dream_theft: 'Escolha preparada',
  discard_mirror: 'Escolha preparada',
  shattered_mirror: 'Escolha preparada',
  mirror_prison: 'Objetivo da rodada',
  eternal_nightmare: 'Escolha preparada',
  tiger_link: 'Objetivo da rodada',
  tiger_prey: 'Objetivo da rodada',
  hawk_suit: 'Objetivo da rodada',
  hawk_watch: 'Restricao ativa agora',
  fish_marked_card: 'Objetivo da rodada',
  fish_inverted: 'Restricao ativa agora',
});

function helpersFor(context = {}) {
  const helpers = context.helpers || {};
  return {
    playerName: helpers.playerName || ((gameState, id) => gameState?.players?.find((player) => player.id === id)?.name || (id == null ? '' : `Jogador ${Number(id) + 1}`)),
    cardLabelAnywhere: helpers.cardLabelAnywhere || (() => 'carta marcada'),
    flowResultEvent: helpers.flowResultEvent || (() => null),
    getBossDefinition: helpers.getBossDefinition || (() => null),
  };
}

function dreamMirrorSummary(gameState) {
  const boss = gameState?.boss || {};
  const progress = Math.round(Math.max(0, Number(boss.danger) || 0) * 20 * 10) / 10;
  return boss.mirrorWorldActive ? `Mundo do Espelho: ${progress}/100 · PRESSÃO ALTA` : `Mundo do Espelho: ${progress}/100`;
}

function mirrorProgress(gameState, intent, helpers) {
  const { playerName, cardLabelAnywhere } = helpers;
  const payload = intent?.payload || {};
  if (intent.abilityId === 'mirrored_meld') {
    const target = playerName(gameState, payload.targetPlayerId);
    if (payload.fed) return `✅ ${target}: verdadeiro`;
    if (payload.failed) return `✕ ${target}: reflexo falso`;
    return `☐ ${target}: escolha I ou II`;
  }
  if (intent.abilityId === 'follow_reflection') {
    const firstName = playerName(gameState, payload.firstPlayerId);
    const secondName = playerName(gameState, payload.secondPlayerId);
    const locked = payload.patternLocked === true;
    const first = locked ? Math.max(0, Number(payload.patternCount) || 0) : Math.max(0, Number(payload.firstPlayedCount) || 0);
    const second = Math.max(0, Number(payload.secondPlayedCount) || 0);
    return locked ? `1º ${firstName}: padrão ${first}\n2º ${secondName}: ${second}/${first}` : `1º ${firstName}: ${first} carta${first === 1 ? '' : 's'}\n2º ${secondName}: aguarda`;
  }
  if (intent.abilityId === 'mirror_prison') return `${payload.fed ? '✅' : '☐'} ${playerName(gameState, payload.rescuerPlayerId)}: Jogo ${Number(payload.meldIndex) + 1}`;
  if (intent.abilityId === 'tiger_link') {
    const fed = new Set(payload.fedMeldIds || []);
    return (payload.targets || []).map((target) => `${fed.has(target.meldId) ? '✅' : '☐'} Jogo ${Number(target.meldIndex) + 1}`).join(' · ');
  }
  if (intent.abilityId === 'tiger_prey') return `${payload.fed ? '✅' : '☐'} ${playerName(gameState, payload.targetPlayerId)}: Jogo ${Number(payload.meldIndex) + 1}`;
  if (intent.abilityId === 'hawk_suit') return `${payload.discardedCorrectSuit ? '✅' : '☐'} ${playerName(gameState, payload.targetPlayerId)}: ${payload.suitLabel || payload.suit}`;
  if (intent.abilityId === 'hawk_watch') return `👁 ${playerName(gameState, payload.targetPlayerId)}: Jogo ${Number(payload.meldIndex) + 1}`;
  if (intent.abilityId === 'fish_marked_card') {
    const done = payload.used || payload.discarded;
    return `${done ? '✅' : '☐'} ${playerName(gameState, payload.targetPlayerId)}: ${cardLabelAnywhere(gameState, payload.cardId)}`;
  }
  if (intent.abilityId === 'fish_inverted') return `${payload.fedExisting ? '✅' : '☐'} ${playerName(gameState, payload.targetPlayerId)}: jogo existente`;
  return dreamMirrorSummary(gameState);
}

export const neheleniaBossPresentation = Object.freeze({
  id: 'nehelenia',
  feminine: true,
  ruleSummary(gameState) {
    const limit = Math.max(1, Number(gameState?.boss?.maxDanger || 5));
    return 'Ao chegar a 100 no Mundo do Espelho, a equipe perde. Cada evolução de canastra reduz esse valor em 4.';
  },
  speech(abilityId, context = {}) {
    const target = dialogueTarget(context);
    if (abilityId === 'mirrored_meld' && target) return `${target}, seu jogo fica muito mais interessante quando você já não sabe qual é o verdadeiro.`;
    if (abilityId === 'dream_theft' && target) return `${target}, esse sonho estava desperdiçado com você.`;
    if (abilityId === 'tiger_prey' && target) return `${target}, Tiger's Eye não perde a mesma presa duas vezes.`;
    if (abilityId === 'hawk_suit' && target) return `${target}, Hawk's Eye viu seu descarte antes mesmo de você decidir.`;
    if (abilityId === 'hawk_watch' && target) return `${target}, Hawk's Eye fechou uma das saídas. Eu adoraria ver você insistir nela.`;
    if (abilityId === 'fish_marked_card' && target) return `${target}, Fish Eye escolheu uma carta. Vamos ver quanto tempo você consegue fingir que não percebeu.`;
    if (abilityId === 'fish_inverted' && target) return `${target}, comece pelo reflexo errado. Talvez, por acidente, encontre o caminho certo.`;
    return SPEECHES[abilityId] || '';
  },
  actionCategory(abilityId) { return ACTION_CATEGORIES[abilityId] || ''; },
  resultCategory(abilityId) { return RESULT_CATEGORIES[abilityId] || ''; },
  finalDanger(gameState) {
    const boss = gameState?.boss || {};
    return { label: 'Mundo do Espelho', value: `${Math.round(Number(boss.danger || 0) * 20 * 10) / 10} / 100` };
  },

  details() { return []; },

  compactAction(context = {}) {
    if (context.intent?.abilityId === 'discard_mirror' && context.intent.payload?.cancelled) {
      return { instruction: 'Espelho encerrado: Lixo bloqueado.', progress: '', consequence: 'Sem punição deste objetivo.' };
    }
    const { gameState, intent } = context;
    if (!intent) return null;
    const helpers = helpersFor(context);
    const { playerName, cardLabelAnywhere } = helpers;
    const payload = intent.payload || {};
    const target = playerName(gameState, payload.targetPlayerId);
    switch (intent.abilityId) {
      case 'false_image': return { instruction: `${target}: ache o reflexo real.`, progress: dreamMirrorSummary(gameState), consequence: 'Erro: a carta fica bloqueada por um turno.' };
      case 'mirrored_meld': return { instruction: `${playerName(gameState, payload.targetPlayerId)}: use 1 carta no reflexo.`, progress: mirrorProgress(gameState, intent, helpers), consequence: `Erro: +${neheleniaFailurePoints(payload, intent.abilityId)} no Mundo do Espelho e o jogador fica Desorientado.` };
      case 'follow_reflection': return { instruction: `${playerName(gameState, payload.firstPlayerId)} define a quantidade de cartas jogadas; ${playerName(gameState, payload.secondPlayerId)} deve igualá-la.`, progress: mirrorProgress(gameState, intent, helpers), consequence: `Falha: +${neheleniaFailurePoints(payload, intent.abilityId)} no Mundo do Espelho.` };
      case 'dream_theft': return { instruction: `${target}: ache o reflexo real.`, progress: dreamMirrorSummary(gameState), consequence: 'Erro: perde o Espelho dos Sonhos' };
      case 'discard_mirror': return { instruction: `${target}, escolha um dos reflexos do Lixo.`, progress: dreamMirrorSummary(gameState), consequence: `Erro: +${neheleniaFailurePoints(payload, intent.abilityId)} no Mundo do Espelho e o Lixo fica selado.` };
      case 'shattered_mirror': return { instruction: `${target}: ache o único falso.`, progress: dreamMirrorSummary(gameState), consequence: 'Erro: duas cartas ficam bloqueadas por um turno.' };
      case 'mirror_prison': {
        const trapped = playerName(gameState, payload.trappedPlayerId);
        const rescuer = playerName(gameState, payload.rescuerPlayerId);
        const failure = Math.max(0, Number(payload.failureMirrorPoints) || 8);
        return { instruction: `${trapped} está preso. ${rescuer}, adicione uma carta ao Jogo ${Number(payload.meldIndex) + 1} até o fim da rodada para libertá-lo.`, progress: mirrorProgress(gameState, intent, helpers), consequence: `Sucesso: sem punição.\nFalha: +${failure} no Mundo do Espelho.` };
      }
      case 'eternal_nightmare': return { instruction: `${target}, acompanhe o reflexo original.`, progress: dreamMirrorSummary(gameState), consequence: `Erro: +${neheleniaFailurePoints(payload, intent.abilityId)} no Mundo do Espelho.` };
      case 'tiger_link': return { instruction: 'Adicione uma carta a cada um dos dois jogos ligados nesta rodada.', progress: mirrorProgress(gameState, intent, helpers), consequence: 'Falha: +12 no Mundo do Espelho e as Garras continuam ativas.' };
      case 'tiger_prey': return { instruction: `${target}: alimente primeiro o Jogo ${Number(payload.meldIndex) + 1}.`, progress: mirrorProgress(gameState, intent, helpers), consequence: 'Até cumprir: outros jogos bloqueados' };
      case 'hawk_suit': {
        const hasSuit = getBossDiscardSuitOptions(gameState, payload.targetPlayerId, payload.suit).length > 0;
        if (!hasSuit && !payload.discardedCorrectSuit) return {
          instruction: `${target} está sem cartas do naipe disponíveis para descarte.`,
          progress: '',
          consequence: payload.ownOptionsConsumed ? 'As opções foram usadas em jogo. Descartar outro naipe bloqueia o Lixo.' : '',
        };
        return { instruction: `${target}: descarte ${payload.suitLabel || payload.suit}.`, progress: mirrorProgress(gameState, intent, helpers), consequence: 'Errar: Lixo bloqueado' };
      }
      case 'hawk_watch': return { instruction: `${target}: não alimente o Jogo ${Number(payload.meldIndex) + 1}.`, progress: mirrorProgress(gameState, intent, helpers), consequence: 'O parceiro pode jogar normalmente.' };
      case 'fish_marked_card': {
        const hand = gameState.players?.find(player => player.id === payload.targetPlayerId)?.hand || [];
        if (payload.used || payload.discarded || !hand.some(card => card.id === payload.cardId)) {
          return { instruction: 'A carta marcada já saiu da mão.', progress: '', consequence: '' };
        }
        return { instruction: `${target}: use ou descarte ${cardLabelAnywhere(gameState, payload.cardId)}.`, progress: mirrorProgress(gameState, intent, helpers), consequence: 'Falha: a carta marcada se torna um Reflexo Morto.' };
      }
      case 'fish_inverted': return { instruction: `${target}: alimente um jogo antes de abrir outro.`, progress: mirrorProgress(gameState, intent, helpers), consequence: 'A restrição continua até o jogador alimentar um jogo existente.' };
      default: return null;
    }
  },

  help(context = {}) {
    const { gameState, intent } = context;
    if (!intent) return null;
    if (intent.abilityId === 'discard_mirror' && intent.payload?.cancelled) return 'O Lixo está bloqueado. Este Espelho foi encerrado sem punição.';
    const { playerName } = helpersFor(context);
    const payload = intent.payload || {};
    const target = playerName(gameState, payload.targetPlayerId);
    switch (intent.abilityId) {
      case 'mirrored_meld': return `${target}: jogue uma carta no reflexo verdadeiro. Errar ou ignorar acrescenta ${neheleniaFailurePoints(payload, intent.abilityId)} ao Mundo do Espelho. Ao errar, sua carta vai ao fundo do Monte e você fica Desorientado: só pode descartar neste turno. Se havia uma Presa Marcada, ela continua depois do espelho.`;
      case 'follow_reflection': return `${playerName(gameState, payload.secondPlayerId)} precisa terminar o turno tendo jogado tantas cartas quanto ${playerName(gameState, payload.firstPlayerId)}. Se o primeiro não jogar nenhuma, o segundo também não deve jogar. Quantidades diferentes acrescentam ${neheleniaFailurePoints(payload, intent.abilityId)} ao Mundo do Espelho.`;
      case 'discard_mirror': return `Escolha um dos dois reflexos do Lixo. Eles são iguais: não há pista para distinguir o verdadeiro. Errar acrescenta ${neheleniaFailurePoints(payload, intent.abilityId)} ao Mundo do Espelho e fecha o Lixo até o fim da rodada.`;
      case 'mirror_prison': return `${playerName(gameState, payload.rescuerPlayerId)}: adicione uma carta ao Jogo ${Number(payload.meldIndex) + 1} até o fim da rodada para libertar ${playerName(gameState, payload.trappedPlayerId)}. Se falhar, o Mundo do Espelho aumenta ${Math.max(0, Number(payload.failureMirrorPoints) || 8)}. Libertar evita a punição, mas não reduz a barra.`;
      case 'eternal_nightmare': return `Memorize a carta original e acompanhe sua posição enquanto as três cartas se misturam. Depois, toque nela. Escolher um reflexo falso acrescenta ${neheleniaFailurePoints(payload, intent.abilityId)} ao Mundo do Espelho.`;
      case 'tiger_link': return 'Adicione uma carta a cada jogo ligado nesta rodada. Se faltar em algum, o Mundo do Espelho aumenta 12 e as garras ficam nesse jogo. Depois, adicionar uma carta rompe as garras, mas essa carta não causa seu dano individual.';
      case 'tiger_prey': return `A Presa prende somente ${target}. Até esse jogador alimentar o jogo marcado, ele não pode alimentar outro jogo existente. O parceiro continua livre e a Presa atravessa rodadas até ser resolvida. Jogo Espelhado tem precedência temporária, mas não apaga a Presa.`;
      case 'hawk_suit': return `Se ${target} descartar outro naipe, Hawk passa a vigiar exatamente a carta descartada. Enquanto ela continuar no topo do Lixo, ninguém pode recolher a pilha. Um novo descarte tira a carta vigiada do topo e encerra o bloqueio.`;
      case 'hawk_watch': return `Vigilância vale somente para ${target} e somente sobre o jogo marcado durante esse turno. O parceiro e os outros jogos continuam livres.`;
      case 'fish_marked_card': return 'Jogue ou descarte a carta marcada até o fim do seu turno. Se ficar na mão, vira Reflexo Morto: não pode mais ser jogada e só sai pelo descarte.';
      case 'fish_inverted': return `A restrição fica somente em ${target}: antes de abrir jogo novo, esse jogador precisa alimentar um jogo existente. Se não resolver neste turno, o efeito continua nos próximos turnos até ser cumprido.`;
      default: return null;
    }
  },

  pendingChoice(context = {}) {
    const { gameState, choice } = context;
    if (!choice || !['false_image', 'dream_theft', 'discard_mirror', 'shattered_mirror', 'eternal_nightmare'].includes(choice.type)) return null;
    const helpers = helpersFor(context);
    const { playerName } = helpers;
    const detailFields = context.helpers?.detailFields || ((entries) => entries.filter(([, value]) => value !== '' && value != null).map(([label, value]) => `${label}: ${value}`));
    const target = playerName(gameState, choice.playerId);
    const names = { false_image: 'Imagem Falsa', dream_theft: 'Roubo de Sonho', discard_mirror: 'Espelho do Lixo', shattered_mirror: 'Espelho Estilhaçado', eternal_nightmare: 'Pesadelo Eterno' };
    const labels = (choice.options || []).map((option) => choice.optionLabels?.[option] || option);
    const findFake = choice.type === 'shattered_mirror';
    let instruction = findFake ? `${target}: dois reflexos existem na sua mão e um é falso. Aponte a mentira.` : `${target}: escolha qual reflexo corresponde à imagem verdadeira.`;
    if (choice.type === 'discard_mirror') instruction = `${target}: escolha 1 dos 2 reflexos do Lixo.`;
    if (choice.type === 'dream_theft') instruction = `${target}: reconheça sua carta real antes que Nehelenia roube seu Espelho dos Sonhos.`;
    if (choice.type === 'eternal_nightmare') instruction = `${target}, acompanhe o reflexo original durante o embaralhamento e escolha-o depois.`;
    const consequence = choice.type === 'dream_theft' ? 'Erro: +24 no Mundo do Espelho.' : choice.type === 'eternal_nightmare' ? `Erro: +${neheleniaFailurePoints(choice, choice.type)} no Mundo do Espelho.` : choice.type === 'discard_mirror' ? `Erro: +${neheleniaFailurePoints(choice, choice.type)} no Mundo do Espelho e o Lixo fica selado.` : 'Erro → cartas presas por 1 turno';
    return {
      category: 'Escolha obrigatória agora', name: names[choice.type] || 'Decisão obrigatória', speech: '', description: '',
      details: detailFields([['Alvo', target], ['Reflexos', labels.join(' · ')], ['Regra', findFake ? 'encontre o reflexo falso' : 'encontre a imagem verdadeira']]),
      instruction, progress: labels.map((label) => `◇ ${label}`).join('   '), consequence,
    };
  },

  status(context = {}) {
    const { gameState } = context;
    const boss = gameState?.boss;
    if (boss?.id !== 'nehelenia') return null;
    const { flowResultEvent, getBossDefinition } = helpersFor(context);
    const event = flowResultEvent(gameState);
    if (!event) return null;
    const abilityId = event.abilityId || event.sourceAbilityId;
    const ability = getBossDefinition('nehelenia')?.abilities.find((entry) => entry.id === abilityId);
    if (!ability && !['dreamMirror', 'mirrorWorld'].includes(event.type)) return null;
    return { category: ['dreamMirror', 'mirrorWorld'].includes(event.type) ? 'Espelhos dos Sonhos' : 'Resultado da habilidade', name: ability?.name || event.origin || 'Espelho dos Sonhos', speech: '', description: '', details: event.presentation?.details || [], instruction: event.outcome || `${ability?.name || 'A ilusão'} foi resolvida.`, progress: dreamMirrorSummary(gameState), consequence: event.dangerChangeLabel || '' };
  },
});
