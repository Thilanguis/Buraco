import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyBossMeldKind, getCastleBotItem, useCastleItem } from '../js/boss/boss-engine.js';
import { canFinishBossAfterMeld, planBossMirrorChoice, planBossTurn, rankBossDiscardPickups, rankBossDiscards, simulateBossMove } from '../js/boss/boss-bot-strategy.js';
import { classifyMeldForUi, normalizePlayedMeld } from '../js/game/played-meld.js';
import { createBattleEngine } from '../scripts/canastra-hp-battle.mjs';
import { card, scenario } from './boss-cooperative-fixture.mjs';

const { cases } = JSON.parse(readFileSync(new URL('./fixtures/boss-bot-playtest-decisions.json', import.meta.url)));

function resume(seed, turn) {
  const state = structuredClone(cases.find(row => row.seed === seed && row.turn === turn).state);
  const actions = [];
  let serial = 0;
  const { engine, BossBuracoBot: Bot } = createBattleEngine(state, {
    newActionId: () => `replay_${seed}_${++serial}`,
    commitState: async () => { actions.push(structuredClone(state.lastAction)); },
  });
  const player = state.players[state.currentPlayer];
  return { state, engine, Bot, player, index: state.currentPlayer, actions };
}

test('Nemesis: a compra protegida que completa uma Limpa letal considera o topo do Lixo', async () => {
  const state = scenario({ stock: 5 });
  state.hasDrawnThisTurn = false;
  state.deadChunksTaken[0] = 2;
  state.boss.hp = 200;
  const player = state.players[0];
  player.hand = [card('spare', 'K', '♥')];
  state.teams[0].melds = [['3', '4', '5', '6', '7', '8'].map(rank => card(`board:${rank}`, rank, '♣'))];
  state.discard = [card('top', '9', '♣')];
  const { engine, BossBuracoBot: Bot } = createBattleEngine(state, { newActionId: () => 'pickup', commitState: async () => {} });

  assert.equal(engine.canSafelyFinishBoss(), false);
  const [pickup] = rankBossDiscardPickups(state, 0);
  assert.equal(pickup.quote.protected, true);
  assert.equal(pickup.diagnostics.pickupVictory, true);
  const choice = Bot.evaluateDiscard(state, player.hand, state.teams[0], engine, {});
  assert.deepEqual(choice, pickup.intent);
  await Bot.playTurn(state, 0, engine);
  assert.equal(state.boss.result?.victory, true);
  assert.equal(state.boss.hp, 0);
  assert.equal(state.stock.length, 5);
  assert.deepEqual(player.hand.map(c => c.id), ['spare']);
});

test('Banqueiro: a escolha de Juros que encerra a partida encerra também o turno do BOT', async () => {
  const state = scenario({ bossId: 'banker', stock: 3 });
  state.hasDrawnThisTurn = false;
  state.boss.danger = 99;
  state.players[0].hand = [card('spare', 'K', '♥')];
  state.boss.pendingChoices = [{ id: 'obrigatoria', type: 'fixed_interest_payment', playerId: 0, options: ['full'], amount: 8 }];
  const committed = [];
  const { engine, BossBuracoBot: Bot } = createBattleEngine(state, {
    newActionId: () => 'juros', commitState: async () => committed.push(state.lastAction?.type),
  });

  await Bot.playTurn(state, 0, engine);
  assert.equal(state.finished, true);
  assert.equal(state.boss.result?.reason, 'max_debt');
  assert.equal(await engine.executeDrawStock(0), false);
  assert.equal(state.stock.length, 3);
  assert.deepEqual(state.players[0].hand.map(c => c.id), ['spare']);
  assert.deepEqual(committed, ['bossChoice']);
});

