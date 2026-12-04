import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInContext } from 'node:vm';
import * as engine from '../js/boss/boss-engine.js';
import { applyBossFinalStrike, calculateCooperativeReinforcement, prepareCooperativeReinforcement,
  getCooperativeReinforcementStatus, resolveCooperativeReinforcement, quoteBossFinalStrike } from '../js/boss/boss-engine.js';
import { chooseBossBotFinish, planBossTurn, projectBossTurnExit } from '../js/boss/boss-bot-strategy.js';
import { creditBossSpecial, normalizeBossSpecial } from '../js/boss/boss-special.js';
import { createUndoTransaction, restoreUndoTransaction } from '../js/game/undo-transaction.js';
import { hasCooperativeStockGrace, stockIsExhausted } from '../js/game/match-control.js';
import { buildMatchSummary } from '../js/match-history.js';
import { createBattleEngine } from '../scripts/canastra-hp-battle.mjs';
import { advance, card, scenario } from './boss-cooperative-fixture.mjs';

const bosses = ['banker', 'dominadora', 'matriarca_esmeralda', 'nehelenia', 'nemesis', 'dimitrescu'];
function ready(bossId = 'banker', discard = 21, stock = 13) {
  const state = scenario({ bossId, stock, partnerBot: true });
  state.discard = Array.from({ length:discard }, (_, i) => card(`lixo:${i}`));
  state.matchStartedAt = 100;
  state.deadChunksTaken = [2, 0];
  state.boss.bossFlow = { stage: 'players' };
  state.teams[0].melds.push(['3','4','5','6','7','8','9'].map(rank => card(`m${rank}`, rank, '♠')));
  engine.normalizeBossState(state);
  return state;
}
function accept(state, playerId, kind, choice = 'reinforcement') {
  const pending = prepareCooperativeReinforcement(state, playerId, kind);
  assert.ok(pending);
  return resolveCooperativeReinforcement(state, { playerId, id: pending.id, choice });
}
function appEngine(state) {
  let serial = 0;
  return createBattleEngine(state, { newActionId: () => `action-${++serial}`, commitState: async () => true });
}

test('fórmula usa um terço arredondado para baixo, piso 3 e teto 8 limitados ao Lixo', () => {
  const expected = new Map([[25,8],[24,8],[23,7],[21,7],[18,6],[15,5],[12,4],[11,3],[9,3],[8,3],[6,3],[5,3],[3,3],[2,2],[1,1],[0,0]]);
  for (const [discard, count] of expected) assert.equal(calculateCooperativeReinforcement(discard), count, String(discard));
});

for (const bossId of bosses) {
  test(`${bossId}: Reforço direto conserva cartas, reações e direito individual`, () => {
    const state = ready(bossId);
    const lastSeven = state.discard.slice(-7).reverse();
    const stock = structuredClone(state.stock);
    const before = structuredClone(state.boss);
    const undo = createUndoTransaction(state);
    const pending = prepareCooperativeReinforcement(state, 0, 'direct');
    assert.ok(pending);
    assert.equal(engine.canBossPerformCommonAction(state), false);
    const reloaded = JSON.parse(JSON.stringify(state));
    assert.equal(resolveCooperativeReinforcement(reloaded, { playerId:1, id:pending.id, choice:'reinforcement' }), null);
    const result = resolveCooperativeReinforcement(reloaded, { playerId:0, id:pending.id, choice:'reinforcement' });
    assert.equal(result.event.count, 7);
    assert.deepEqual(result.event.cardIds, lastSeven.map(card => card.id));
    assert.equal(result.event.source, 'discard');
    assert.equal(result.event.discardRemaining, 14);
    assert.equal(reloaded.discard.length, 14);
    assert.deepEqual(reloaded.stock, stock);
    assert.deepEqual(reloaded.players[0].hand, lastSeven);
    assert.equal(reloaded.hasDrawnThisTurn, true);
    assert.equal(reloaded.currentPlayer, 0);
    assert.equal(engine.canBossPerformCommonAction(reloaded), true);
    assert.equal(resolveCooperativeReinforcement(reloaded, { playerId:0, id:pending.id, choice:'reinforcement' }), null);
    assert.equal(getCooperativeReinforcementStatus(reloaded, 0).reason, 'used');
    assert.equal(getCooperativeReinforcementStatus(reloaded, 1).count, 4);
    const { reinforcement, eventLog, lastEvent, ...unmodifiedBoss } = reloaded.boss;
    const { eventLog:previousLog, lastEvent:previousEvent, ...previousBoss } = before;
    assert.deepEqual(unmodifiedBoss, previousBoss);
    assert.deepEqual(reloaded.deadChunksTaken, [2, 0]);
    assert.equal(restoreUndoTransaction(undo).state.discard.length, 21);
    assert.deepEqual(getCooperativeReinforcementStatus(restoreUndoTransaction(undo).state, 0), { available:true, reason:null, count:7, remaining:14 });
  });
}

