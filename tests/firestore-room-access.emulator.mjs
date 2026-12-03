import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { roomMatchDocument } from '../js/account-profile.js';
import { applyPauseVote } from '../js/game/match-control.js';
import { sameBossRevision, bossStateRevision } from '../js/game/boss-state-transaction.js';
import { createBossState, prepareCooperativeReinforcement, resolveCooperativeReinforcement } from '../js/boss/boss-engine.js';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8879').split(':');
assert.ok(['127.0.0.1', 'localhost'].includes(host), 'Teste exclusivo do emulador local');
const require = createRequire(new URL('../.cache/buraco-audit-firestore/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, getDocFromServer, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction } = require('firebase/firestore');

const environment = await initializeTestEnvironment({
  projectId: 'demo-buraco-audit',
  firestore: { host, port: Number(port), rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
});
try {
  const hostDb = environment.authenticatedContext('biel').firestore();
  const partnerDb = environment.authenticatedContext('ana').firestore();
  const guestDb = environment.authenticatedContext('rui').firestore();
  const hostRoom = doc(hostDb, 'buracoGames/audit-room');
  const guestRoom = doc(guestDb, hostRoom.path);
  const partnerRoom = doc(partnerDb, hostRoom.path);
  const lobby = { mode: '1x1', seatAccountIds: ['biel', '', '', ''] };
  await assertSucceeds(setDoc(hostRoom, { lobby }));
  await assertSucceeds(getDoc(guestRoom));
  await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), hostRoom.path)));
  await assertFails(updateDoc(guestRoom, { lobby: { ...lobby, seatAccountIds: ['rui', '', '', ''] } }));
  const joined = { ...lobby, seatAccountIds: ['biel', 'ana', '', ''] };
  await assertSucceeds(updateDoc(partnerRoom, { lobby: joined }));
  const match = { matchStartedAt: 1000, players: [{ accountUid: 'biel' }, { accountUid: 'ana' }] };
  await assertFails(setDoc(guestRoom, roomMatchDocument(match, 'rui', { lobby: joined })));
  const active = roomMatchDocument(match, 'biel', { lobby: joined });
  await assertFails(setDoc(hostRoom, { ...active, roomParticipantIds: ['biel'] }));
  await assertSucceeds(setDoc(hostRoom, active));
  await assertFails(updateDoc(guestRoom, { stateJson: '{}' }));
  const pauseRoom = doc(hostDb, 'buracoGames/audit-pause-room');
  const partnerPauseRoom = doc(partnerDb, pauseRoom.path);
  const pauseMatch = {
    ...match, mode: 'boss_dimitrescu', currentPlayer: 1, hasDrawnThisTurn: true,
    boss: { bossFlow: { stage: 'ability', endsAt: 5000 } },
    players: [
      { id: 0, name: 'Biel', accountUid: 'biel' },
      { id: 1, name: 'Ana', accountUid: 'ana' },
    ],
  };
  await assertFails(setDoc(pauseRoom, { lobby: joined }));
  // The lobby owners themselves claim their seats through the normal path.
  await setDoc(pauseRoom, { lobby });
  await updateDoc(partnerPauseRoom, { lobby: joined });
  await setDoc(pauseRoom, roomMatchDocument(pauseMatch, 'biel', { lobby: joined }));
  const vote = (db, room, id, action, time) => runTransaction(db, async (tx) => {
    const next = JSON.parse((await tx.get(room)).data().stateJson);
    assert.equal(applyPauseVote(next, id, action, time), true);
    tx.update(room, { stateJson: JSON.stringify(next) });
  });
  await vote(hostDb, pauseRoom, 0, 'request', 1000);
  assert.equal(JSON.parse((await getDocFromServer(partnerPauseRoom)).data().stateJson).pause.request, 'pause');
  await vote(partnerDb, partnerPauseRoom, 1, 'yes', 1200);
  assert.equal(JSON.parse((await getDocFromServer(pauseRoom)).data().stateJson).pause.paused, true);
  await vote(partnerDb, partnerPauseRoom, 1, 'request', 3500);
  await vote(hostDb, pauseRoom, 0, 'yes', 4000);
  const reloaded = JSON.parse((await getDocFromServer(partnerPauseRoom)).data().stateJson);
  assert.equal(reloaded.pause.paused, false);
  assert.equal(reloaded.currentPlayer, 1);
  assert.equal(reloaded.hasDrawnThisTurn, true);
  assert.equal(reloaded.pauseControlRevision, 4);
  assert.equal(reloaded.boss.bossFlow.endsAt, 8000);
  const reinforcementMatch = {
    mode: 'boss_dimitrescu', matchStartedAt: 1000, currentPlayer: 0, turnNumber: 4, hasDrawnThisTurn: true,
    deadChunksTaken: [2, 0], deadPiles: [[], []],
    discard: Array.from({ length:21 }, (_, i) => ({ id:'discard_' + i, rank:'Q', suit:'♥' })),
    stock: [{ id:'stock_0', rank:'A', suit:'♣' }],
    players: [{ id: 0, name: 'Biel', accountUid: 'biel', teamId: 0, hand: [] },
      { id: 1, name: 'Ana', accountUid: 'ana', teamId: 0, hand: [] }],
    teams: [{ id: 0, melds: [['3', '4', '5', '6', '7', '8', '9'].map(rank => ({ id: 'meld_' + rank, rank, suit: '♠' }))] }],
    boss: createBossState('dimitrescu', 73),
  };
  reinforcementMatch.boss.bossFlow = { stage: 'players' };
  const pending = prepareCooperativeReinforcement(reinforcementMatch, 0, 'direct');
  assert.ok(pending);
  await updateDoc(pauseRoom, { stateJson: JSON.stringify(reinforcementMatch) });
  const partnerSnapshot = JSON.parse((await getDocFromServer(partnerPauseRoom)).data().stateJson);
  assert.equal(partnerSnapshot.boss.reinforcement.pending.id, pending.id);
  assert.equal(resolveCooperativeReinforcement(partnerSnapshot, { playerId: 1, id: pending.id, choice: 'reinforcement' }), null);
  const duplicateHostDb = environment.authenticatedContext('biel').firestore();
  const choose = async db => {
    const room = doc(db, pauseRoom.path);
    const proposal = JSON.parse(JSON.stringify(reinforcementMatch));
    const outcome = resolveCooperativeReinforcement(proposal, { playerId: 0, id: pending.id, choice: 'reinforcement' });
    assert.equal(outcome.event.count, 7);
    return runTransaction(db, async tx => {
      const latest = JSON.parse((await tx.get(room)).data().stateJson);
      if (!sameBossRevision(latest, proposal)) return false;
      tx.update(room, { stateJson: JSON.stringify({ ...proposal, bossStateRevision: bossStateRevision(latest) + 1 }) });
      return true;
    });
  };
  assert.deepEqual((await Promise.all([choose(hostDb), choose(duplicateHostDb)])).sort(), [false, true]);
  const confirmed = JSON.parse((await getDocFromServer(partnerPauseRoom)).data().stateJson);
  assert.equal(confirmed.stock.length, 1);
  assert.equal(confirmed.discard.length, 14);
  assert.equal(confirmed.players[0].hand.length, 7);
  assert.equal(confirmed.boss.reinforcement.used[0].count, 7);
  assert.equal(confirmed.boss.reinforcement.pending, undefined);
  await assertFails(deleteDoc(guestRoom));
  await assertFails(updateDoc(hostRoom, { roomParticipantIds: ['biel', 'ana', 'rui'] }));
  await assertFails(updateDoc(hostRoom, { matchParticipantIds: ['biel', 'rui'] }));
  const summary = { gameId: hostRoom.id, matchId: 'audit-result', participantIds: ['biel', 'ana'] };
  const result = writeBatch(partnerDb);
  result.update(partnerRoom, { stateJson: JSON.stringify({ ...match, finished: true }), historySummary: summary, matchParticipantIds: summary.participantIds });
  result.set(doc(partnerDb, 'userProfiles/biel/matches/audit-result'), summary);
  result.set(doc(partnerDb, 'userProfiles/ana/matches/audit-result'), summary);
  await assertSucceeds(result.commit());
  await assertSucceeds(setDoc(hostRoom, roomMatchDocument({ ...match, matchStartedAt: 2000 }, 'biel', active)));
  await assertSucceeds(deleteDoc(partnerRoom));
  await assertFails(setDoc(hostRoom, { stateJson: '{}', createdAt: 1000 }));
  await assertSucceeds(setDoc(hostRoom, roomMatchDocument({ ...match, players: [] }, 'biel')));
  await assertFails(updateDoc(guestRoom, { stateJson: '{}' }));
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'buracoGames/legacy-audit-room'), { stateJson: '{}', createdAt: 50 });
  });
  const legacy = doc(hostDb, 'buracoGames/legacy-audit-room');
  await assertSucceeds(updateDoc(legacy, { stateJson: '{"turn":2}' }));
  await assertSucceeds(setDoc(legacy, roomMatchDocument(match, 'biel', { stateJson: '{"turn":2}' })));
  await assertFails(updateDoc(doc(guestDb, legacy.path), { stateJson: '{}' }));
  console.log('PASS: convite, pausa, Reforço concorrente entre clientes, histórico atômico, revanche e compatibilidade legada.');
} finally {
  await environment.cleanup();
}
