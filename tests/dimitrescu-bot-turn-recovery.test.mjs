import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { advanceBossTurn, beginBossTurn, hasPendingBossChoices, isBossTurnActive } from '../js/boss/boss-engine.js';
import { applyPauseVote, createActionGate, pauseBlocksPlay } from '../js/game/match-control.js';
import { castleScenario } from './castle-bot-fixture.mjs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const extract = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));

test('Dimitrescu abre o turno humano mesmo se a recuperação substituiu o controlador do BOT', async () => {
  const state = castleScenario();
  beginBossTurn(state, { now: Date.now() - 10_000 });
  assert.equal(state.boss.bossFlow.stage, 'ability');
  const timers = [];
  const context = {
    state, window: { gameSessionId: 1 }, myPlayerIndex: 1, bossFlowHostIndex: () => 1,
    bossPresentationTimer: null, bossPresentationKey: '', botTurnController: new AbortController(),
    isGameSessionActive: (id, signal) => id === 1 && !signal?.aborted,
    isCurrentBossMode: () => true, isBossTurnActive, hasPendingBossChoices, pauseBlocksPlay, advanceBossTurn,
    localActionGate: createActionGate(), committing: false, structuredClone, ignoreOwnActionId: null,
    setTimeout: (fn, ms) => timers.push({ fn, ms }), clearTimeout() {},
    newActionId: () => 'boss-turn-test', renderAll() {}, startTurnTimerIfNeeded() {},
    commitState: async () => true,
  };
  runInNewContext(extract('function scheduleBossTurnAdvance(', 'async function reclaimLocalBossVault()'), context);
  context.scheduleBossTurnAdvance();
  context.botTurnController.abort();
  context.botTurnController = new AbortController();
  context.committing = true;
  await timers.shift().fn();
  assert.equal(state.boss.bossFlow.stage, 'ability');
  assert.ok(timers[0].ms >= 250);
  context.committing = false;
  context.commitState = async () => false;
  await timers.shift().fn();
  assert.equal(context.state.boss.bossFlow.stage, 'ability', 'a próxima fase aguarda confirmação');
  assert.ok(timers[0].ms >= 1500);
  context.commitState = async () => true;
  await timers.shift().fn();
  assert.equal(context.state.boss.bossFlow.stage, 'players');
});

test('aviso da preparação some quando a rodada libera ações sem trocar de jogador', () => {
  const state = castleScenario();
  const message = { textContent: '' };
  const context = {
    state, document: { getElementById: () => message },
    isBossTurnActive, getBossDefinition: () => ({ name: 'Lady Dimitrescu' }),
  };
  runInNewContext(extract('let turnScopedMessage', 'function renderRemoteHandEmptyBeforeDeadPickup'), context);
  context.showBotTurnMessage('BOT Luana descartando...');
  state.currentPlayer = 1;
  state.turnNumber++;
  state.boss.bossFlow = { stage: 'ability' };
  context.syncTurnScopedFeedback({ currentName: 'Gabriel' });
  assert.match(message.textContent, /preparando a ação da rodada/);
  state.boss.bossFlow.stage = 'players';
  state.hasDrawnThisTurn = false;
  context.syncTurnScopedFeedback({ isMyTurnRightNow: true, currentName: 'Gabriel' });
  assert.equal(message.textContent, 'Sua vez: compre do Monte ou do Lixo.');
});

test('erro real e plano obsoleto recuperam o turno de imediato; cancelamento legítimo não move cartas', async () => {
  const context = { console: { error() {} } };
  runInNewContext(extract('async function runBotTurnWithRecovery(', 'function shuffle('), context);
  for (const [code, expected] of [['UNEXPECTED', 1], ['BOT_PLAN_STALE', 1], ['BOT_TURN_CANCELLED', 0]]) {
    let recoveries = 0;
    const controller = {
      playTurn: async () => { throw Object.assign(new Error('teste'), { code }); },
      isCancellationError: error => error.code === 'BOT_TURN_CANCELLED',
    };
    await context.runBotTurnWithRecovery(controller, castleScenario(), 0, {}, {}, () => { recoveries++; });
    assert.equal(recoveries, expected);
  }
});

test('clique de pausa atravessa uma jogada pendente e só exige votos humanos', async () => {
  for (const withPartner of [false, true]) {
    const localActionGate = createActionGate();
    const state = castleScenario();
    state.hasDrawnThisTurn = true;
    state.players[0].name = 'Gabriel';
    state.players[1].name = withPartner ? 'Ana' : 'BOT Luana';
    let persisted = structuredClone(state);
    let release;
    const action = localActionGate.run(() => new Promise((resolve) => { release = resolve; }));
    const listeners = new Map(), button = {};
    const context = {
      state, myPlayerIndex: 0, localActionGate, db: {}, gameRef: {},
      window: { addEventListener: (event, fn) => listeners.set(event, fn) },
      document: { getElementById: () => button },
      isDominationFriendBusy: () => false, applyPauseVote,
      runTransaction: (_, callback) => callback({
        get: async () => ({ exists: () => true, data: () => ({ stateJson: JSON.stringify(persisted) }) }),
        update: (_, { stateJson }) => { persisted = JSON.parse(stateJson); },
      }),
    };
    runInNewContext(extract('// Suppress overlapping card gestures.', 'function renderPauseVote('), context);
    const intercepted = (pause) => {
      let stopped = false;
      listeners.get('click')({
        target: { closest: (selector) => selector === '#gameSection' || (pause && selector === '#pauseGameBtn') },
        preventDefault() { stopped = true; }, stopImmediatePropagation() {},
      });
      return stopped;
    };
    assert.equal(intercepted(false), true, 'a mesa continua protegida contra outra ação');
    assert.equal(intercepted(true), false);
    await button.onclick();
    assert.equal(pauseBlocksPlay(persisted), true);
    assert.equal(persisted.pause.paused, !withPartner);
    assert.equal(persisted.pauseControlRevision, 1);
    assert.equal(persisted.hasDrawnThisTurn, true);
    if (withPartner) {
      assert.equal(persisted.pause.request, 'pause');
      assert.equal(applyPauseVote(persisted, 1, 'yes'), true);
      assert.equal(persisted.pause.paused, true);
    }
    release();
    await action;
  }
});

test('snapshot confirmado mostra a pausa enquanto a jogada anterior ainda aguarda', async () => {
  const localActionGate = createActionGate();
  const state = { pauseControlRevision: 2 };
  const prioritySnapshot = { pauseControlRevision: 3, pause: { paused: true } };
  const shown = [];
  let release;
  const move = localActionGate.run(() => new Promise((resolve) => { release = resolve; }));
  const start = "  if (localActionGate.pending) {\n    if (samePriorityMatch";
  const block = extract(start, '  if (snapshotSequence !== gameSnapshotSequence');
  assert.ok(block.includes('renderPauseVote(prioritySnapshot)'));
  const applying = runInNewContext(`(async () => {${block}})()`, {
    state, prioritySnapshot, localActionGate, samePriorityMatch: true,
    currentPriorityRevision: true, currentPriorityFriend: true,
    renderPauseVote: (snapshot) => shown.push(snapshot),
  });
  assert.deepEqual(shown, [prioritySnapshot]);
  assert.equal(state.pauseControlRevision, 2, 'a ação anterior não herda a revisão da pausa');
  release();
  await move;
  await applying;
});