test('mão legal, turno, jogo limpo, compra completa, Mortos e terminal são guardas da escolha', () => {
  const blocked = [
    s => { s.deadChunksTaken[0] = 1; },
    s => { s.currentPlayer = 1; },
    s => { s.players[0].hand.push(card('reserved')); },
    s => { s.teams[0].melds = []; },
    s => { s.partialDraw = true; },
    s => { s.hasDrawnThisTurn = false; },
    s => { s.discard = []; },
    s => { s.boss.result = { victory: true }; },
    s => { s.mode = '2x2'; },
  ];
  for (const edit of blocked) {
    const state = ready();
    edit(state);
    assert.equal(prepareCooperativeReinforcement(state, 0, 'direct'), null);
  }
});

test('Lixo bloqueado impede Reforço, inclusive numa escolha pendente anterior', () => {
  const state = ready();
  const pending = prepareCooperativeReinforcement(state, 0, 'direct');
  state.boss.currentIntent = { abilityId:'credit_block', payload:{} };
  assert.equal(getCooperativeReinforcementStatus(state, 0).reason, 'blocked');
  assert.equal(resolveCooperativeReinforcement(state, { playerId:0, id:pending.id, choice:'reinforcement' }), null);
  assert.equal(state.discard.length, 21);
  state.boss.hp = 90;
  assert.equal(resolveCooperativeReinforcement(state, { playerId:0, id:pending.id, choice:'final' }).choice, 'final');
  assert.equal(state.boss.result.victory, true);
});

test('Reforço aplica a Sobretaxa do Lixo e o BOT encerra a batalha se ela completar a Dívida', async () => {
  const state = ready();
  state.boss.danger = 98;
  state.boss.discardSurcharge = { amount:4, createdRound:state.boss.roundNumber, status:'active' };
  state.players[0].hand = [card('last')];
  const turn = state.turnNumber;
  assert.equal(await appEngine(state).engine.executeDiscard(0, 0), true);
  assert.equal(state.stock.length, 13);
  assert.equal(state.players[0].hand.length, 7);
  assert.equal(state.boss.discardSurcharge.status, 'consumed');
  assert.equal(state.finished, true);
  assert.equal(state.boss.result.reason, 'max_debt');
  assert.equal(state.turnNumber, turn);
  assert.equal(state.boss.stats.finalStrike, 0);
});

test('encaixe humano não conta como Limpa o próprio jogo que viraria Suja ao esvaziar a mão', async () => {
  const state = ready();
  state.players[0].name = 'Gabriel';
  const joker = { id: 'joker', rank: 'JOKER', joker: true };
  state.players[0].hand = [joker];
  const runtime = appEngine(state);
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const start = app.indexOf('async function attemptExtendExistingMeld(');
  Object.assign(runtime, {
    currentTeam: () => state.teams[0],
    currentPlayer: () => state.players[0],
    selectedMeldTarget: '0:0',
    classifyMeldPreview: cards => ({ kind: engine.classifyBossMeldKind(cards) }),
  });
  runInContext(app.slice(start, app.indexOf('async function makeMeldFromSelection(', start)), runtime);
  assert.equal(await runtime.attemptExtendExistingMeld([joker], [0]), false);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.boss.reinforcement, undefined);
});

