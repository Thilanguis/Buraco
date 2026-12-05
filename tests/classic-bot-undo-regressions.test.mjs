import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { BuracoBot } from '../bot.js';
import { canBossCreateMeld, canBossUseMeld, getBossVault, isBossCardBlocked, isBossDiscardBlocked, isBossMode, isValidBossSequence, normalizeBossState, notifyBossCardDiscarded, validateBossMeldPlay } from '../js/boss/boss-engine.js';
import { bossStateRevision, sameBossRevision } from '../js/game/boss-state-transaction.js';
import { applyPauseVote, createActionGate, pauseBlocksPlay, stockIsExhausted } from '../js/game/match-control.js';
import { isDominationDiscardDecreeActive } from '../js/game/domination-decree.js';
import { classifyMeldForUi, normalizeMeldOrder, normalizePlayedMeld, optimizeMeld } from '../js/game/played-meld.js';
import { canRestoreUndoTransaction, createUndoTransaction, restoreUndoTransaction } from '../js/game/undo-transaction.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
function extract(startText, endText) {
  const start = app.indexOf(startText);
  return app.slice(start, app.indexOf(endText, start));
}

const card = rank => ({ rank: String(rank), suit: '♣', id: 'c' + rank });
const isClean = meld => ['limpa', 'real', 'asas'].includes(classifyMeldForUi(meld).kind);
class FastBot extends BuracoBot { static async sleep() {} }

function botFixture(mode) {
  const state = {
    mode, variant: 'fechado', turnNumber: 61, currentPlayer: 1, hasDrawnThisTurn: true,
    players: [
      { id: 0, name: 'Humano', teamId: 0, hand: [card(9), card(10), card('J'), card('Q')] },
      { id: 1, name: 'BOT', teamId: 1, hand: [card(5), card(6), card(7)] },
    ],
    stock: [card('K'), card('A'), card(3), card(4)], discard: [],
    deadPiles: [[], []], deadChunksTaken: [1, 1],
    teams: [{ id: 0, melds: [] }, { id: 1, melds: [] }],
  };
  const writes = [];
  const context = vm.createContext({
    state, window: {}, localExitPending: false, commitState: () => writes.push(structuredClone(state)),
    showBotTurnMessage() {}, showMessage() {}, computeTeamMeldScore: () => ({ total: 0 }),
    isValidSequenceMeld: isValidBossSequence, canTeamTakeDeadNow: () => false,
    teamHasGoodCanastra: id => state.teams[id].melds.some(isClean),
    isBossMode, canBossCreateMeld, canBossUseMeld, isBossCardBlocked, validateBossMeldPlay, normalizeBossState,
    getBossVault, isBossDiscardBlocked, isDominationDiscardDecreeActive, waitForDominationDecreeReaction: async () => false,
    normalizeMeldOrder, normalizePlayedMeld, optimizeMeld, classifyMeldForUi, showWildcardSwap() {}, notifyBossCardDiscarded, stockIsExhausted,
    takeDeadIfAvailableForPlayer: () => null, canPerformCommonGameAction: () => true,
    queueDominationFriendTurn() {}, localUndoStack: [], isCurrentBossMode: () => false,
    processDominationReward: async () => null, processBossMeldChange: async () => null,
    newActionId: () => `action-${writes.length}`, packCard: c => c,
    finishGame: async winner => { state.finished = true; state.winnerTeamId = winner; },
  });
  vm.runInContext(extract('const botEngine = {', 'function createBotEngineForSession') +
    extract('function passTurn(', 'async function autoPlayTimeout(') + 'globalThis.engine = botEngine;', context);
  const engine = context.engine;
  Object.assign(engine, {
    resolvePendingBossChoice: null, hasPendingBossChoice: () => false, executeDominationPowers: null,
    evaluateBossMeldMutation: async () => true, getNaturePriorities: null, getDominatrixPriorities: null,
    getDimitrescuPriorities: null, getNeheleniaPriorities: null, isMeldLocked: () => false,
  });
  return { engine, state, writes };
}

