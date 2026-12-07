import assert from 'node:assert/strict';
import test from 'node:test';
import { card, scenario } from './boss-cooperative-fixture.mjs';
import { completeBossPlayerTurn, forecastMatriarchCollectiveRound, normalizeBossState } from '../js/boss/boss-engine.js';
import { planBossTurn, rankBossDiscards, simulateBossMove } from '../js/boss/boss-bot-strategy.js';
import { bossObservableState } from '../js/game/bot-planner.js';

const seq = (suit, ranks) => ranks.map(rank => card(`${suit}${rank}`, rank, suit));
const extend = (meldIndex, ...cardIds) => ({ meldIndex, cardIds });

function battle(bossId) {
  const state = scenario({ bossId, stock: 50 });
  state.teams[0].melds = [seq('♣', ['3', '4', '5']), seq('♥', ['3', '4', '5'])];
  state.boss.meldIdsByPosition = { '0:0': 'clubs', '0:1': 'hearts' };
  return state;
}

function natureThreat(type, details = {}) {
  return { id: type, type, status: 'active', deadlineRound: 1, ...details };
}

test('Matriarca projeta o Enxerto coletivo sem assumir a jogada do parceiro', async () => {
  const state = battle('matriarca_esmeralda');
  state.boss.bloom = 6;
  state.boss.hp = 1800;
  state.boss.natureThreats = [natureThreat('graft', {
    meldIds: ['clubs', 'hearts'], fedMeldIds: [], partialHeal: 50,
  })];
  state.players[0].hand = [{ id: 'joker', rank: 'JOKER', joker: true }, card('spare', 'K', '♦'), card('keep', 'Q', '♠')];
  const before = structuredClone(state);
  const forecast = forecastMatriarchCollectiveRound(state);
  assert.equal(forecast.bloom, 7);
  assert.ok(forecast.pendingRootPropagation);
  const move = extend(0, 'joker');
  const result = await planBossTurn(state, 0, [move], { maxNodes: 0 });
  assert.deepEqual(result.best?.move, move);
  assert.equal(result.best.diagnostics.collectiveNature.flowers, 6);
  assert.equal(result.best.diagnostics.collectiveNature.healing, 50);
  assert.equal(result.best.diagnostics.collectiveNature.propagation, null);
  assert.deepEqual(state, before);

  const hidden = structuredClone(state);
  hidden.players[1].hand = [card('different', '6', '♥')];
  hidden.stock.reverse();
  const second = await planBossTurn(hidden, 0, [move], { maxNodes: 0 });
  assert.deepEqual(second.alternatives, result.alternatives);
});

test('Raiz, Trepadeiras, Florescimento, Orvalho e Coroa resolvem juntos no mesmo motor', () => {
  const state = battle('matriarca_esmeralda');
  state.boss.hp = 1500;
  state.boss.natureThreats = [
    natureThreat('root', { meldId: 'clubs', meldIndex: 0, propagated: true }),
    natureThreat('twin_root', { id: 'twin-one', sourceIntentId: 'twin-group', meldId: 'clubs', meldIndex: 0 }),
    natureThreat('twin_root', { id: 'twin-two', sourceIntentId: 'twin-group', meldId: 'hearts', meldIndex: 1 }),
    natureThreat('royal_root', { sourceIntentId: 'royal-group', meldId: 'hearts', meldIndex: 1 }),
    natureThreat('dew', { announcedPhase: 1, countedCardIds: ['a', 'b', 'c'] }),
  ];
  state.boss.springCrown = { id: 'crown', status: 'active', markedThreatId: 'royal_root' };
  const projected = forecastMatriarchCollectiveRound(state);
  assert.equal(projected.bloom, 3, 'Trepadeiras da mesma ativação compartilham uma Flor');
  assert.ok(projected.hp > state.boss.hp);
  assert.equal(projected.pendingRootPropagation.strengthened, true);
  const canonical = structuredClone(state);
  completeBossPlayerTurn(canonical, 0, { deferNextBossTurn: true });
  canonical.turnNumber += 1;
  completeBossPlayerTurn(canonical, 1, { deferNextBossTurn: true });
  assert.equal(projected.bloom, canonical.boss.bloom);
  assert.equal(projected.hp, canonical.boss.hp);
  assert.ok(canonical.boss.eventLog.some(event => event.type === 'springCrown' && event.status === 'failed'));
});

test('uma carta particular do parceiro oculto não é cancelada nem resolvida na previsão coletiva', () => {
  const state = battle('matriarca_esmeralda');
  state.players[1].hand = [card('marked', '6', '♣'), card('other', 'K', '♦')];
  state.boss.natureThreats = [natureThreat('royal_seed', { targetPlayerId: 1, deadlinePlayerId: 1, cardId: 'marked' }),
    natureThreat('royal_root', { meldId: 'hearts', meldIndex: 1 })];
  const visible = bossObservableState(state, 0);
  normalizeBossState(visible);
  assert.equal(visible.boss.natureThreats[0].status, 'active');
  assert.equal(forecastMatriarchCollectiveRound(visible).natureThreats[0].status, 'active');
});