test('Dominadora 409214/63: a Suja executada não autoriza uma batida ficticiamente letal', async () => {
  const { state, engine, Bot, player, index, actions } = resume(409214, 63);
  state.boss.reinforcement = { used: { [player.id]: { count: 1, kind: 'direct' } } };
  const meldIndex = 5;
  assert.deepEqual(player.hand.map(card => card.id), ['deck_80', 'deck_40']);
  const candidate = [...state.teams[0].melds[meldIndex], ...player.hand];
  assert.equal(classifyBossMeldKind(candidate), 'asas');
  const normalized = structuredClone(candidate);
  normalizePlayedMeld(normalized);
  assert.equal(classifyMeldForUi(normalized).kind, 'suja');
  assert.equal(canFinishBossAfterMeld(state, index, candidate), false);
  assert.equal(simulateBossMove(state, index, { meldIndex, cardIds: player.hand.map(card => card.id) }), null);
  assert.equal(await engine.executeMeldExtend(index, meldIndex, [0, 1]), false);
  assert.equal(player.hand.length, 2);
  assert.equal(actions.length, 0);

  await Bot.processCooperativeBossMelds(index, engine);
  assert.equal(player.hand.length, 2);
  assert.equal(await Bot.processDiscard(index, 1, engine), true);
  assert.equal(state.discard.at(-1).id, 'deck_40');
  assert.equal(state.boss.hp, 530);
  assert.equal(state.boss.result, null);
});

test('Dominadora 409214/11: o encaixe é legal e cotado com o mesmo 2 coringa do motor', async () => {
  const { state, engine, Bot, player, index, actions } = resume(409214, 11);
  const move = { meldIndex: 1, cardIds: ['deck_68', 'deck_20'] };
  const projected = simulateBossMove(state, index, move);
  const plan = await planBossTurn(state, index, [move], { maxNodes: 0 });
  assert.ok(projected);
  assert.ok(plan.alternatives[0].score < 0);
  assert.equal(plan.alternatives[0].diagnostics.wildSpent, 1);
  assert.equal(plan.alternatives[0].diagnostics.conversion, 0);
  assert.equal(plan.best, null);

  await Bot.processCooperativeBossMelds(index, engine);
  assert.equal(actions.length, 0);
  const indexes = move.cardIds.map(id => player.hand.findIndex(card => card.id === id));
  assert.notEqual(await engine.executeMeldExtend(index, 1, indexes), false);
  assert.equal(actions[0].bossEvent.appliedDamage, 20);
  assert.deepEqual(state.teams[0].melds[1], projected.teams[0].melds[1]);
  assert.equal(state.teams[0].melds[1].find(card => card.id === 'deck_68').forceWild, true);
  assert.deepEqual(state.boss.chainsByPlayer, projected.boss.chainsByPlayer);
});

test('Matriarca 409245/31: gastar o 2 para alimentar a Raiz impede a décima Flor', async () => {
  const { state, engine, Bot, index, actions } = resume(409245, 31);
  assert.equal(state.boss.bloom, 9);
  assert.equal(classifyMeldForUi(state.teams[0].melds[1]).kind, 'limpa');
  const hold = resume(409245, 31);
  const king = hold.player.hand.findIndex(card => card.rank === 'K' && card.suit === '♥');
  await hold.engine.executeDiscard(hold.index, king);
  assert.equal(hold.state.boss.result?.reason, 'max_bloom');

  await Bot.processCooperativeBossMelds(index, engine);
  const rescue = actions.find(action => action?.type === 'meldExtend' && action.meldIndex === 1);
  assert.deepEqual(rescue?.cards.map(card => card.rank), ['2']);
  assert.equal(classifyMeldForUi(state.teams[0].melds[1]).kind, 'suja');
  assert.equal(state.boss.natureThreats.find(threat => threat.id === 'nature_16_86_root').status, 'success');
  await Bot.processDiscard(index, 1, engine);
  assert.equal(state.boss.result, null);
  assert.equal(state.boss.bloom, 9);
});

