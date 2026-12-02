import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { BuracoBot } from '../bot.js';
import { BossBuracoBot } from '../boss-bot.js';
import { planBossTurn,rankBossMoves,rankBossDiscardPickups,rankBossDiscards,projectBossTurnExit,
  simulateBossMove,selectBossRecoveryDiscardIndex,teamFutureValue,BOSS_LOOKAHEAD_BUDGET } from '../js/boss/boss-bot-strategy.js';
import { quoteBossDiscardPickup,classifyBossMeldKind,beginBossTurn,advanceBossTurn,selectNextBossIntent } from '../js/boss/boss-engine.js';
import { buildBossDebugScenario } from '../js/boss/boss-debug-scenarios.js';
import { createUndoTransaction,restoreUndoTransaction } from '../js/game/undo-transaction.js';
import { normalizePlayedMeld } from '../js/game/played-meld.js';
import { scenario,card,fixtureEngine } from './boss-cooperative-fixture.mjs';
const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const run=(prefix,rs,suit='♣')=>rs.map((r,i)=>card(`${prefix}:${i}`,r,suit));
BossBuracoBot.paceBetweenActions=async()=>{};
const bosses=['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu'];
function extension(bossId='nemesis',phase=1) {
  const s=scenario({bossId});s.boss.phase=phase;
  s.teams[0].melds=[run('table',ranks.slice(0,8))];
  s.players[0].hand=[card('nine','9','♣'),card('spare','Q','♦'),card('reserve','K','♥')];return s;
}
for(const bossId of bosses)for(const phase of [1,2,3])test(`${bossId} F${phase}: A–8 +9 is played before discard, without a blind second pass`,async()=>{
  const s=extension(bossId,phase),engine=fixtureEngine(s);
  await BossBuracoBot.processDiscard(0,1,engine);
  assert.ok(s.teams[0].melds[0].some(c=>c.id==='nine'));
  assert.notEqual(s.discard.at(-1)?.id,'nine');assert.equal(engine.metrics.moves,1);
});
test('Final evaluation preserves sole natural card required by an expensive discard order',async()=>{
  const s=extension('dominadora',3);s.boss.chainsByPlayer={0:3.68,1:4};
  s.boss.activeOrders=[{id:'order',sourceAbilityId:'iron_etiquette',type:'discard_suit',targetPlayerId:0,suit:'♣',
    status:'active',announcedPhase:3,eligibleCardIds:['nine']}];
  const e=fixtureEngine(s);await BossBuracoBot.processDiscard(0,1,e);
  assert.equal(e.metrics.moves,0);assert.equal(s.discard.at(-1).id,'nine');assert.notEqual(s.boss.result?.victory,false);
});
test('Natural milestones3/6/7/12/13 and completed clean sacrifices receive increasing protection',()=>{
  const sizes=[3,6,7,12,13],values=sizes.map(n=>teamFutureValue([run('r',ranks.slice(0,n))]));
  assert.ok(values.every((v,i)=>i===0||v>values[i-1]));
  const costs=[7,12,13].map(n=>{
    const s=scenario();s.teams[0].melds=[run('r',ranks.slice(0,n))];
    s.players[0].hand=[{id:'wild',rank:'JOKER',joker:true},card('keep'),card('spare','J','♥')];
    return rankBossMoves(s,0,[{meldIndex:0,cardIds:['wild']}])[0].diagnostics.sacrifice;
  });
  assert.ok(costs[0]>=650);assert.ok(costs[1]>costs[0]);assert.ok(costs[2]>costs[1]);
});
test('Compare two3-action Morto paths: one preserves the complete clean run, one dirties it',async()=>{
  const s=scenario();s.teams[0].melds=[run('clean',['3','4','5','6','7','8','9']),run('short',['3','4','5','6','7','8'],'♥')];
  s.players[0].hand=[{id:'wild',rank:'JOKER',joker:true},card('ten','10','♣'),card('nine','9','♥')];
  s.deadPiles=[run('SECRET_DEAD',ranks.slice(0,11),'♠'),[]];
  const preserve={meldIndex:0,cardIds:['ten'],followups:[{meldIndex:1,cardIds:['wild']},{meldIndex:1,cardIds:['nine']}]};
  const dirty={meldIndex:0,cardIds:['wild'],followups:[{meldIndex:0,cardIds:['ten']},{meldIndex:1,cardIds:['nine']}]};
  const before=JSON.stringify(s),decision=await planBossTurn(s,0,[dirty,preserve],{maxNodes:0});
  const clean=decision.alternatives.find(r=>r.plan[0].cardIds[0]==='ten'),bad=decision.alternatives.find(r=>r.plan[0].cardIds[0]==='wild');
  assert.equal(clean.diagnostics.deadCards,11);assert.equal(bad.diagnostics.deadCards,11);
  assert.ok(clean.score>bad.score);assert.equal(decision.best.move.cardIds[0],'ten');
  assert.equal(JSON.stringify(s),before);assert.ok(!JSON.stringify(decision).includes('SECRET_DEAD'));
});
test('Unknown Morto contents cannot change evaluation; exhausted Mortos do not award access',()=>{
  const a=extension();a.players[0].hand=[];a.deadPiles=[run('SECRET',ranks.slice(0,11)),[]];
  const b=structuredClone(a);b.deadPiles[0]=run('OTHER_SECRET',Array(11).fill('K'),'♦');
  // Canonical events are timestamped; freeze only the clock, not outcomes.
  const clock=Date.now;Date.now=()=>1000;
  try{assert.deepEqual(projectBossTurnExit(a,0),projectBossTurnExit(b,0));}
  finally{Date.now=clock;}
  assert.equal(projectBossTurnExit(a,0).deadCards,11);
  a.deadChunksTaken[0]=2;assert.equal(projectBossTurnExit(a,0).deadCards,0);
});
test('Legal final discard also gives access to Morto, not only going out directly',async()=>{
  const s=extension();s.players[0].hand=[card('nine','9','♣'),card('discard','K','♦')];
  s.deadPiles=[run('unseen',ranks.slice(0,11),'♠'),[]];
  const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['nine']}],{maxNodes:0});
  assert.equal(d.best.diagnostics.deadCards,11);assert.equal(d.best.diagnostics.plannedDiscardCardId,'discard');
  s.pickedDiscardCardId='discard';assert.equal(simulateBossMove(s,0,{meldIndex:0,cardIds:['nine']}),null);
});
for(const urgency of ['victory','deadline'])test(`Completed clean can be sacrificed for a canonical ${urgency}, not an absolute veto`,async()=>{
  const s=extension();s.players[0].hand=[{id:'wild',rank:'JOKER',joker:true},card('keep'),card('spare','Q','♥')];
  if(urgency==='victory')s.boss.hp=1;
  else{s.boss.danger=99;s.boss.starsPlayerId=0;selectNextBossIntent(s,{debug:true,forcedAbilityId:'stars_hunt'});}
  const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['wild']}],{maxNodes:0});assert.ok(d.best);
  assert.ok(d.best.diagnostics.sacrifice>=650);
  assert.equal(d.best.diagnostics.reason,urgency==='victory'?'canonical-victory':'canonical-deadline-rescue');
});
test('Without Morto or Reinforcement, safe final strike is proved canonically; unsafe emptying is rejected',async()=>{
  const s=extension();s.players[0].hand=[card('nine','9','♣')];s.deadChunksTaken[0]=2;
  s.boss.reinforcement={used:{0:{count:1,kind:'direct'}}};
  normalizePlayedMeld(s.teams[0].melds[0]);
  assert.equal(simulateBossMove(s,0,{meldIndex:0,cardIds:['nine']}),null);
  s.boss.hp=110;const next=simulateBossMove(s,0,{meldIndex:0,cardIds:['nine']});assert.ok(next);
  assert.equal(projectBossTurnExit(next,0).state.boss.result.victory,true);
  assert.ok((await planBossTurn(s,0,[{meldIndex:0,cardIds:['nine']}])).best);
});
test('Shared deadline remains unknown while the human has a turn, not inevitably failed',async()=>{
  const s=extension('banker',2);s.boss.danger=95;
  s.boss.currentIntent={id:'audit',abilityId:'suit_audit',duration:'full_round',announcedPhase:2,
    payload:{suit:'♥',required:3,progress:0,failureDelta:10}};
  const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['nine']}],{maxNodes:0});
  assert.deepEqual(d.best.diagnostics.deferredPartnerIds,[1]);assert.equal(d.best.diagnostics.objective.lossWithoutAction,false);
  s.boss.playersActedThisRound=[1];const last=await planBossTurn(s,0,[{meldIndex:0,cardIds:['nine']}],{maxNodes:0});
  assert.equal(last.alternatives[0].diagnostics.objective.lossAfterAction,true);
});
test('Bounded horizon really compares2–3 actions and never expands more than its budget',async()=>{
  const s=extension();s.players[0].hand=[card('nine','9','♣'),card('ten','10','♣'),card('jack','J','♣'),card('reserve','K','♦'),card('spare','Q','♥')];
  const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['nine']}],{maxNodes:8});
  assert.equal(d.best.plan.length,3);assert.ok(d.planning.nodes<=8);assert.equal(BOSS_LOOKAHEAD_BUDGET.depth,3);
  assert.deepEqual(d.best.plan.flatMap(m=>m.cardIds),['nine','ten','jack']);
});
test('Large Lixo projection plays useful received cards, never bypasses the top quote',()=>{
  const s=scenario();s.hasDrawnThisTurn=false;s.players[0].hand=[card('a','3','♣'),card('b','4','♣'),card('keep','K','♦')];
  s.discard=[...run('received',['6','7','8','9','10','J','Q','K'],'♣'),card('top','5','♣')];
  const result=rankBossDiscardPickups(s,0)[0];assert.ok(result.diagnostics.continuations?.length);
  const ids=result.intent.handIndexes.map(i=>s.players[0].hand[i].id);
  assert.equal(quoteBossDiscardPickup(s,0,{meldIndex:null,handCardIds:ids}).count,9);
  assert.ok(result.useful+result.isolated<10);assert.ok(result.score>0);
});
test('Devorador entry objectives are evaluated through the real motor',async()=>{
  const s=buildBossDebugScenario(null,{bossId:'nemesis',abilityId:'horde_invasion',phase:2,target:'zombie_devourer'}).state;
  s.teams[0].melds=[run('base',['4','5','6'])];s.players[0].hand=[...run('add',['7','8','9']),card('reserve','K','♦')];
  beginBossTurn(s,{first:true,now:1000,debug:true});
  for(let i=0;i<15&&s.boss.bossFlow.stage!=='players';i++)advanceBossTurn(s,s.boss.bossFlow.endsAt+1);
  const engine=fixtureEngine(s);await BossBuracoBot.processMelds(0,{},engine);
  assert.equal(s.boss.currentIntent.payload.devourerCardIds.length,3);
  assert.equal(s.boss.combatEntities.find(e=>e.id==='devourer').status,'repelled');
});
test('Hidden human/Monte/Morto identities never change the horizon or leak in alternatives',async()=>{
  const s=extension();s.players[0].hand.push(card('ten','10','♣'));
  const t=structuredClone(s);t.players[1].hand=t.players[1].hand.map(()=>card('SECRET_HUMAN','A'));
  t.stock=t.stock.map(()=>card('SECRET_STOCK','A'));t.deadPiles=[[card('SECRET_DEAD')]];s.deadPiles=[[card('old-dead')]];
  const moves=[{meldIndex:0,cardIds:['nine']}],a=await planBossTurn(s,0,moves),b=await planBossTurn(t,0,moves);
  assert.deepEqual(a.alternatives,b.alternatives);assert.ok(!JSON.stringify(b).includes('SECRET'));
});
test('Snapshot/reload/undo yield identical plans; planning cannot mutate game state',async()=>{
  const s=extension(),before=JSON.stringify(s),tx=createUndoTransaction(s,{}, {actionType:'test',actorPlayerId:0});
  const moves=[{meldIndex:0,cardIds:['nine']}],a=await planBossTurn(s,0,moves);
  assert.equal(JSON.stringify(s),before);
  for(const t of [JSON.parse(before),restoreUndoTransaction(tx).state])
    assert.deepEqual((await planBossTurn(t,0,moves)).alternatives,a.alternatives);
});
for(const event of ['snapshot','undo','abort'])test(`During horizon yield, ${event} cancels before executing a stale action`,async()=>{
  const s=extension();s.players[0].hand.push(...run('more',['10','J','Q','K']));
  const engine=fixtureEngine(s),controller=new AbortController();let actions=0,yields=0;
  engine.executeMeldExtend=engine.executeMeldNew=async()=>{actions++;return true;};
  const previous=BossBuracoBot.cooperativeYield;
  BossBuracoBot.cooperativeYield=async()=>{if(++yields===1){if(event==='abort')controller.abort();else if(event==='undo')s.turnNumber--;else s.boss.danger++;}BossBuracoBot.assertActive(engine,controller.signal);};
  try {await assert.rejects(BossBuracoBot.processMelds(0,{},engine,controller.signal),e=>e.name==='AbortError');assert.equal(actions,0);}
  finally {BossBuracoBot.cooperativeYield=previous;}
});
test('Recovery after planner failure preserves Joker, valuable2 and legal natural; mandatory top never discarded',()=>{
  const s={players:[{id:0,teamId:0,hand:[{id:'joker',rank:'JOKER',joker:true},card('two','2','♣'),card('use','9','♣'),card('plain','K','♦')]}],
    teams:[{id:0,melds:[run('table',ranks.slice(0,8))]}],boss:null,pickedDiscardCardId:null};
  assert.equal(s.players[0].hand[selectBossRecoveryDiscardIndex(s,0,()=>false)].id,'plain');
  s.pickedDiscardCardId='plain';assert.notEqual(selectBossRecoveryDiscardIndex(s,0,()=>false),3);
  assert.equal(selectBossRecoveryDiscardIndex(s,0,()=>true),-1);
});
test('O seletor real encaminha somente partidas contra chefes ao BOT cooperativo', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const source = app.match(/function botControllerForState\(gameState = state\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(source, 'seletor de BOT do app');
  const selectBot = runInNewContext(`${source}\nbotControllerForState`, { BossBuracoBot, BuracoBot });
  for (const mode of ['1x1', '2x2', '1x2', '1x3', '1x1_duploMorto', '1x1_dominacao']) {
    assert.equal(selectBot({ mode }), BuracoBot, mode);
  }
  for (const bossId of bosses) {
    assert.equal(selectBot(scenario({ bossId })), BossBuracoBot, bossId);
  }
});