for (const mode of ['1x1', '1x1_dominacao']) {
  test(`${mode}: no fim do Monte, o BOT descarta em vez de baixar três cartas e travar sem canastra`, async () => {
    const { engine, state, writes } = botFixture(mode);
    assert.equal(await engine.executeMeldNew(1, [0, 1, 2]), false);
    assert.equal(writes.length, 0);
    await FastBot.playTurn(state, 1, engine);
    assert.equal(state.teams[1].melds.length, 0);
    assert.equal(state.players[1].hand.length, 2);
    assert.equal(state.discard.length, 1);
    assert.equal(state.currentPlayer, 0);
    assert.equal(writes.length, 1);
  });
}

test('executor clássico rejeita extensão que deixaria mão vazia sem limpa e aceita formar a limpa', async () => {
  const { engine, state } = botFixture('1x1');
  state.teams[1].melds.push([card('8'), card('9'), card('10')]);
  assert.equal(await engine.executeMeldExtend(1, 0, [0, 1, 2]), false);
  assert.equal(state.players[1].hand.length, 3);
  state.teams[1].melds[0].push(card('J'));
  assert.notEqual(await engine.executeMeldExtend(1, 0, [0, 1, 2]), false);
  assert.equal(state.finished, true);
  assert.equal(state.winnerTeamId, 1);
});

test('compra fechada do BOT valida o topo e a mão restante antes de consumir o Lixo', async () => {
  const { engine, state, writes } = botFixture('1x1');
  state.hasDrawnThisTurn = false;
  state.discard = [card('8')];
  // Primeiro o topo não fecha a sequência com as cartas propostas. Depois
  // a sequência é válida, mas deixaria uma carta sem Morto nem Limpa.
  for (const handIndexes of [[0, 1], [1, 2]]) {
    assert.equal(await engine.executeDrawDiscardFechado(1, { action: 'new', handIndexes }), false);
  }
  assert.equal(state.discard.length, 1);
  assert.equal(state.players[1].hand.length, 3);
  assert.equal(state.teams[1].melds.length, 0);
  assert.equal(writes.length, 0);
});

function commitFixture(latest) {
  let persisted = structuredClone(latest);
  const writes = [];
  const messages = [];
  const databaseTransaction = () => ({
    get: async () => ({ exists: () => true, data: () => ({ stateJson: JSON.stringify(persisted) }) }),
    update: (_ref, data) => { writes.push(data.stateJson); persisted = JSON.parse(data.stateJson); },
  });
  const context = vm.createContext({
    state: structuredClone(latest), window: { gameSessionId: 1 }, localUndoStack: [], myPlayerIndex: 0,
    localActionGate: createActionGate(), isDominationFriendBusy: () => false, friendOperationPending: false,
    dominationFriends: () => [], canRestoreUndoTransaction, restoreUndoTransaction, bossStateRevision, isBossMode,
    cooperativeSpecialPresenter: { cancel() {} }, clearBossReinforcementFlight() {}, confirmBossImmersionState() {},
    bossResourceFeedbackPresenter: null, renderedBossFeedbackEventIds: null,
    meldCardsRect: () => null, document: { querySelector: () => null }, newActionId: () => 'undo', ignoreOwnActionId: null,
    restoreUndoUiState() {}, renderAll() {}, resetTurnTimer() {}, startTurnTimerIfNeeded() {}, scheduleDominationFriend() {},
    showMessage: message => messages.push(message), committing: false, pendingCommit: false, db: {}, gameRef: {},
    runTransaction: async (_db, callback) => callback(databaseTransaction()),
    pauseBlocksPlay, isDebugMode: false, sameBossRevision, console: { error() {},warn() {} }, structuredClone,
  });
  vm.runInContext(extract('window.executeUndo =', '// --- CONTROLE DO ACORDE') +
    extract('async function commitState()', 'window.bossSpecialOperationPending = false'), context);
  return { context, writes, messages, databaseTransaction, replacePersisted: state => { persisted = structuredClone(state); } };
}

function previousState(mode) {
  return {
    mode, matchStartedAt: 1, turnNumber: 4, currentPlayer: 0,
    players: [{ id: 0, name: 'A', hand: [card(5)] }, { id: 1, name: 'BOT B', hand: [] }],
    stock: [card('K')], lastAction: { id: 'draw', playerId: 0 }, friendRevision: 0, bossStateRevision: 2,
  };
}

