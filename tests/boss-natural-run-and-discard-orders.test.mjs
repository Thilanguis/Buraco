import test from 'node:test';
import assert from 'node:assert/strict';
import { card, scenario } from './boss-cooperative-fixture.mjs';
import { orderedScenario } from './dominatrix-balance-fixture.mjs';
import { bossFinalNaturalMoves, planBossTurn, rankBossDiscardPickups, rankBossDiscards, rankBossMoves, simulateBossMove } from '../js/boss/boss-bot-strategy.js';
import { completeBossPlayerTurn, isBossDiscardBlocked, notifyBossCardDiscarded, resolveBossChoice } from '../js/boss/boss-engine.js';
import { buildBossActionPresentation } from '../js/boss/boss-presentation.js';

const clubs = (...ranks) => ranks.map(rank => card(`club:${rank}`, rank, '♣'));
const joker = { id: 'wild', joker: true, rank: 'JOKER' };
const offSuitTwo = card('wild', '2', '♥');
const move = { meldIndex: 0, cardIds: ['wild'] };
const naturalMorto = (stock, wildcard = joker) => {
  const state = scenario({ stock });
  state.players[0].hand = [wildcard];
  state.teams[0].melds = [clubs('4', '5', '6')];
  state.deadPiles[0] = Array.from({ length: 11 }, (_, i) => card(`morto:${i}`));
  return state;
};

for (const wildcard of [joker, offSuitTwo]) {
  test(`preserva jogo de três cartas no Monte longo com ${wildcard.rank}, mesmo que dê acesso ao Morto`, async () => {
    const state = naturalMorto(50, wildcard);
    const option = rankBossMoves(state, 0, [move])[0];
    assert.equal(option.diagnostics.wildSpent, 1);
    assert.ok(option.diagnostics.sacrifice > 0);
    assert.ok(option.score < 0);
    const scores = [50, 30, 27, 25, 20, 8].map(stock =>
      rankBossMoves(naturalMorto(stock, wildcard), 0, [move])[0].diagnostics.sacrifice);
    assert.equal(scores[0], scores[1]);
    assert.ok(scores.slice(2).every((score, index) => score < scores[index + 1]));
    const plan = await planBossTurn(state, 0, [move]);
    assert.ok(!plan.best);
    const hidden = structuredClone(state);
    hidden.stock = hidden.stock.map((entry, i) => card(`hidden-stock:${i}`, 'A', '♣'));
    hidden.deadPiles[0] = hidden.deadPiles[0].map((entry, i) => card(`hidden-dead:${i}`, '2', '♣'));
    hidden.players[1].hand = [card('hidden-partner', '7', '♣')];
    assert.deepEqual(rankBossMoves(hidden, 0, [move])[0].diagnostics, option.diagnostics);
  });
}

test('golpe letal pode gastar Joker mesmo com jogo natural curto e Monte longo', async () => {
  const state = naturalMorto(50);
  state.boss.hp = 20;
  const plan = await planBossTurn(state, 0, [move]);
  assert.deepEqual(plan.best?.move, move);
  assert.equal(plan.best.diagnostics.immediateVictory, true);
});

test('Lixo usa a mesma proteção para o Joker do topo e não cobra por um 2 natural', () => {
  const state = naturalMorto(50);
  state.hasDrawnThisTurn = false;
  state.players[0].hand = [card('spare', 'K', '♥'), card('kept', 'J', '♦')];
  state.discard = [joker];
  const [dirty] = rankBossDiscardPickups(state, 0);
  assert.ok(dirty.diagnostics.sacrifice > 0 && dirty.score < 0);
  state.teams[0].melds = [clubs('3', '4', '5')];
  state.discard = clubs('2');
  const [natural] = rankBossDiscardPickups(state, 0);
  assert.equal(natural.diagnostics.sacrifice, 0);
  assert.equal(natural.diagnostics.wildSpent, 0);
  assert.ok(natural.score > dirty.score);
});

test('compra que repele a entrada do Infectado preserva o ganho canônico apesar do coringa', () => {
  const state = naturalMorto(50, offSuitTwo);
  state.hasDrawnThisTurn = false;
  state.teams[0].melds = [clubs('10', 'J', 'Q')];
  state.players[0].hand.push(card('spare', '9', '♥'));
  state.discard = [card('other', 'K', '♦'), ...clubs('A')];
  state.boss.playersActedThisRound = [1];
  const infected = state.boss.combatEntities.find(entity => entity.id === 'infected');
  infected.status = 'entering';
  state.boss.currentIntent = {
    id: 'horde-test', abilityId: 'horde_invasion', name: 'Invasão da Horda', duration: 'full_round',
    payload: { entityId: 'infected', entryKind: 'infected', activated: true, contributionCardIds: [], fedMeldIds: [] },
  };
  const option = rankBossDiscardPickups(state, 0).find(candidate => candidate.intent.meldIndex === 0);
  assert.ok(option.diagnostics.sacrifice > 0);
  assert.equal(option.diagnostics.entryCredit, option.diagnostics.sacrifice);
});

test('um encaixe canônico com 2 natural continua disponível no caminho de segurança', () => {
  const state = naturalMorto(50);
  state.players[0].hand = [...clubs('2'), card('keep')];
  state.teams[0].melds = [clubs('3', '4', '5')];
  const natural = { meldIndex: 0, cardIds: ['club:2'] };
  assert.equal(rankBossMoves(state, 0, [natural])[0].diagnostics.wildSpent, 0);
  assert.ok(bossFinalNaturalMoves(state, 0).some(candidate => candidate.cardIds.includes('club:2')));
});

