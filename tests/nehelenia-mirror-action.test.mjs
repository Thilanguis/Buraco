import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { canBossPerformCommonAction, getBossCardBlockFeedback, isValidBossSequence, resolveNeheleniaMirroredMeldChoice } from '../js/boss/boss-engine.js';
import { createActionGate } from '../js/game/match-control.js';
import { createUndoTransaction, restoreUndoTransaction } from '../js/game/undo-transaction.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const replay = JSON.parse(readFileSync(new URL('../docs/metrics/boss-validation-mirrored-meld-repro.json', import.meta.url), 'utf8')).state;
const mirror = app.slice(app.indexOf('async function resolveNeheleniaMirrorVisualChoice'), app.indexOf('function applyBossMeldUiSurface'));
const discard = app.slice(app.indexOf('async function discardSelectedCard()'), app.indexOf('function computeTeamMeldScore'));

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function setup() {
  const state = structuredClone(replay);
  state.pickedDiscardCardId = null;
  const index = state.currentPlayer;
  const player = state.players[index];
  const { payload } = state.boss.currentIntent;
  const selected = player.hand.findIndex(card => card.id === 'deck_18');
  assert.ok(selected >= 0);
  const fakeSlot = payload.realSlot === 'left' ? 'right' : 'left';
  const nextCardId = player.hand[selected + 1].id;
  const localActionGate = createActionGate();
  const confirmation = deferred();
  const firstFlight = deferred();
  const flightStarted = deferred();
  const commits = [], flights = [], messages = [];
  const ctx = {
    state, localActionGate, myPlayerIndex: index,
    selectedHandIndexes: new Set([selected]), selectedMeldTarget: null,
    ignoreOwnActionId: null, localUndoStack: [], committing: false,
    window: { gameSessionId: 1, matchMedia: () => ({ matches: false }) },
    ensureMyTurn: () => ctx.state.currentPlayer === index && canBossPerformCommonAction(ctx.state),
    currentPlayer: () => ctx.state.players[ctx.state.currentPlayer],
    showMessage: message => messages.push(message),
    restoreUndoTransaction,
    restoreUndoUiState: ui => {
      ctx.selectedHandIndexes.clear();
      ui.indexes.forEach(value => ctx.selectedHandIndexes.add(value));
    },
    saveStateForUndo: () => ctx.localUndoStack.push(createUndoTransaction(ctx.state, { indexes: [...ctx.selectedHandIndexes] })),
    cardElById: () => ({ style: {} }), getRect: element => element,
    flyRectToRect: (card, from, to, face) => {
      flights.push({ id: card.id, from, to, face });
      flightStarted.resolve();
      return firstFlight.promise;
    },
    impactAtRect() {}, playSfxClone() {}, BOSS_SFX: {}, audioCtx: null,
    document: { querySelector: () => null, getElementById: () => ({ left: 300 }) },
    getBossCardBlockFeedback, ensureCardId() {},
    stockIsExhausted: () => false, notifyBossCardDiscarded: () => [],
    passTurn: () => { ctx.state.currentPlayer = 1 - index; },
    packCard: card => ({ id: card.id }), renderAll() {}, renderHand() {},
    commitState: () => {
      const type = ctx.state.lastAction.type;
      commits.push(type);
      return type === 'neheleniaMirrorTrap' ? confirmation.promise : Promise.resolve(true);
    },
    resolveNeheleniaMirroredMeldChoice, isValidSequenceMeld: isValidBossSequence,
    newActionId: () => `action-${commits.length}`,
  };
  vm.createContext(ctx);
  vm.runInContext(mirror + discard, ctx);
  const choose = (element = { left: 100 }) => ctx.resolveNeheleniaMirrorVisualChoice(fakeSlot, player.teamId, payload.meldIndex, element);
  return { ctx, choose, commits, flights, messages, confirmation, firstFlight, flightStarted, nextCardId, selected };
}

test('Reflexo falso confirma uma vez antes do voo e solta o gate sem deixar outra carta selecionada', async () => {
  const { ctx, choose, commits, flights, messages, confirmation, firstFlight, flightStarted, nextCardId } = setup();
  const action = choose();
  assert.ok(ctx.localActionGate.pending);
  assert.equal(ctx.selectedHandIndexes.size, 0);
  assert.equal(ctx.state.stock[0].id, 'deck_18');
  await choose();
  await ctx.discardSelectedCard();
  assert.deepEqual(commits, ['neheleniaMirrorTrap']);
  assert.deepEqual(flights, []);
  confirmation.resolve(true);
  await flightStarted.promise;
  assert.equal(ctx.localActionGate.pending, null);
  await ctx.discardSelectedCard();
  assert.ok(messages.includes('Selecione 1 carta.'));
  assert.notEqual(ctx.state.discard.at(-1).id, nextCardId);
  await choose();
  assert.deepEqual(commits, ['neheleniaMirrorTrap']);

  const p = ctx.state.players[ctx.myPlayerIndex];
  ctx.selectedHandIndexes.add(p.hand.findIndex(card => card.id === nextCardId));
  await ctx.discardSelectedCard();
  assert.equal(ctx.state.discard.at(-1).id, nextCardId);
  firstFlight.resolve();
  await action;
  assert.deepEqual(commits, ['neheleniaMirrorTrap', 'discard']);
  assert.equal(ctx.state.lastAction.type, 'discard');
  assert.equal(flights.length, 1, 'o voo antigo não continua após uma ação nova');
});

test('Escolha rejeitada na gravação restaura a carta e mantém o reflexo disponível, sem voar', async () => {
  const { ctx, choose, commits, flights, messages, confirmation, selected } = setup();
  const action = choose();
  confirmation.resolve(false);
  await action;
  assert.deepEqual(commits, ['neheleniaMirrorTrap']);
  assert.equal(ctx.state.players[ctx.myPlayerIndex].hand[selected].id, 'deck_18');
  assert.equal(ctx.state.boss.currentIntent.payload.resolved, false);
  assert.deepEqual([...ctx.selectedHandIndexes], [selected]);
  assert.equal(ctx.localUndoStack.length, 0);
  assert.equal(flights.length, 0);
  assert.match(messages.at(-1), /Não foi possível confirmar/);
});

test('Após a confirmação, o estilhaço é apenas visual e o voo chega ao Monte', async () => {
  const { ctx, choose, commits, flights, confirmation, firstFlight, flightStarted } = setup();
  const shatter = deferred();
  const nodes = new Set();
  const copy = {
    style: {}, classList: { add() {} }, setAttribute() {},
    getAnimations: () => [{ animationName: 'neheleniaChoiceShatter', finished: shatter.promise }],
    remove: () => nodes.delete(copy),
  };
  ctx.document.body = { appendChild: node => nodes.add(node) };
  const action = choose({ left: 100, width: 80, height: 105, cloneNode: () => copy });
  confirmation.resolve(true);
  await flightStarted.promise;
  firstFlight.resolve();
  await action;
  assert.deepEqual(commits, ['neheleniaMirrorTrap']);
  assert.deepEqual(flights.map(flight => flight.face), ['front', 'back']);
  assert.equal(copy.inert, true);
  assert.equal(copy.style.pointerEvents, 'none');
  assert.equal(nodes.size, 1);
  shatter.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(nodes.size, 0);
});
