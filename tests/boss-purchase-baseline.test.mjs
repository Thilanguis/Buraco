import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{rankBossDiscardPickups,simulateBossMove}from'../js/boss/boss-bot-strategy.js';import{BossBuracoBot}from'../boss-bot.js';import{fixtureEngine}from'./boss-cooperative-fixture.mjs';
import{purchaseConsequence}from'./buraco-strategy-oracle.mjs';import{classifyBossMeldKind}from'../js/boss/boss-engine.js';
const cases=JSON.parse(readFileSync(new URL('../docs/metrics/buraco-strategy-cases.json',import.meta.url))).rows.filter(r=>r.source.costlyPurchase);
for(const c of cases)test(`Real ${c.state.boss.id}/${c.source.seed}/${c.source.turn}: no final strike before mandatory purchase`,()=>{
 const s=structuredClone(c.state),i=s.currentPlayer,p=s.players[i];assert.equal(p.hand.length,1);assert.equal(s.hasDrawnThisTurn,false);
 const before=JSON.stringify(s),rows=rankBossDiscardPickups(s,i);
 assert.ok(rows.length);assert.ok(rows.every(r=>r.diagnostics.objective.lossWithoutAction===false));
 const choice=BossBuracoBot.evaluateDiscard(s,p.hand,s.teams[p.teamId],fixtureEngine(s),{});
 if(c.source.seed===403311){
  assert.ok(choice);const picked=rows.find(r=>JSON.stringify(r.intent)===JSON.stringify(choice));
  assert.ok(picked.diagnostics.resourceRunway.stockDrawWouldExhaust);
  const known=new Set([...p.hand,...s.discard].map(c=>c.id));let next=purchaseConsequence(s,i,choice).state;
  for(const move of picked.diagnostics.continuations){assert.ok(move.cardIds.every(id=>known.has(id)));next=simulateBossMove(next,i,move);assert.ok(next);}
  assert.ok(next.teams[p.teamId].melds.some(m=>classifyBossMeldKind(m)==='asas'));
  assert.ok(next.teams[p.teamId].melds.some(m=>classifyBossMeldKind(m)==='limpa'));
  assert.equal(s.boss.hp-next.boss.hp,1090);
  const hidden=structuredClone(s);hidden.stock=hidden.stock.map((_,j)=>({id:'SECRET'+j,rank:'JOKER',joker:true}));
  assert.deepEqual(BossBuracoBot.evaluateDiscard(hidden,hidden.players[i].hand,hidden.teams[p.teamId],fixtureEngine(hidden),{}),choice);
 }else assert.equal(choice,false);
 assert.equal(JSON.stringify(s),before);
});