test('cada cooperador pode receber uma vez, com recálculo e registro final da partida', () => {
  const state = ready();
  assert.equal(accept(state, 0, 'direct').event.count, 7);
  state.currentPlayer = 1;
  state.turnNumber++;
  state.players[1].hand.length = 0;
  state.discard.push(card('second-discard'));
  const receivedIds = state.discard.slice(-5, -1).reverse().map(card => card.id);
  const { event } = accept(state, 1, 'indirect');
  assert.equal(event.count, 4);
  assert.deepEqual(event.cardIds, receivedIds);
  assert.equal(state.discard.length, 11);
  assert.equal(state.discard.at(-1).id, 'second-discard');
  assert.equal(state.stock.length, 13);
  assert.equal(state.boss.cooperativeSpecial.points, 0);
  state.finished = true;
  state.matchFinishedAt = 1100;
  state.players[0].accountUid = 'conta';
  assert.deepEqual(buildMatchSummary('teste', state, [{ team:{ id:0 }, score:0 }]).cooperativeReinforcements,
    [{ seat:0, count:7, kind:'direct' }, { seat:1, count:4, kind:'indirect' }]);
});

test('Ataque Final cotado equivale ao golpe real, inclusive proteção e Renascimento', () => {
  const state = ready('dimitrescu');
  state.boss.hp = 50;
  const before = structuredClone(state);
  const quote = quoteBossFinalStrike(state, 0);
  assert.deepEqual(state, before);
  assert.equal(quote.base, 100);
  assert.equal(quote.damage, 0);
  assert.equal(quote.absorbed, 100);
  assert.equal(chooseBossBotFinish(state, 0), 'reinforcement');

  const matriarch = ready('matriarca_esmeralda');
  matriarch.boss.phase = 3;
  matriarch.boss.hp = 50;
  matriarch.boss.bloom = 6;
  const attack = quoteBossFinalStrike(matriarch, 0);
  const damage = applyBossFinalStrike(matriarch, 0, 0);
  assert.equal(attack.reborn, true);
  assert.equal(damage.reborn, true);
  assert.equal(attack.bossHp, matriarch.boss.hp);
  assert.equal(attack.victory, false);
});

test('BOT usa Reforço do Lixo após baixar a mão e preserva a vitória garantida', async () => {
  for (const [discard, count] of [[2,2],[4,3],[8,3],[21,7]]) {
    const state = ready('banker', discard);
    state.players[0].hand = [card('ten', '10', '♠')];
    const direct = appEngine(state).engine;
    await direct.executeMeldExtend(0, 0, [0]);
    assert.deepEqual(state.boss.reinforcement.used[0], { count, kind:'direct', source:'discard' });
    assert.equal(state.players[0].hand.length, count);
    assert.equal(state.discard.length, discard - count);
    assert.equal(state.hasDrawnThisTurn, true);
    assert.equal(await direct.executeDrawStock(0), false);
  }

  const pickup = ready('banker', 0);
  pickup.hasDrawnThisTurn = false;
  pickup.boss.hp = 120;
  pickup.players[0].hand = [card('eleven', 'J', '♠')];
  pickup.discard = [card('ten', '10', '♠')];
  assert.equal(await appEngine(pickup).engine.executeDrawDiscardFechado(0, { action:'extend', meldIndex:0, handIndexes:[0] }), true);
  assert.equal(pickup.discard.length, 0);
  assert.equal(pickup.boss.result.victory, true);
  assert.equal(pickup.boss.reinforcement, undefined);

  const won = ready();
  won.boss.hp = 30;
  won.players[0].hand = [card('hold')];
  const { engine: runtime } = appEngine(won);
  assert.equal(await runtime.executeDiscard(0, 0), true);
  assert.equal(won.boss.result.victory, true);
  assert.equal(won.boss.reinforcement.used[0], undefined);
  assert.equal(won.stock.length, 13);
});

test('BOT preserva a oferta quando não esvazia e projeções não enxergam cartas ocultas', () => {
  const state = ready();
  state.players[0].hand.push(card('held'));
  assert.equal(projectBossTurnExit(state, 0).state.boss.reinforcement, undefined);
  state.players[0].hand.length = 0;
  const alternate = structuredClone(state);
  alternate.stock = alternate.stock.map((_, i) => card(`hidden-${i}`, 'J', '♥'));
  alternate.players[1].hand[0] = card('unknown-partner', '2', '♣');
  const projected = projectBossTurnExit(state, 0);
  assert.deepEqual(projected.state.players[0].hand, projectBossTurnExit(alternate, 0).state.players[0].hand);
  assert.equal(projected.reinforcementCards, 7);
  assert.deepEqual(projected.state.players[0].hand, state.discard.slice(-7).reverse());
  assert.equal(state.stock.length, 13);
});

