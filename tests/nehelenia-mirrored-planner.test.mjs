import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{planBossTurn,planBossMirrorChoice}from'../js/boss/boss-bot-strategy.js';
import{canBossUseMeld,isBossCardBlocked,resolveNeheleniaMirroredMeldChoice,validateBossMeldPlay}from'../js/boss/boss-engine.js';
import{BossBuracoBot}from'../boss-bot.js';import{fixtureEngine}from'./boss-cooperative-fixture.mjs';
import{createUndoTransaction,restoreUndoTransaction}from'../js/game/undo-transaction.js';
const original=JSON.parse(readFileSync(new URL('../docs/metrics/boss-validation-mirrored-meld-repro.json',import.meta.url))).state;
function state(){return structuredClone(original);}
test('Recorded 401001 turn42 now plans choice before legal contribution without mutating state',async()=>{
 const s=state(),before=JSON.stringify(s),i=s.currentPlayer,d=await planBossTurn(s,i,[]);
 assert.ok(d.best);assert.equal(d.best.move.meldIndex,s.boss.currentIntent.payload.meldIndex);
 assert.deepEqual(d.best.diagnostics.outcomes.map(o=>o.real),[true,false]);assert.equal(JSON.stringify(s),before);
});
for(const real of [true,false])test(`Canonical ${real?'true':'false'} choice is executed once, with canonical consequences`,async()=>{
 const s=state(),i=s.currentPlayer,d=planBossMirrorChoice(s,i),move=d.best.move,p=s.players[i],id=move.cardIds[0];
 s.boss.currentIntent.payload.realSlot=real?move.mirrorChoice:move.mirrorChoice==='left'?'right':'left';
 const e=fixtureEngine(s),base=e.executeMeldExtend;let calls=0;
 e.executeMeldExtend=async(index,m,ids)=>{if(s.boss.currentIntent?.payload?.resolved||m!==s.boss.currentIntent?.payload?.meldIndex)return base(index,m,ids);calls++;const slot=((Number(s.turnNumber)||0)+(Number(s.boss.actionSequence)||0)+String(p.hand[ids[0]].id).length)%2?'right':'left';
  const choice=resolveNeheleniaMirroredMeldChoice(s,p.id,slot,p.hand[ids[0]].id);assert.ok(choice.allowed);
  if(!choice.real)return true;assert.ok(validateBossMeldPlay(s,p.id,[p.hand[ids[0]]]).allowed);return base(index,m,ids);};
 const pause=BossBuracoBot.paceBetweenActions;BossBuracoBot.paceBetweenActions=async()=>{};
 try{await BossBuracoBot.processMelds(i,{},e);}finally{BossBuracoBot.paceBetweenActions=pause;}
 assert.ok(calls>=1);assert.ok(!p.hand.some(c=>c.id===id));
 if(real)assert.ok(s.teams[p.teamId].melds[move.meldIndex].some(c=>c.id===id));
 else{assert.equal(calls,1);assert.equal(s.stock[0].id,id);assert.ok(s.boss.effects.some(e=>e.id==='nehelenia_disoriented'));assert.ok(s.boss.currentIntent.payload.failed);}
});
test('No legal card and simultaneous disorientation cannot be bypassed',()=>{
 const s=state(),i=s.currentPlayer;s.players[i].hand=[{id:'no',rank:'K',suit:'x'},{id:'spare',rank:'Q',suit:'x'}];assert.equal(planBossMirrorChoice(s,i).best,null);
 const t=state();t.boss.effects.push({id:'nehelenia_disoriented',playerId:t.players[i].id,expiresAfterTurn:true});assert.equal(planBossMirrorChoice(t,i).best,null);
});
test('Hidden real slot and unknown card identities do not affect choice; reload restores same plan',()=>{
 const a=state(),b=state(),i=a.currentPlayer;a.boss.currentIntent.payload.realSlot='left';b.boss.currentIntent.payload.realSlot='right';
 b.players[1-i].hand=b.players[1-i].hand.map((_,j)=>({id:'SECRET'+j,rank:'A',suit:'♣'}));b.stock=b.stock.map((_,j)=>({id:'SECRETSTOCK'+j,rank:'A',suit:'♣'}));
 assert.deepEqual(planBossMirrorChoice(a,i),planBossMirrorChoice(b,i));assert.deepEqual(planBossMirrorChoice(a,i),planBossMirrorChoice(JSON.parse(JSON.stringify(a)),i));
});
for(const change of ['undo','abort'])test(`Pending choice ${change} cancels before execution`,async()=>{
 const s=state(),i=s.currentPlayer,e=fixtureEngine(s),control=new AbortController();let calls=0;
 e.executeMeldExtend=async()=>{calls++;};const old=BossBuracoBot.cooperativeYield;
 BossBuracoBot.cooperativeYield=async()=>{if(change==='abort')control.abort();else s.turnNumber--;};
 try{await assert.rejects(BossBuracoBot.processMelds(i,{},e,control.signal),{name:'AbortError'});assert.equal(calls,0);}finally{BossBuracoBot.cooperativeYield=old;}
});
test('Actual undo restores pending choice and the sacrificed physical card',()=>{
 const s=state(),i=s.currentPlayer,tx=createUndoTransaction(s,{}, {actionType:'mirror',actorPlayerId:s.players[i].id});
 const d=planBossMirrorChoice(s,i),move=d.best.move;s.boss.currentIntent.payload.realSlot=move.mirrorChoice==='left'?'right':'left';
 resolveNeheleniaMirroredMeldChoice(s,s.players[i].id,move.mirrorChoice,move.cardIds[0]);
 const restored=restoreUndoTransaction(tx).state;
 assert.ok(restored.players[i].hand.some(c=>c.id===move.cardIds[0]));assert.deepEqual(planBossMirrorChoice(restored,i),planBossMirrorChoice(state(),i));
});
test('Simultaneous physical-card locks remain authoritative in both hypotheses',()=>{
 const s=state(),i=s.currentPlayer;
 for(const c of s.players[i].hand)s.boss.effects.push({id:'nehelenia_fish_dead_card',playerId:s.players[i].id,cardId:c.id});
 assert.equal(planBossMirrorChoice(s,i).best,null);
});