test('BOT pode resolver Laço do Tigre já no primeiro turno, com dois encaixes comprovados', async () => {
  const state = battle('nehelenia');
  state.players[0].hand = [card('six-clubs', '6', '♣'), card('six-hearts', '6', '♥'), card('spare', 'Q', '♦'), card('keep', 'K', '♠')];
  state.boss.currentIntent = { id: 'link', abilityId: 'tiger_link', duration: 'full_round',
    payload: { targets: [{ meldId: 'clubs', meldIndex: 0, eligiblePlayerIds: [0, 1] },
      { meldId: 'hearts', meldIndex: 1, eligiblePlayerIds: [0, 1] }], fedMeldIds: [] } };
  const result = await planBossTurn(state, 0, [extend(0, 'six-clubs'), extend(1, 'six-hearts')], { maxNodes: 0 });
  assert.equal(result.best?.diagnostics.tigerCompleted, true);
  assert.deepEqual(new Set(result.best.plan.map(m => m.meldIndex)), new Set([0, 1]));
  assert.deepEqual(state.boss.currentIntent.payload.fedMeldIds, []);
});

test('BOT não inicia Laço deficitário que exige dois coringas antes do turno do parceiro', async () => {
  const state = battle('nehelenia');
  state.players[0].hand = [
    card('two', '2', '♦'), { id: 'joker', rank: 'JOKER', joker: true },
    card('spare', 'Q', '♦'), card('keep', 'K', '♠'),
  ];
  state.boss.currentIntent = { id: 'link', abilityId: 'tiger_link', duration: 'full_round',
    payload: { targets: [{ meldId: 'clubs', meldIndex: 0, eligiblePlayerIds: [0, 1] },
      { meldId: 'hearts', meldIndex: 1, eligiblePlayerIds: [0, 1] }], fedMeldIds: [] } };
  const result = await planBossTurn(state, 0, [extend(0, 'two'), extend(1, 'joker')], { maxNodes: 0 });
  assert.ok(result.alternatives.some(option => option.diagnostics.tigerCompleted && option.score < 0));
  assert.equal(result.best, null);
});

test('Prisão no Espelho projeta a falha crítica e respeita bloqueios persistentes', async () => {
  const state = battle('nehelenia');
  state.players[0].hand = [card('six', '6', '♣'), card('spare', 'Q', '♦'), card('keep', 'K', '♠')];
  state.boss.dreamMirrorMarksMigrated = true;
  state.boss.dreamMirrorMarksByPlayer = { 0: 2, 1: 2.7 };
  state.boss.currentIntent = { id: 'prison', abilityId: 'mirror_prison', duration: 'full_round',
    payload: { trappedPlayerId: 1, rescuerPlayerId: 0, failureMirrorPoints: 12,
      meldId: 'clubs', meldIndex: 0, fed: false, fedCardIds: [] } };
  state.boss.effects = [{ id: 'nehelenia_inverted_reflection', playerId: 0 }];
  const move = extend(0, 'six');
  const open = await planBossTurn(state, 0, [move], { maxNodes: 0 });
  assert.deepEqual(open.best?.move, move);
  assert.ok(open.best.diagnostics.deferredRisk < 1);
  assert.equal(state.boss.result, null);
  const blocked = structuredClone(state);
  blocked.boss.effects.push({ id: 'nehelenia_meld_lock', playerId: 0, teamId: 0, meldId: 'clubs' });
  assert.equal((await planBossTurn(blocked, 0, [move], { maxNodes: 0 })).best, null);
});

test('BOT desconta perder o Lixo quando descartar o naipe certo custa mais na mão', () => {
  const state = battle('nehelenia');
  state.stock = state.stock.slice(0, 2);
  state.players[0].hand = [card('wrong', '8', '♦'), card('right', '6', '♣'), card('bridge', '7', '♣')];
  state.discard = seq('♥', ['6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  state.boss.currentIntent = { id: 'hawk-unequal', abilityId: 'hawk_suit', duration: 'target_turn',
    payload: { targetPlayerId: 0, suit: '♣', suitLabel: 'Paus' } };
  const ranked = rankBossDiscards(state, 0);
  const wrong = ranked.find(choice => choice.cardId === 'wrong');
  assert.ok(ranked[0].diagnostics.keptLixoOpen);
  assert.ok(wrong.score + wrong.diagnostics.lixoBlockCost > ranked[0].score);
  assert.ok(wrong.score < ranked[0].score);
});

test('Caçada S.T.A.R.S. justifica sujar um jogo curto quando só o 2 pode evitar a Infecção', async () => {
  const state = battle('nemesis');
  state.boss.danger = 28;
  state.players[0].hand = [card('two', '2', '♦'), card('spare', 'Q', '♦'), card('keep', '9', '♥')];
  state.boss.currentIntent = { id: 'stars', abilityId: 'stars_hunt', duration: 'target_turn',
    payload: { activated: true, targetPlayerId: 0, objectiveVersion: 2, directDamage: 0, requiredDamage: 1,
      damageActionIds: [], phase: 2, failure: 10 } };
  const move = extend(0, 'two');
  assert.equal(simulateBossMove(state, 0, move).boss.currentIntent.payload.directDamage, 10);
  const result = await planBossTurn(state, 0, [move], { maxNodes: 0 });
  assert.deepEqual(result.best?.move, move);
  const { objective, sacrifice, reserveCredit } = result.best.diagnostics;
  assert.equal(objective.resourceWithoutAction, 38);
  assert.equal(objective.resourceAfterAction, 28);
  assert.ok(sacrifice > 0 && reserveCredit >= sacrifice);
});
