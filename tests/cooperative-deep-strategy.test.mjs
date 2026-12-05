import test from'node:test';import assert from'node:assert/strict';
import{scenario,card}from'./boss-cooperative-fixture.mjs';
import{fixtureEngine}from'./boss-cooperative-fixture.mjs';import{BossBuracoBot}from'../boss-bot.js';import{readFileSync}from'node:fs';
import{activateBossSpecial,getBossSpecialUseStatus}from'../js/boss/boss-engine.js';
import{bossSupplementalMoves,bossFinalNaturalMoves,planBossTurn,knownNaturalDevelopment,inspectCooperativeSpecial,auditCooperativeDecision,rankBossDiscards}from'../js/boss/boss-bot-strategy.js';
const run=(p,rs,suit='♣')=>rs.map((r,i)=>card(p+i,r,suit)),ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'];
test('Existing boards cannot consume the reserved new-sequence checks',()=>{
 const s=scenario();s.teams[0].melds=[];for(let copy=0;copy<2;copy++)for(const suit of ['♠','♥','♦','♣'])for(const block of [['3','4','5'],['6','7','8'],['9','10','J']])s.teams[0].melds.push(run(`${copy}${suit}${block[0]}`,block,suit));
 s.players[0].hand=[...run('c',['Q','K','A']),...run('h',['Q','K','A'],'♥')];
 assert.ok(bossSupplementalMoves(s,0).some(m=>m.meldIndex==null));
});
test('Opt-in diagnostic search compares six known contributions without searching a Morto',async()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,8))];s.players[0].hand=[...run('next',ranks.slice(8)),card('keep'),card('reserve','Q','♥')];
 const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['next0']}],{depth:6,maxNodes:24,extendedSearch:true});
 assert.equal(d.best.plan.length,6);assert.ok(d.planning.nodes<=24);assert.equal(d.best.plan.flatMap(m=>m.cardIds).length,6);
});
test('Future upgrade uses known ranks once and ignores unseen identities',()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,12))];s.players[0].hand=[card('king','K','♣'),card('ace','A','♣'),card('keep'),card('spare','J','♥')];
 const v=knownNaturalDevelopment(s,0);assert.ok(v>0);
 const t=structuredClone(s);t.stock=t.stock.map(()=>card('SECRET','A','♣'));t.players[1].hand=[card('HIDDEN','K','♣')];assert.equal(knownNaturalDevelopment(t,0),v);
 t.players[0].hand=t.players[0].hand.filter(c=>!['king','ace'].includes(c.id));assert.equal(knownNaturalDevelopment(t,0),0);
});
test('Persistent dead reflection is not valued as a usable Joker',()=>{
 const s=scenario({bossId:'nehelenia'});s.players[0].hand=[{id:'dead',rank:'JOKER',joker:true},card('connected','4','♣'),card('neighbor','5','♣')];
 s.boss.effects.push({id:'nehelenia_fish_dead_card',playerId:0,cardId:'dead'});
 assert.equal(rankBossDiscards(s,0)[0].cardId,'dead');
});
for(const bossId of ['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu'])test(`Special ${bossId}: canonical human-only requirement is not bypassed`,()=>{
 const s=scenario({bossId});s.boss.cooperativeSpecial.points=100;s.discard=run('pile',['3','4','5','6','7']);
 const actor=s.players[0], partner=s.players[1];
 actor.isBot=true;actor.name='BOT de teste';partner.isBot=false;partner.name='Pessoa de teste';
 const before=JSON.stringify(s);
 const d=inspectCooperativeSpecial(s,0);
 assert.equal(d.automaticAllowed,false);assert.equal(d.choices.length,2);
 assert.equal(JSON.stringify(s),before);
 for(const {recipientId,allowed} of d.choices){
  assert.equal(allowed,false);
  const simulation=structuredClone(s);
  assert.equal(activateBossSpecial(simulation,{actorId:actor.id,recipientId}),null);
  assert.equal(simulation.boss.cooperativeSpecial.points,100);
  assert.deepEqual(simulation.discard,s.discard);
 }
 assert.equal(getBossSpecialUseStatus(structuredClone(s),{actorId:partner.id,recipientId:partner.id}).allowed,true);
 assert.equal(getBossSpecialUseStatus(structuredClone(s),{actorId:partner.id,recipientId:actor.id}).allowed,false);
});
test('Bounded auditor distinguishes missed positive extension from illegal action',async()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,8))];s.players[0].hand=[card('nine','9','♣'),card('keep'),card('spare','J','♥')];
 assert.equal((await auditCooperativeDecision(s,0)).classification,'planning-opportunity');
 assert.equal((await auditCooperativeDecision(s,0,{plan:[{meldIndex:0,cardIds:['absent']}],diagnostics:{}})).classification,'legality');
});
test('Real Nehelenia 403001 turn40: auditor exposes a legal dirty-game extension, without forcing retained cards',async()=>{
 const cases=JSON.parse(readFileSync(new URL('../docs/metrics/cooperative-deep-audit-examples.json',import.meta.url)));
 const found=cases.find(r=>r.boss==='nehelenia'&&r.seed===403001&&r.turn===40);assert.ok(found);
 const s=structuredClone(found.state),i=s.currentPlayer,before=JSON.stringify(s),audit=await auditCooperativeDecision(s,i);
 assert.ok(audit.bestEvaluated.plan.some(m=>m.meldIndex===7&&m.cardIds.includes('deck_17')));
 assert.notEqual(rankBossDiscards(s,i)[0].cardId,'deck_17');
 assert.ok(!bossFinalNaturalMoves(s,i).some(m=>m.cardIds.includes('deck_17')));
 assert.equal(JSON.stringify(s),before);
});
test('Final safety net rescues an otherwise discarded natural into a dirty game',async()=>{
 const s=scenario();s.teams[0].melds=[[card('b3','3','♣'),card('b4','4','♣'),{id:'wild',joker:true,rank:'JOKER'}]];
 s.players[0].hand=[card('five','5','♣')];s.deadPiles=[[card('dead1'),card('dead2')],[]];
 assert.equal(rankBossDiscards(s,0)[0].cardId,'five');
 assert.ok(bossFinalNaturalMoves(s,0).some(m=>m.cardIds.includes('five')));
 const e=fixtureEngine(s),old=BossBuracoBot.paceBetweenActions;BossBuracoBot.paceBetweenActions=async()=>{};
 try{await BossBuracoBot.evaluateFinalBossExtensions(0,e);}finally{BossBuracoBot.paceBetweenActions=old;}
 assert.ok(s.teams[0].melds[0].some(c=>c.id==='five'));
});
test('Live planner does not enable the experimentally regressive extended search',async()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,8))];s.players[0].hand=[...run('next',ranks.slice(8)),card('keep'),card('reserve','Q','♥')];
 const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['next0']}]);
 assert.equal(d.planning.extensionNodes,0);assert.equal(d.planning.extensionBudget,0);assert.ok(d.best.plan.length<=3);
});
test('Turn plan includes the canonical marked-card discard, not an invented failed deadline',async()=>{
 const s=scenario({bossId:'nehelenia'});s.teams[0].melds=[run('base',ranks.slice(0,8))];
 s.players[0].hand=[card('nine','9','♣'),{id:'marked',rank:'JOKER',joker:true},card('keep'),card('reserve','J','♥')];
 s.boss.currentIntent={id:'fish',abilityId:'fish_marked_card',duration:'target_turn',announcedPhase:1,payload:{targetPlayerId:0,cardId:'marked'}};
 const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['nine']}],{maxNodes:0});
 assert.ok(d.best);assert.equal(d.best.diagnostics.plannedDiscardCardId,'marked');
});
test('Real 403301: avoid deliberately killing marked 5♥ even though the historical match later won',()=>{
 const s=JSON.parse(readFileSync(new URL('./fixtures/cooperative-fish-mark-403301.json',import.meta.url))),i=s.currentPlayer,before=JSON.stringify(s);
 assert.equal(s.boss.currentIntent.payload.cardId,'deck_43');
 const choices=rankBossDiscards(s,i),chosen=choices[0],previous=choices.find(c=>c.cardId==='deck_4');
 assert.equal(chosen.cardId,'deck_43');assert.equal(chosen.diagnostics.deadCardsAfter,0);
 assert.equal(previous.diagnostics.deadCardsAfter,1);assert.equal(JSON.stringify(s),before);
});
