import test from 'node:test';
import assert from 'node:assert/strict';
import {BossBuracoBot} from '../boss-bot.js';
import {planBossTurn,rankBossMoves,bossOrderFeasibility,simulateBossMove} from '../js/boss/boss-bot-strategy.js';
import {scenario,card} from './boss-cooperative-fixture.mjs';
const run=(id,ranks,suit='♣')=>ranks.map((r,i)=>card(`${id}:${i}`,r,suit));
const joker=id=>({id,rank:'JOKER',joker:true,suit:'★'});

function reflection(){
  const s=scenario({bossId:'nehelenia'});
  s.teams[0].melds=[[joker('table-wild'),...run('spade',['9','10'],'♠')],run('diamond',['8','9','10','J'],'♦'),run('club',['J','Q','K'])];
  s.players[0].hand=[card('low','5','♠'),card('seven','7','♠'),card('match','Q','♠'),card('ace','A','♠'),
    card('two','2','♦'),card('club8','8','♣'),card('heart3','3','♥'),...run('hearts',['6','7','8','9'],'♥'),
    card('heart8','8','♥'),card('heartQ','Q','♥'),card('heartK','K','♥'),card('heartK2','K','♥'),joker('reserve')];
  s.boss.currentIntent={id:'reflection',abilityId:'follow_reflection',announcedPhase:1,duration:'full_round',
    payload:{firstPlayerId:1,secondPlayerId:0,patternCount:1,firstPlayedCount:1,patternLocked:true,secondPlayedCount:0,failureMirrorPoints:12}};
  s.boss.playersActedThisRound=[1];return s;
}
test('Exact reflection survives a shortlist crowded with larger natural contributions',async()=>{
  const s=reflection(),large={meldIndex:null,cardIds:run('hearts',['6','7','8','9'],'♥').map(c=>c.id)};
  // Different root permutations all outscore the short move in the rough pass.
  const roots=[];for(let a=0;a<large.cardIds.length;a++)for(let b=0;b<large.cardIds.length;b++)if(a!==b)
    roots.push({meldIndex:null,cardIds:[large.cardIds[a],large.cardIds[b],...large.cardIds.filter((_,i)=>i!==a&&i!==b)]});
  roots.push({meldIndex:0,cardIds:['match']});
  const before=JSON.stringify(s),d=await planBossTurn(s,0,roots);
  assert.deepEqual(d.best.plan.flatMap(m=>m.cardIds),['match']);
  assert.equal(d.best.diagnostics.objective.resourceAfterAction,0);
  assert.equal(JSON.stringify(s),before);
});
test('Reflection quota follows the current actor, after JSON reload and undo-like restore',async()=>{
  const s=reflection(),roots=[{meldIndex:0,cardIds:['match']}];
  const a=await planBossTurn(s,0,roots,{maxNodes:0}),b=await planBossTurn(JSON.parse(JSON.stringify(s)),0,roots,{maxNodes:0});
  assert.deepEqual(a.alternatives,b.alternatives);
  s.boss.currentIntent.payload.patternCount=0;
  const changed=await planBossTurn(s,0,roots,{maxNodes:0});
  assert.ok(changed.alternatives[0].score<a.alternatives[0].score);
});
test('Own delayed mirror obligation is priced before the unknown partner turn',async()=>{
  const s=scenario({bossId:'nehelenia'});s.teams[0].melds=[run('base',['3','4','5'])];
  s.players[0].hand=[joker('feed'),card('keep','K','♦'),card('spare','Q','♥')];
  s.boss.dreamMirrorMarksMigrated=true;s.boss.dreamMirrorMarksByPlayer={0:3.8,1:0};s.boss.danger=3.8;
  s.boss.currentIntent={id:'own',abilityId:'mirror_prison',duration:'full_round',announcedPhase:3,
    payload:{rescuerPlayerId:0,trappedPlayerId:1,meldIndex:0,meldId:null,fed:false,failureMirrorPoints:12}};
  const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['feed'],objective:true}],{maxNodes:0});
  assert.ok(d.best);assert.deepEqual(d.best.diagnostics.deferredPartnerIds,[1]);
  assert.equal(d.best.diagnostics.objective.lossWithoutAction,false);
  assert.equal(s.boss.danger,3.8);assert.equal(s.boss.currentIntent.payload.fed,false);
});
test('Dominadora does not promise an impossible feed just because a Joker exists',()=>{
  const s=scenario({bossId:'dominadora'});s.boss.phase=3;
  s.teams[0].melds=[run('target',['6','7','8'])];s.players[0].hand=[joker('wild'),card('spare','10','♦')];
  const order={type:'feed_specific_meld',meldIndex:0},choice={type:'forced_choice',options:['chain','order'],announcedPhase:3,order};
  assert.equal(bossOrderFeasibility(s,0,order),.1);
  assert.equal(BossBuracoBot.chooseDominatrixPendingChoice(s,0,choice),'chain');
  s.players[0].hand.push(card('keep','K','♦'),card('reserve','A','♠'));
  assert.equal(bossOrderFeasibility(s,0,order),.9);
});
test('Feed and tier orders require actual legal effect, including a two-card bridge',()=>{
  const s=scenario({bossId:'dominadora'});s.teams[0].melds=[run('target',['3','4','5','6','7'])];
  s.players[0].hand=[card('eight','8','♣'),card('nine','9','♣'),card('keep','K','♦'),card('reserve','Q','♥')];
  assert.equal(bossOrderFeasibility(s,0,{type:'evolve_specific_meld',meldIndex:0}),.8);
  s.players[0].hand=s.players[0].hand.filter(c=>c.id!=='nine');
  assert.equal(bossOrderFeasibility(s,0,{type:'evolve_specific_meld',meldIndex:0}),.1);
  s.boss.effects.push({id:'test'});const before=JSON.stringify(s);
  bossOrderFeasibility(s,0,{type:'feed_specific_meld',meldIndex:0});assert.equal(JSON.stringify(s),before);
});
test('Clone branches isolate nested cards, historical events and ledgers completely',()=>{
  const s=reflection();s.boss.eventLog=[{actionId:'old',type:'test',nested:{list:[1,2]}}];
  const before=JSON.stringify(s),a=simulateBossMove(s,0,{meldIndex:0,cardIds:['match']}),b=simulateBossMove(s,0,{meldIndex:0,cardIds:['match']});
  a.boss.eventLog[0].nested.list.push(3);a.teams[0].melds[0][0].suit='changed';a.boss.stats.totalDamage++;
  assert.equal(JSON.stringify(s),before);assert.deepEqual(b.boss.eventLog[0].nested.list,[1,2]);
  assert.notEqual(b.teams[0].melds[0][0].suit,'changed');
});
test('Adaptive horizon keeps depth three and bounded work without caching a previous decision',async()=>{
  const s=reflection(),move={meldIndex:0,cardIds:['match']};
  const a=await planBossTurn(s,0,[move]);assert.equal(a.planning.depth,3);assert.ok(a.planning.nodes<=a.planning.maxNodes);
  s.players[0].hand=s.players[0].hand.filter(c=>c.id!=='match');
  assert.equal((await planBossTurn(s,0,[move])).best,null);
});