test('planejador e executor de uma dupla de BOTs usam a saída canônica nos seis chefes', async () => {
  for (const bossId of bosses) {
    const state = ready(bossId);
    state.players[1].name = 'BOT Parceiro';
    state.players[0].hand = [card('ten', '10', '♠')];
    const { engine: runtime, BossBuracoBot: Bot } = appEngine(state);
    const ids = s => [...s.stock, ...s.discard, ...s.players.flatMap(p => p.hand), ...s.teams[0].melds.flat()].map(c => c.id).sort();
    const before = ids(state);
    await Bot.playTurn(state, 0, runtime);
    assert.ok(state.boss.reinforcement?.used[0], bossId);
    assert.equal(state.boss.reinforcement.pending, undefined, bossId);
    assert.equal(state.currentPlayer, 1, bossId);
    assert.equal(state.boss.result, null, bossId);
    assert.deepEqual(ids(state), before);
  }
});

test('BOT preserva uma carta quando pode evitar um Reforço direto unitário não letal', async () => {
  const state = ready('banker', 1);
  state.players[0].hand = [card('ten', '10', '♠'), card('jack', 'J', '♠')];
  const empty = { meldIndex:0, cardIds:['ten', 'jack'] };
  const partial = { meldIndex:0, cardIds:['ten'] };
  const options = [empty, partial];
  for (const top of [card('unusable', 'K', '♦'), card('bridge', 'Q', '♠')]) {
    state.stock[state.stock.length - 1] = top;
    const plan = await planBossTurn(state, 0, options);
    assert.ok(plan.alternatives.some(row => row.plan[0].cardIds.join() === 'ten'));
    assert.ok(plan.alternatives.every(row => row.plan.length === 1));
  }
  const { engine: runtime } = appEngine(state);
  assert.equal(await runtime.executeMeldExtend(0, 0, [0, 1]), false);
  assert.equal(state.players[0].hand.length, 2);
  await runtime.executeMeldExtend(0, 0, [0]);
  assert.equal(await runtime.executeDiscard(0, 0), true);
  assert.deepEqual(state.boss.reinforcement.used[0], { count:1, kind:'indirect', source:'discard' });
  assert.equal(state.players[0].hand[0].id, 'lixo:0');
  assert.equal(state.discard.at(-1).id, 'jack');
  assert.equal(state.currentPlayer, 1);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.boss.result, null);
});

test('BOT aceita Reforço direto unitário quando não há descarte legal e mantém Final letal', async () => {
  const last = card('ten', '10', '♠');
  const blocked = ready('dominadora', 1);
  blocked.players[0].hand = [last];
  blocked.boss.effects.push({ id:'choice_exposure', playerId:0, cardId:last.id });
  assert.equal(engine.isBossCardBlocked(blocked, 0, last.id, 'discard'), true);
  const move = { meldIndex:0, cardIds:[last.id] };
  assert.ok((await planBossTurn(blocked, 0, [move])).best);
  await appEngine(blocked).engine.executeMeldExtend(0, 0, [0]);
  assert.deepEqual(blocked.boss.reinforcement.used[0], { count:1, kind:'direct', source:'discard' });

  const lethal = ready('banker', 4);
  lethal.boss.hp = 105;
  lethal.players[0].hand = [last];
  await appEngine(lethal).engine.executeMeldExtend(0, 0, [0]);
  assert.equal(lethal.boss.result.victory, true);
  assert.equal(lethal.boss.reinforcement.used[0], undefined);
});

test('BOT pode aceitar uma carta conhecida do Lixo quando o encaixe habilita um Final letal', async () => {
  const state = ready('banker', 1);
  state.boss.hp = 120;
  state.players[0].hand = [card('ten', '10', '♠')];
  state.discard[state.discard.length - 1] = card('jack', 'J', '♠');
  const stock = structuredClone(state.stock);
  const { engine: runtime, BossBuracoBot: Bot } = appEngine(state);
  await Bot.playTurn(state, 0, runtime);
  assert.equal(state.boss.result.victory, true);
  assert.deepEqual(state.boss.reinforcement.used[0], { count:1, kind:'direct', source:'discard' });
  assert.deepEqual(state.stock, stock);
});