for (const type of ['nehelenia_fish_dead_card', 'nehelenia_illusion_lock', 'nehelenia_meld_lock']) {
 test(`O resolvedor rejeita ${type} nos dois reflexos sem mover carta ou cobrar penalidade`, () => {
  for (const real of [true, false]) {
   const s = state(), i = s.currentPlayer, p = s.players[i];
   const { payload } = s.boss.currentIntent;
   const id = planBossMirrorChoice(s, i).best.move.cardIds[0];
   s.boss.effects.push({ id: type, playerId: p.id, cardId: id, teamId: p.teamId, meldIndex: payload.meldIndex, meldId: payload.meldId });
   if (type === 'nehelenia_meld_lock') assert.equal(canBossUseMeld(s, p.id, payload.meldIndex), false);
   else assert.equal(isBossCardBlocked(s, p.id, id, 'play'), true);
   const hand = structuredClone(p.hand), stock = structuredClone(s.stock), danger = s.boss.danger;
   const slot = real ? payload.realSlot : payload.realSlot === 'left' ? 'right' : 'left';
   assert.equal(resolveNeheleniaMirroredMeldChoice(s, p.id, slot, id).allowed, false);
   assert.deepEqual(p.hand, hand);
   assert.deepEqual(s.stock, stock);
   assert.equal(s.boss.danger, danger);
   assert.equal(s.boss.currentIntent.payload.resolved, false);
   assert.notEqual(s.boss.currentIntent.payload.realChosen, true);
  }
 });
}

test('O Jogo Espelhado conserva um descarte se o reflexo estiver errado', () => {
 const s = state(), i = s.currentPlayer, p = s.players[i];
 const id = planBossMirrorChoice(s, i).best.move.cardIds[0];
 p.hand = p.hand.filter(c => c.id === id);
 const slot = s.boss.currentIntent.payload.realSlot === 'left' ? 'right' : 'left';
 assert.equal(resolveNeheleniaMirroredMeldChoice(s, p.id, slot, id).allowed, false);
 assert.deepEqual(p.hand.map(c => c.id), [id]);
});