test('commit clássico inicia a revisão num save antigo e rejeita escritor atrasado após retry do SDK', async () => {
  const original = previousState('1x1');
  const first = commitFixture(original);
  assert.equal(await first.context.commitState(), true);
  assert.equal(first.context.state.classicStateRevision, 1);

  const second = commitFixture(original);
  const remote = { ...original, classicStateRevision: 1, currentPlayer: 1, lastAction: { id: 'remote', playerId: 0 } };
  second.context.runTransaction = async (_db, callback) => {
    let attempted = 0;
    // O SDK abandona a primeira tentativa depois de detectar a gravação concorrente.
    await callback({ ...second.databaseTransaction(), update: () => { attempted++; } });
    assert.equal(attempted, 1);
    second.replacePersisted(remote);
    return callback(second.databaseTransaction());
  };
  second.context.state.lastAction = { id: 'stale', playerId: 0 };
  assert.equal(await second.context.commitState(), false);
  assert.equal(second.writes.length, 0);
  assert.equal(second.context.state.lastAction.id, 'remote');
});

for (const mode of ['1x1', '1x1_dominacao', 'boss_nemesis']) {
  test(`${mode}: undo após retomar preserva a revisão da pausa e só confirma após gravar`, async () => {
    const before = previousState(mode);
    const transaction = createUndoTransaction(before);
    const latest = structuredClone(before);
    latest.players[0].hand = [];
    latest.lastAction = { id: 'meld', playerId: 0, type: 'meldNew' };
    if (mode === '1x1') latest.classicStateRevision = 3;
    assert.equal(applyPauseVote(latest, 0, 'request'), true);
    assert.equal(canRestoreUndoTransaction(transaction, latest, 0), false);
    assert.equal(applyPauseVote(latest, 0, 'request'), true);
    if (mode === '1x1_dominacao') latest.friendRevision = 3;
    const fixture = commitFixture(latest);
    fixture.context.localUndoStack.push(transaction);
    await fixture.context.window.executeUndo();
    assert.equal(fixture.writes.length, 1);
    const saved = JSON.parse(fixture.writes[0]);
    assert.equal(saved.pauseControlRevision, 2);
    assert.equal(saved.pause.paused, false);
    assert.equal(saved.lastAction.id, 'undo');
    assert.equal(saved.players[0].hand.length, 1);
    assert.equal(fixture.context.localUndoStack.length, 0);
    assert.match(fixture.messages.at(-1), /Jogada desfeita/);
  });
}

test('undo sem conexão restaura a ação local e pode ser tentado novamente', async () => {
  const before = previousState('1x1');
  const latest = { ...before, lastAction: { id: 'meld', playerId: 0, type: 'meldNew' } };
  const { context, messages } = commitFixture(latest);
  context.localUndoStack.push(createUndoTransaction(before));
  context.runTransaction = async () => { throw new Error('offline'); };
  await context.window.executeUndo();
  assert.equal(context.state.lastAction.id, 'meld');
  assert.equal(context.localUndoStack.length, 1);
  assert.match(messages.at(-1), /Não foi possível desfazer/);
});

test('falha de apresentação após commit do chefe conserva a confirmação e a revisão gravada',async()=>{
  const state={...previousState('boss_nemesis'),boss:{id:'nemesis'}};
  const fixture=commitFixture(state);
  fixture.context.confirmBossImmersionState=()=>{throw Error('fixture: efeito indisponível');};
  assert.equal(await fixture.context.commitState(),true);
  assert.equal(fixture.writes.length,1);
  assert.equal(JSON.parse(fixture.writes[0]).bossStateRevision,3);
  assert.equal(fixture.context.state.bossStateRevision,3);
});

test('undo clássico perde a corrida para o turno já confirmado do outro jogador', async () => {
  const before = previousState('1x1');
  const local = { ...before, classicStateRevision: 1, lastAction: { id: 'meld', playerId: 0, type: 'meldNew' } };
  const { context, replacePersisted, writes, messages } = commitFixture(local);
  context.localUndoStack.push(createUndoTransaction(before));
  replacePersisted({ ...local, classicStateRevision: 2, lastAction: { id: 'remote', playerId: 1 } });
  await context.window.executeUndo();
  assert.equal(writes.length, 0);
  assert.equal(context.state.lastAction.id, 'remote');
  assert.equal(context.localUndoStack.length, 0);
  assert.match(messages.at(-1), /Não foi possível desfazer/);
});