test('Matriarca 409203/22: usa o 2♥ marcado e preserva a sequência natural de Espadas', async () => {
  const hold = resume(409203, 22);
  await hold.engine.executeDiscard(hold.index, 0);
  assert.equal(hold.state.boss.bloom, 2);
  const discardSeed = resume(409203, 22);
  await discardSeed.engine.executeDiscard(discardSeed.index, 3);
  assert.equal(discardSeed.state.boss.bloom, 2);

  const { state, engine, Bot, index, actions } = resume(409203, 22);
  const spades = structuredClone(state.teams[0].melds[0]);
  await Bot.processCooperativeBossMelds(index, engine);
  assert.equal(actions.length, 1);
  assert.deepEqual(actions[0].cards.map(card => card.id), ['deck_94']);
  assert.equal(actions[0].meldIndex, 2);
  assert.deepEqual(state.teams[0].melds[0], spades);
  assert.equal(await Bot.processDiscard(index, 1, engine), true);
  assert.equal(state.boss.bloom, 1);
  assert.equal(state.boss.hp, hold.state.boss.hp - 10);
  assert.ok(state.players[index].hand.some(card => card.id === 'deck_53'));
  assert.ok(state.players[index].hand.some(card => card.id === 'deck_81'));
});

test('Nemesis 409205/7: um Joker cumpre o Tentáculo e o outro fica na mão', async () => {
  const hold = resume(409205, 7);
  await hold.engine.executeDiscard(hold.index, 8);
  assert.equal(hold.state.boss.danger, 16);
  const partial = resume(409205, 7);
  await partial.engine.executeDiscard(partial.index, 0);
  assert.equal(partial.state.boss.danger, 12);

  const { state, engine, Bot, index, actions } = resume(409205, 7);
  await Bot.processCooperativeBossMelds(index, engine);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].type, 'meldNew');
  assert.deepEqual(actions[0].cards.filter(card => !card.joker).map(card => card.id).sort(), ['deck_56', 'deck_57']);
  assert.equal(actions[0].cards.filter(card => card.joker).length, 1);
  assert.equal(await Bot.processDiscard(index, 1, engine), true);
  assert.equal(state.boss.danger, 8);
  assert.equal(state.players[index].hand.filter(card => card.joker).length, 1);
  assert.equal(state.players[index].hand.filter(card => card.rank === '2').length, 2);
});

test('Nemesis: cumprir o Tentáculo com uma sequência natural preserva os dois Jokers', async () => {
  const { state, engine, Bot, player, index, actions } = resume(409205, 7);
  player.hand[8] = { id: 'natural-5', rank: '5', suit: '♠' };
  await Bot.processCooperativeBossMelds(index, engine);
  assert.deepEqual(actions[0].cards.map(card => card.id).sort(), ['deck_56', 'deck_57', 'natural-5']);
  await Bot.processDiscard(index, 1, engine);
  assert.equal(state.boss.danger, 8);
  assert.equal(state.players[index].hand.filter(card => card.joker).length, 2);
});

test('Nemesis: a redução do custo especulativo exige um Joker de reserva e uma marca pendente', async () => {
  const move = { meldIndex: null, cardIds: ['deck_56', 'deck_57', 'deck_107'] };
  const { state, player, index } = resume(409205, 7);
  const active = await planBossTurn(state, index, [move], { depth: 1, maxNodes: 0 });
  assert.ok(active.best?.diagnostics.reserveCredit > 0);
  const savedHand = player.hand;
  player.hand = savedHand.filter(card => card.id !== 'deck_53');
  const last = await planBossTurn(state, index, [move], { depth: 1, maxNodes: 0 });
  assert.equal(last.best, null);
  assert.equal(last.alternatives[0].diagnostics.reserveCredit, 0);
  player.hand = savedHand;
  state.boss.currentIntent.payload.playedMarkedCardIds = ['deck_56'];
  const fulfilled = await planBossTurn(state, index, [move], { depth: 1, maxNodes: 0 });
  assert.equal(fulfilled.best, null);
  assert.equal(fulfilled.alternatives[0].diagnostics.reserveCredit, 0);
});

