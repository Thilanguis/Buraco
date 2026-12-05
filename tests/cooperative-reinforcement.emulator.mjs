import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { bossStateRevision, sameBossRevision } from '../js/game/boss-state-transaction.js';
import { pauseBlocksPlay } from '../js/game/match-control.js';
import { isBossMode, prepareCooperativeReinforcement, resolveCooperativeReinforcement } from '../js/boss/boss-engine.js';
import { card, scenario } from './boss-cooperative-fixture.mjs';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8879').split(':');
assert.ok(['127.0.0.1', 'localhost'].includes(host), 'Teste exclusivo do emulador local');
const require = createRequire(process.env.BURACO_FIRESTORE_TEST_PACKAGE || new URL('../.cache/buraco-audit-firestore/package.json', import.meta.url));
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, getDocFromServer, runTransaction, setDoc } = require('firebase/firestore');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const start = app.indexOf('async function commitState()');
const commitStateSource = app.slice(start, app.indexOf('window.bossSpecialOperationPending', start));
const environment = await initializeTestEnvironment({
  projectId: 'demo-buraco-audit',
  firestore: { host, port: Number(port), rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
});

try {
  const path = 'buracoGames/reinforcement-release';
  const state = scenario({ bossId:'dimitrescu', stock:13 });
  state.discard = Array.from({ length:21 }, (_, i) => card(`lixo:${i}`));
  state.matchStartedAt = 1000;
  state.players[0].name = 'Biel';
  state.players[0].isBot = false;
  state.deadChunksTaken = [2, 0];
  state.boss.bossFlow = { stage:'players' };
  state.teams[0].melds.push(['3','4','5','6','7','8','9'].map(rank => card(`m:${rank}`, rank, '♠')));
  state.discard.push(card('last-discard', '4', '♣'));
  const pending = prepareCooperativeReinforcement(state, 0, 'indirect');
  assert.ok(pending);
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), path), { stateJson:JSON.stringify(state), roomParticipantIds:['biel','ana'] });
  });
  const partner = doc(environment.authenticatedContext('ana').firestore(), path);
  const observed = JSON.parse((await getDocFromServer(partner)).data().stateJson);
  assert.equal(observed.boss.reinforcement.pending.id, pending.id);
  assert.equal(resolveCooperativeReinforcement(observed, { playerId:1, id:pending.id, choice:'reinforcement' }), null);

  const submit = async () => {
    const db = environment.authenticatedContext('biel').firestore();
    const proposal = structuredClone(state);
    assert.equal(resolveCooperativeReinforcement(proposal, { playerId:0, id:pending.id, choice:'reinforcement' }).event.count, 7);
    return runInNewContext(`${commitStateSource}\ncommitState();`, {
      state:proposal, window:{ gameSessionId:1 }, db, gameRef:doc(db, path),
      runTransaction: (database, action) => runTransaction(database, tx => action({
        get: ref => tx.get(ref), update: (ref, data) => tx.update(ref, { ...data }),
      })),
      pendingCommit:false, committing:false, structuredClone, sameBossRevision, bossStateRevision, pauseBlocksPlay, isBossMode,
      prepareMatchHistory:async () => () => {}, localUndoStack:[], renderAll() {}, showMessage() {}, confirmBossImmersionState() {}, console,
    });
  };

  assert.deepEqual((await Promise.all([submit(), submit()])).sort(), [false, true]);
  const stored = JSON.parse((await getDocFromServer(partner)).data().stateJson);
  assert.equal(stored.bossStateRevision, 1);
  assert.equal(stored.stock.length, 13);
  assert.equal(stored.discard.length, 15);
  assert.equal(stored.discard.at(-1).id, 'last-discard');
  assert.equal(stored.players[0].hand.some(card => card.id === 'last-discard'), false);
  assert.equal(stored.players[0].hand.length, 7);
  assert.equal(stored.boss.reinforcement.pending, undefined);
  console.log('PASS: commit real do jogo, duas abas do mesmo jogador e snapshot confirmado do parceiro.');
} finally {
  await environment.cleanup();
}