test('Reforço direto ainda é jogável quando a compra normal já esvaziou o Monte', async () => {
  const state = ready('banker', 1, 0);
  accept(state, 0, 'direct');
  const { engine: runtime } = appEngine(state);
  assert.equal(state.currentPlayer, 0);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.boss.reinforcement.stockGraceThroughTurn, state.turnNumber);
  assert.equal(stockIsExhausted(state), false);
  assert.equal(await runtime.executeDrawStock(0), false);
  state.players[0].hand.push(card('retained'));
  assert.equal(await runtime.executeDiscard(0, 0), true);
  assert.equal(state.boss.result.reason, 'resources_exhausted');
});

test('Reforço indireto com Monte vazio concede um turno ao beneficiário e termina sem ciclo', async () => {
  const state = ready('banker', 1, 0);
  state.players[0].hand.push(card('last'));
  const { engine: runtime } = appEngine(state);
  assert.equal(await runtime.executeDiscard(0, 0), true);
  assert.equal(state.currentPlayer, 1);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.hasDrawnThisTurn, false);
  assert.equal(hasCooperativeStockGrace(state), true);
  assert.equal(stockIsExhausted(state), false);
  assert.equal(await runtime.executeDrawStock(1), true);
  state.players[1].hand.push(card('extra'));
  assert.equal(await runtime.executeDiscard(1, 0), true);
  assert.equal(state.currentPlayer, 0);
  advance(state);
  assert.equal(await runtime.executeDrawStock(0), true);
  assert.equal(state.hasDrawnThisTurn, true);
  state.players[0].hand.push(card('retained'));
  assert.equal(await runtime.executeDiscard(0, 1), true);
  assert.equal(state.boss.result.reason, 'resources_exhausted');
  assert.equal(state.finished, true);
});

test('Reforço indireto conta apenas o Lixo anterior e preserva a carta descartada no topo', async () => {
  for (const [discard, count] of [[0,0],[1,1],[2,2],[3,3],[5,3],[8,3],[21,7]]) {
    const state = ready('banker', discard);
    const last = card('played-last', 'J', '♥');
    const received = count ? state.discard.slice(-count).reverse() : [];
    state.players[0].hand = [last];
    await appEngine(state).engine.executeDiscard(0, 0);
    assert.equal(state.discard.at(-1).id, last.id);
    assert.deepEqual(state.players[0].hand, received);
    assert.equal(state.stock.length, 13);
    if (count) {
      assert.equal(state.boss.reinforcement.used[0].count, received.length);
      assert.equal(state.currentPlayer, 1);
      assert.equal(state.boss.result, null);
    } else {
      assert.equal(state.boss.reinforcement, undefined);
      assert.equal(state.boss.result.reason, 'insufficient_final_strike');
    }
  }
});

test('Especial soma 10/15/25/50, sem duplicar e sem crédito retroativo de Suja antiga', () => {
  const boss = ready().boss;
  for (const [kind, expected] of [['suja',10],['limpa',15],['real',25],['asas',50]]) {
    assert.equal(creditBossSpecial(boss, 'jogo', kind), expected);
    assert.equal(creditBossSpecial(boss, 'jogo', kind), 0);
  }
  assert.equal(boss.cooperativeSpecial.points, 100);
  assert.equal(creditBossSpecial(boss, 'legacy', 'suja', 'suja'), 0);
  assert.equal(creditBossSpecial(boss, 'legacy', 'limpa', 'suja'), 25);
  const old = { meldProgress: { one: { highestKind:'suja' }, two: { highestKind:'limpa' } } };
  assert.equal(normalizeBossSpecial(old).points, 25);
  assert.equal(normalizeBossSpecial(JSON.parse(JSON.stringify(old))).points, 25);
});

test('motor de combate credita a primeira Suja física sem alterar seu dano', () => {
  const state = ready();
  const meld = [...state.teams[0].melds[0].slice(0, 6), { id: 'joker', joker: true, rank: 'JOKER' }];
  state.teams[0].melds = [meld];
  const move = { teamId:0, playerId:0, meldIndex:0, oldKind:'simple', newKind:'suja', cardsAdded:meld, isNewMeld:true };
  const event = engine.applyBossMeldTransition(state, move);
  assert.equal(event.canastraDamage, 100);
  assert.equal(state.boss.cooperativeSpecial.points, 10);
  engine.applyBossMeldTransition(JSON.parse(JSON.stringify(state)), move);
  engine.applyBossMeldTransition(state, move);
  assert.equal(state.boss.cooperativeSpecial.points, 10);
});