test('Dimitrescu 409236/67: comprar do Monte segue preferível ao encaixe legal do 7♣', async () => {
  const stock = resume(409236, 67);
  const { state, engine, Bot, player, index, actions } = stock;
  assert.equal(state.stock.length, 2);
  assert.equal(state.deadChunksTaken[0], 2);
  assert.equal(Bot.evaluateDiscard(state, player.hand, state.teams[0], engine, {}), false);
  state.stock[state.stock.length - 1] = { id: 'deck_49', rank: 'J', suit: '♥' };
  await engine.executeDrawStock(index);
  await Bot.processCooperativeBossMelds(index, engine);
  await Bot.processDiscard(index, 1, engine);
  assert.equal(actions.find(action => action.type === 'meldExtend').bossEvent.appliedDamage, 10);
  assert.equal(state.boss.hp, 1216);
  assert.equal(state.stock.length, 1);

  const pickup = resume(409236, 67);
  const [alternative] = rankBossDiscardPickups(pickup.state, pickup.index);
  assert.equal(alternative.quote.count, 1);
  assert.equal(alternative.diagnostics.wildSpent, 0);
  assert.notEqual(await pickup.engine.executeDrawDiscardFechado(pickup.index, alternative.intent), false);
  await pickup.Bot.processCooperativeBossMelds(pickup.index, pickup.engine);
  await pickup.Bot.processDiscard(pickup.index, 1, pickup.engine);
  assert.equal(pickup.state.boss.hp, 1221);
  assert.equal(pickup.state.stock.length, 2);
});

test('Banqueiro 409201/49: fecha a Suja antes da cobrança obrigatória e preserva as canastras naturais', async () => {
  const hold = resume(409201, 49);
  await hold.engine.executeMeldExtend(hold.index, 3, [1]);
  await hold.engine.executeDiscard(hold.index, 0);
  assert.equal(hold.state.boss.hp, 1030);
  assert.equal(hold.state.boss.danger, 96);

  const { state, engine, Bot, index, actions } = resume(409201, 49);
  const natural = state.teams[0].melds.map(classifyMeldForUi).map(meld => meld.kind);
  await Bot.processCooperativeBossMelds(index, engine);
  assert.equal(actions.length, 1);
  assert.deepEqual(actions[0].cards.map(card => card.id).sort(), ['deck_73', 'deck_94']);
  assert.equal(actions[0].bossEvent.appliedDamage, 115);
  assert.equal(classifyMeldForUi(state.teams[0].melds[5]).kind, 'suja');
  for (const [i, kind] of natural.entries()) {
    if (['limpa', 'real', 'asas'].includes(kind)) {
      assert.equal(classifyMeldForUi(state.teams[0].melds[i]).kind, kind);
    }
  }
  await Bot.processDiscard(index, 1, engine);
  assert.equal(state.boss.hp, 920);
  assert.equal(state.boss.danger, 96);
  assert.equal(state.stock.length, 16);
});

test('Banqueiro 409201/22: o custo do 2♥ natural inclui a conversão de uma carta que já está na mesa', async () => {
  const { state, engine, Bot, player, index, actions } = resume(409201, 22);
  const fill = { meldIndex: 4, cardIds: ['deck_44'] };
  const continueRun = { meldIndex: 4, cardIds: ['deck_45'] };
  const plan = await planBossTurn(state, index, [{ ...fill, followups: [continueRun] }], { maxNodes: 0 });
  const cost = plan.alternatives[0].diagnostics;
  assert.equal(cost.wildSpent, 0);
  assert.ok(cost.conversion > 0);
  assert.equal(cost.wildcardPenalty, cost.conversion);
  assert.ok(plan.alternatives[0].score < 0);

  await Bot.processCooperativeBossMelds(index, engine);
  assert.equal(actions.length, 0);
  assert.equal(state.teams[0].melds[4].find(card => card.id === 'deck_40').forceNatural, true);
  for (const step of [fill, continueRun]) {
    const cardIndex = player.hand.findIndex(card => card.id === step.cardIds[0]);
    assert.notEqual(await engine.executeMeldExtend(index, 4, [cardIndex]), false);
  }
  assert.equal(actions.reduce((sum, action) => sum + action.bossEvent.appliedDamage, 0), 10);
  assert.equal(state.teams[0].melds[4].find(card => card.id === 'deck_40').forceWild, true);
});

