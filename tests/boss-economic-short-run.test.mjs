import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { card, scenario } from './boss-cooperative-fixture.mjs';
import { inspectBossBotDecision } from '../js/boss/boss-bot-strategy.js';

const replays = JSON.parse(readFileSync(new URL('./fixtures/boss-economic-short-run-replays.json', import.meta.url)));

for (const { boss, seed, turn, state, meldIndex, count, damage } of replays) {
  test(`${boss} ${seed}/${turn}: o crédito de Suja é confirmado e restrito ao Banqueiro`, () => {
    const { stockScore, pickups } = inspectBossBotDecision(state, state.currentPlayer);
    if (boss === 'dominadora') {
      assert.ok(pickups.every(row => row.diagnostics.economicCredit === 0));
      assert.ok(pickups.every(row => row.score < stockScore), 'a estratégia C mantém a compra do Monte');
      return;
    }
    const best = pickups[0];
    assert.equal(best.intent.meldIndex, meldIndex);
    assert.equal(best.quote.allowed, true);
    assert.equal(best.quote.count, count);
    assert.equal(best.diagnostics.objective.weightedEnemyHealthDelta, damage);
    assert.ok(best.score > stockScore);
    assert.ok(best.diagnostics.economicCredit > 0);
    assert.ok(best.diagnostics.economicCredit < best.diagnostics.shortSacrifice);
    assert.deepEqual(best.diagnostics.continuations, [{ meldIndex, cardIds: ['deck_68', 'deck_13'] }]);

    const remasked = structuredClone(state);
    remasked.stock = remasked.stock.map((_, index) => card(`stock:${index}`, '2', '♣'));
    remasked.deadPiles = remasked.deadPiles.map((pile, seat) =>
      pile.map((_, index) => card(`morto:${seat}:${index}`, 'A', '♣')));
    const partner = remasked.players[1 - state.currentPlayer];
    partner.hand = partner.hand.map((_, index) => card(`partner:${index}`, '7', '♣'));
    assert.deepEqual(inspectBossBotDecision(remasked, state.currentPlayer), { stockScore, pickups, holdScore: 0, moves: [] });
  });
}

for (const bossId of ['banker', 'dominadora']) {
  test(`${bossId}: só antecipar o Morto preserva um jogo natural de três cartas`, () => {
    const state = scenario({ bossId, stock: 50 });
    state.players[0].hand = [{ id: 'joker', rank: 'JOKER', joker: true }];
    state.teams[0].melds = [['4', '5', '6'].map(rank => card(rank, rank, '♣'))];
    state.deadPiles[0] = Array.from({ length: 11 }, (_, index) => card(`morto:${index}`));
    const move = { meldIndex: 0, cardIds: ['joker'] };
    const [option] = inspectBossBotDecision(state, 0, [move]).moves;
    assert.ok(option.diagnostics.shortSacrifice > 0);
    assert.equal(option.diagnostics.economicCredit, 0);
    assert.ok(option.score < 0);
  });
}