function discardAndFinish(state, id) {
  const player = state.players[0];
  const [discarded] = player.hand.splice(player.hand.findIndex(c => c.id === id), 1);
  state.discard.push(discarded);
  notifyBossCardDiscarded(state, 0, discarded);
  completeBossPlayerTurn(state, 0, { deferNextBossTurn: true });
}

test('Olho do Falcão distingue o custo de bloquear o Lixo entre cartas de valor equivalente', () => {
  const state = scenario({ bossId: 'nehelenia' });
  state.players[0].hand = [card('a-wrong', '8', '♥'), card('z-right', 'A', '♣')];
  state.boss.currentIntent = { id: 'hawk-tie', abilityId: 'hawk_suit', duration: 'target_turn',
    payload: { targetPlayerId: 0, suit: '♣', suitLabel: 'Paus' } };
  const [first, second] = rankBossDiscards(state, 0);
  assert.ok(second.diagnostics.lixoBlockCost > 0);
  assert.equal(first.score, second.score + second.diagnostics.lixoBlockCost);
  assert.equal(first.cardId, 'z-right');
  discardAndFinish(state, first.cardId);
  assert.equal(isBossDiscardBlocked(state), false);
});

for (const bossId of ['nehelenia', 'dominadora']) {
  const setup = () => {
    const hand = [...clubs('6', 'K'), card('spare', 'Q', '♦'), card('keep', 'J', '♥')];
    const state = bossId === 'dominadora' ? orderedScenario({ hand }) : scenario({ bossId });
    state.players[0].hand = hand;
    state.teams[0].melds = [clubs('3', '4', '5'), clubs('10', 'J', 'Q')];
    if (bossId === 'nehelenia') state.boss.currentIntent = {
      id: 'hawk-test', name: 'Olho do Falcão', abilityId: 'hawk_suit', duration: 'target_turn',
      payload: { targetPlayerId: 0, suit: '♣', suitLabel: 'Paus' },
    };
    return state;
  };
  const playFirst = state => simulateBossMove(state, 0, { meldIndex: 0, cardIds: ['club:6'] });
  test(`${bossId}: uso parcial seguido de perda externa cancela o descarte mesmo após reload`, () => {
    const played = playFirst(setup());
    const state = JSON.parse(JSON.stringify(played));
    const [lost] = state.players[0].hand.splice(state.players[0].hand.findIndex(c => c.id === 'club:K'), 1);
    state.players[1].hand.push(lost);
    assert.match(buildBossActionPresentation(state).instruction, /sem (cartas do naipe|descarte legal)/);
    discardAndFinish(state, 'spare');
    if (bossId === 'dominadora') assert.equal(state.boss.activeOrders[0].status, 'cancelled');
    else {
      assert.equal(state.boss.eventLog.find(e => e.abilityId === 'hawk_suit')?.cancelled, true);
      assert.equal(isBossDiscardBlocked(state), false);
    }
  });
  test(`${bossId}: consumir voluntariamente a última opção mantém a consequência canônica`, () => {
    const state = simulateBossMove(playFirst(setup()), 0, { meldIndex: 1, cardIds: ['club:K'] });
    discardAndFinish(state, 'spare');
    if (bossId === 'dominadora') assert.equal(state.boss.activeOrders[0].status, 'disobeyed');
    else {
      const outcome = state.boss.eventLog.find(e => e.abilityId === 'hawk_suit');
      assert.equal(outcome?.cancelled, false);
      assert.equal(outcome?.guardedDiscardCardId, 'spare');
    }
  });
}

test('Escolha Forçada invalida o descarte que ficou bloqueado antes da resposta, sem cobrar Dominação', () => {
  const state = orderedScenario();
  state.boss.activeOrders = [];
  state.boss.pendingChoices = [{ id: 'choice-test', type: 'forced_choice', playerId: 0, options: ['chain', 'order'],
    announcedPhase: 1, order: { type: 'discard_suit', suit: '♣', label: 'Descartar Paus' } }];
  state.boss.effects.push({ id: 'choice_lock', playerId: 0, cardId: 'obey', expiresAfterTurn: true });
  const before = { ...state.boss.chainsByPlayer };
  const outcome = resolveBossChoice(state, 0, 'order');
  assert.equal(outcome?.cancelled, true);
  assert.equal(state.boss.activeOrders.length, 0);
  assert.deepEqual(state.boss.chainsByPlayer, before);
});

test('Nemesis cancela Tentáculos quando todas as cartas marcadas saem por efeito externo', () => {
  const state = scenario();
  state.players[0].hand = [card('keep'), card('another')];
  state.players[1].hand.push(card('lost'));
  state.boss.currentIntent = { id: 'tentacle-test', name: 'Tentáculo Infeccioso', abilityId: 'infectious_tentacle',
    duration: 'target_turn', payload: { objectiveVersion: 2, targetPlayerId: 0, required: 1,
      cardIds: ['lost'], exitedCardIds: [], playedMarkedCardIds: [], partialFailure: 8, failure: 16 } };
  assert.match(buildBossActionPresentation(state).instruction, /perdeu as cartas marcadas/);
  discardAndFinish(state, 'another');
  assert.equal(state.boss.danger, 0);
  assert.ok(state.boss.eventLog.some(event => event.type === 'nemesisObjective' && event.cancelled));
});