test('Banqueiro: preserva o 2 se há tempo para outra compra ou uma Limpa ao alcance', async () => {
  const move = { meldIndex: 5, cardIds: ['deck_94'] };
  const open = resume(409201, 49);
  open.state.boss.danger = 60;
  const longer = await planBossTurn(open.state, open.index, [move], { depth: 1, maxNodes: 0 });
  assert.equal(longer.best, null);
  assert.equal(longer.alternatives[0].diagnostics.reserveCredit, 0);

  const known = resume(409201, 49);
  known.player.hand.push({ id: 'deck_74', rank: '8', suit: '♦' });
  const clean = { meldIndex: 5, cardIds: ['deck_74'] };
  const choice = await planBossTurn(known.state, known.index, [move, clean], { depth: 1, maxNodes: 0 });
  assert.deepEqual(choice.best.move, clean);
  assert.equal(choice.alternatives.find(row => row.plan[0] === move).diagnostics.reserveCredit, 0);
});

test('Dominadora 409244/4: cumprir a ordem de Paus compensa preservar o único 2♣', async () => {
  const { state, engine, Bot, index } = resume(409244, 4);
  const [selected, ...other] = rankBossDiscards(state, index);
  assert.equal(selected.cardId, 'deck_81');
  assert.equal(selected.diagnostics.orderPoints, 2);
  assert.equal(other.find(row => row.cardId === 'deck_16').diagnostics.orderPoints, 8);

  await Bot.processDiscard(index, 1, engine);
  assert.equal(state.discard.at(-1).id, 'deck_81');
  assert.equal(state.boss.activeOrders.find(order => order.id === 'etiquette_intent_3_7_iron_etiquette').status, 'obeyed');
});

test('Dimitrescu 409302/25: o Frasco é legal, mas gastá-lo força uma batida que perde', async () => {
  const { state, engine, index } = resume(409302, 25);
  assert.ok(useCastleItem(state, index, 'deck_25', 'bela'));
  assert.deepEqual(state.players[index].hand.map(card => card.id), ['deck_82']);
  await engine.executeDiscard(index, 0);
  assert.equal(state.boss.result?.reason, 'insufficient_final_strike');
  assert.equal(state.boss.hp, 1512);

  for (const recover of [false, true]) {
    const { state, engine, Bot, player, index, actions } = resume(409302, 25);
    assert.equal(getCastleBotItem(state, index), null);
    const ok = recover ? await engine.recoverBotTurn(index) : await Bot.processDiscard(index, 1, engine);
    assert.equal(ok, true);
    assert.deepEqual(actions.map(action => action.type), ['discard']);
    assert.equal(state.discard.at(-1).id, 'deck_82');
    assert.deepEqual(player.hand.map(card => card.id), ['deck_25']);
    assert.equal(state.boss.castleItems.deck_25.consumed, false);
    assert.equal(state.boss.result, null);
    assert.equal(state.turnNumber, 26);
  }
});

test('Dimitrescu: a saída segura pelo Morto ainda permite usar o Frasco com duas cartas na mão', async () => {
  const { state, engine, index } = resume(409302, 25);
  state.deadChunksTaken[0] = 1;
  state.deadPiles[1] = [{ id: 'available-morto', rank: '7', suit: '♦' }];
  assert.equal(getCastleBotItem(state, index)?.cardId, 'deck_25');
  await engine.executeCastleItems(index);
  await engine.executeDiscard(index, 0);
  assert.equal(state.boss.castleItems.deck_25.consumed, true);
  assert.equal(state.deadChunksTaken[0], 2);
  assert.equal(state.boss.result, null);
});

