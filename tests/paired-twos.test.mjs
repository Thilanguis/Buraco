import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMeldForUi, isWildcard, normalizePlayedMeld, optimizeMeld } from '../js/game/played-meld.js';
import { isValidBossSequence } from '../js/boss/boss-engine.js';

const cards = ranks => ranks.split(' ').map((rank,i)=>({id:'c'+i,rank,suit:'♠'}));
for (const ranks of ['4 5 6 7 8 9 10 2 2','2 4 5 6 7 8 9 10 2','2 2 10 9 8 7 6 5 4']) {
  test('2♠ natural e 2♠ como 3 em '+ranks,()=>{
    const meld=cards(ranks);
    const ids=meld.map(c=>c.id).sort();
    assert.ok(isValidBossSequence(meld));
    normalizePlayedMeld(meld);
    assert.deepEqual(meld.map(c=>c.rank), '2 2 4 5 6 7 8 9 10'.split(' '));
    assert.equal(isWildcard(meld[0]),false);
    assert.equal(isWildcard(meld[1]),true);
    assert.equal(classifyMeldForUi(meld).kind,'suja');
    assert.deepEqual(meld.map(c=>c.id).sort(),ids);
    const copy=JSON.parse(JSON.stringify(meld));
    optimizeMeld(copy);
    normalizePlayedMeld(copy);
    assert.deepEqual(copy,meld);
  });
}

test('Preserva a identidade do 2 coringa e desloca-o quando entra o 3',()=>{
  const meld=cards('4 5 6 7 8 9 10 2');
  normalizePlayedMeld(meld);
  const wildcard=meld.find(c=>isWildcard(c));
  meld.push({id:'natural',rank:'2',suit:'♠'});
  normalizePlayedMeld(meld);
  assert.equal(meld[1],wildcard);
  meld.push({id:'three',rank:'3',suit:'♠'});
  normalizePlayedMeld(meld);
  assert.equal(meld[0].id,'natural');
  assert.equal(meld[1].id,'three');
  assert.equal(meld.at(-1),wildcard);
  assert.equal(meld.filter(c=>isWildcard(c)).length,1);
});

test('Dois 2 não liberam outro coringa nem duas lacunas',()=>{
  for (const meld of [cards('2 2 4 6'), [...cards('2 2 4 5'),{id:'j',joker:true}]]) {
    assert.equal(isValidBossSequence(meld),false);
    optimizeMeld(meld);
    assert.equal(isValidBossSequence(meld),false);
  }
});