test('Nehelenia 409301/54: ignorar o Espelho também perde e a escolha não depende do lado oculto', async () => {
  const { state, engine, index } = resume(409301, 54);
  const attempt = planBossMirrorChoice(state, index);
  assert.equal(attempt.alternatives.length, 1);
  assert.deepEqual(attempt.best.diagnostics.outcomes.map(row => [row.real, row.loss]), [[true, false], [false, true]]);
  const swapped = structuredClone(state);
  swapped.boss.currentIntent.payload.realSlot = 'right';
  assert.deepEqual(planBossMirrorChoice(swapped, index).best, attempt.best);

  await engine.executeDiscard(index, 0);
  assert.equal(state.boss.result?.reason, 'five_dream_mirrors');
  assert.equal(state.boss.danger, 5);
});

test('Nehelenia 409301/37: alimentar os dois jogos do Laço evita 12 pontos com as cartas conhecidas', async () => {
  const old = resume(409301, 37);
  for (const [meldIndex, cardId] of [[1, 'deck_22'], [4, 'deck_40']]) {
    const index = old.player.hand.findIndex(card => card.id === cardId);
    assert.notEqual(await old.engine.executeMeldExtend(old.index, meldIndex, [index]), false);
  }
  await old.engine.executeDiscard(old.index, old.player.hand.findIndex(card => card.suit === '♣'));
  assert.equal(Math.round(old.state.boss.danger * 20), 38);

  const { state, engine, Bot, index, actions } = resume(409301, 37);
  await Bot.processCooperativeBossMelds(index, engine);
  const contributions = actions.filter(action => action.type === 'meldExtend' && [3, 4].includes(action.meldIndex));
  assert.deepEqual(contributions.map(action => action.meldIndex).sort(), [3, 4]);
  assert.deepEqual(contributions.flatMap(action => action.cards.map(card => card.id)).sort(), ['deck_40', 'deck_55']);
  assert.equal(await Bot.processDiscard(index, 1, engine), true);
  assert.equal(Math.round(state.boss.danger * 20), 26);
  assert.ok(state.boss.hp <= old.state.boss.hp);
});

test('Dimitrescu 409230/4: o mesmo Lixo permite encaixar duas cartas e fechar Limpa', async () => {
  const before = resume(409230, 4);
  await before.engine.executeDrawDiscardFechado(before.index, { action: 'new', handIndexes: [4, 5] });
  const oldDamage = before.actions.at(-1).bossEvent;
  assert.equal(oldDamage.appliedDamage, 30);
  assert.equal(oldDamage.newKind, 'simple');

  const { state, engine, Bot, player, index, actions } = resume(409230, 4);
  const intent = Bot.evaluateDiscard(state, player.hand, state.teams[0], engine, {});
  assert.deepEqual(intent, { wants: true, action: 'extend', meldIndex: 0, handIndexes: [4, 5] });
  assert.notEqual(await engine.executeDrawDiscardFechado(index, intent), false);
  const played = actions.at(-1);
  assert.equal(played.bossEvent.appliedDamage, 230);
  assert.equal(played.bossEvent.newKind, 'limpa');
  assert.equal(state.boss.danger, 5);
  assert.equal(before.state.boss.danger, 9);
  assert.deepEqual(played.discardPresentation.cards, before.actions.at(-1).discardPresentation.cards);
  assert.deepEqual(player.hand.map(card => card.id), before.player.hand.map(card => card.id));
});

test('Nemesis 409247/55: o Joker protegido vai para a Suja que mata o Infectado', async () => {
  const before = resume(409247, 55);
  await before.engine.executeDrawDiscardFechado(before.index, { action: 'extend', meldIndex: 8, handIndexes: [] });
  assert.equal(before.actions.at(-1).bossEvent.appliedDamage, 20);
  assert.equal(before.state.boss.combatEntities.find(entity => entity.id === 'infected').hp, 100);

  const { state, engine, Bot, player, index, actions } = resume(409247, 55);
  const options = rankBossDiscardPickups(state, index);
  assert.equal(options[0].quote.protected, true);
  assert.equal(options[0].quote.count, 1);
  const lowerDamage = options.find(option => option.intent.meldIndex === 8);
  assert.ok(lowerDamage, 'o outro destino permanece disponível');
  assert.ok(lowerDamage.score > options[0].score, 'eliminar o Infectado justifica a prioridade sobre a nota bruta');
  const intent = Bot.evaluateDiscard(state, player.hand, state.teams[0], engine, {});
  assert.deepEqual(intent, { wants: true, action: 'extend', meldIndex: 6, handIndexes: [] });
  assert.notEqual(await engine.executeDrawDiscardFechado(index, intent), false);
  assert.equal(actions.at(-1).bossEvent.appliedDamage, 120);
  assert.equal(actions.at(-1).bossEvent.newKind, 'suja');
  assert.equal(state.boss.combatEntities.find(entity => entity.id === 'infected').status, 'corpse');
  assert.equal(state.boss.danger, before.state.boss.danger);
  assert.deepEqual(player.hand.map(card => card.id), before.player.hand.map(card => card.id));
});

test('Nehelenia 409240/41: o desempate preserva as seis cartas naturais de Copas', async () => {
  const { state, engine, Bot, player, index, actions } = resume(409240, 41);
  const originalRun = structuredClone(state.teams[0].melds[3]);
  const [opening, ...others] = rankBossDiscardPickups(state, index);
  const dirtying = others.find(row => row.intent.meldIndex === 3);
  assert.ok(dirtying);
  assert.ok(opening.score > dirtying.score);
  assert.equal(opening.quote.count, dirtying.quote.count);
  const intent = Bot.evaluateDiscard(state, player.hand, state.teams[0], engine, {});
  assert.equal(intent.action, 'new');
  assert.notEqual(await engine.executeDrawDiscardFechado(index, intent), false);
  assert.equal(actions[0].bossEvent.appliedDamage, 30);
  assert.deepEqual(state.teams[0].melds[3], originalRun);

  const extraDamage = resume(409240, 41);
  assert.notEqual(await extraDamage.engine.executeDrawDiscardFechado(extraDamage.index, dirtying.intent), false);
  assert.equal(extraDamage.actions[0].bossEvent.appliedDamage, 130);
  assert.equal(classifyMeldForUi(extraDamage.state.teams[0].melds[3]).kind, 'suja');
  assert.deepEqual(player.hand.map(card => card.id).sort(), extraDamage.player.hand.map(card => card.id).sort());
  assert.equal(state.boss.danger, extraDamage.state.boss.danger);
});

test('O Lixo pode fechar Real ou Ás-a-Ás com duas ou três cartas da mão', async () => {
  const { state, engine, player, index, actions } = resume(409230, 4);
  const card = (rank, id = rank, suit = '♣') => ({ id, rank, suit });
  const base = ['2','3','4','5','6','7','8','9','10','J'].map(rank => card(rank));
  normalizePlayedMeld(base);
  state.teams[0].melds = [base];
  player.hand = [card('Q'), card('K'), card('A','extra-ace'), card('5','discard-option','♥')];
  state.discard = [card('4','bottom','♦'),card('A','top')];

  const options = rankBossDiscardPickups(state, index).filter(option => option.intent.meldIndex === 0);
  const real = options.find(option => option.intent.handIndexes.length === 2);
  const asas = options.find(option => option.intent.handIndexes.length === 3);
  assert.deepEqual(real?.intent.handIndexes, [0, 1]);
  assert.deepEqual([...asas.intent.handIndexes].sort(), [0, 1, 2]);
  assert.equal(real.quote.protected, true);
  assert.equal(asas.quote.count, 1);
  assert.notEqual(await engine.executeDrawDiscardFechado(index, real.intent), false);
  assert.equal(actions.at(-1).bossEvent.newKind, 'real');
  assert.notEqual(await engine.executeMeldExtend(index, 0, [player.hand.findIndex(card => card.id === 'extra-ace')]), false);
  assert.equal(actions.at(-1).bossEvent.newKind, 'asas');
});
