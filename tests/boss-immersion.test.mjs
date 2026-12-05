import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildBossDebugScenario, executeBossDebugScenarioVariant } from '../js/boss/boss-debug-scenarios.js';
import { advanceBossTurn, applyBossFinalStrike, applyBossMeldTransition, beginBossTurn,
  getBossAbilityPhases, queueDebugBossAbility, setBossDamageTarget } from '../js/boss/boss-engine.js';
import { listBossDefinitions } from '../js/boss/boss-registry.js';
import { getAudioBalance } from '../js/audio-balance.js';
import { createBattleEngine } from '../scripts/canastra-hp-battle.mjs';
import { bossDeathSound, bossImmersionPreviews, bossImmersionVictorySound, canastraHurtReaction, reactionForBossEvent } from '../js/boss/ui/boss-immersion-cues.js';
import { bossSubtitleDuration, createBossImmersionRenderQueue, createBossImmersionTracker, createBossReactionAudioQueue } from '../js/boss/ui/boss-reaction-presenter.js';

const definitions = listBossDefinitions();
function scenario(id) {
  const definition=definitions.find(boss=>boss.id===id);
  const ability=definition.abilities.find(entry=>getBossAbilityPhases(id,entry,{debug:true}).length);
  const {state}=buildBossDebugScenario(null,{bossId:id,abilityId:ability.id});
  state.matchStartedAt=5;
  state.boss.currentIntent=null;
  state.boss.bossFlow={stage:'players'};
  state.boss.pendingChoices=[];
  return state;
}

function damageCanastra(state,newKind,oldKind='simple',meldIndex=0) {
  const actor=state.players[0];
  actor.isBot=false;
  if (actor.name?.includes('BOT')) actor.name='Cooperador';
  return applyBossMeldTransition(state,{teamId:0,playerId:actor.id,meldIndex,oldKind,newKind,
    cardsAdded:[{id:`damage-${meldIndex}-${newKind}`,rank:'Q',suit:'♦'}]});
}

for (const {id} of definitions) test(id+' uses actual HP damage and incremental category for distinct hurt cues',()=>{
  for (const [oldKind,newKind,wanted] of [['simple','simple',null],['simple','suja',null],['simple','limpa',null],
    ['limpa','real','hurt-real'],['real','asas','hurt-asas']]) {
    const state=scenario(id);
    state.boss.hp=state.boss.maxHp;
    if (id==='dimitrescu') state.boss.bloodLinkProtection=0;
    const tracker=createBossImmersionTracker();tracker.observe(state);
    const event=damageCanastra(state,newKind,oldKind);
    assert.ok(event.appliedDamage>0,id);
    const cues=tracker.observe(state).cues.filter(cue=>cue.afterCanastra);
    assert.deepEqual(cues.map(cue=>cue.id),wanted?[wanted]:[]);
    assert.ok(cues.every(cue=>cue.audio.endsWith(wanted+'.mp3')));
    assert.deepEqual(tracker.observe(structuredClone(state)).cues,[]);
  }
  const fatal=scenario(id);
  fatal.boss.hp=1;
  if (id==='dimitrescu') fatal.boss.bloodLinkProtection=0;
  if (id==='matriarca_esmeralda') fatal.boss.bloom=0;
  const hit=damageCanastra(fatal,'asas');
  assert.equal(fatal.boss.hp,0);
  assert.equal(canastraHurtReaction(fatal.boss,hit),null);
});

test('the actual blood link, a targeted daughter/zombie and Matriarch rebirth suppress direct hurt cues',()=>{
  const lady=scenario('dimitrescu');
  const shielded=damageCanastra(lady,'real');
  assert.equal(shielded.appliedDamage,0);
  assert.ok(shielded.bloodLinkAbsorbed>0);
  assert.equal(canastraHurtReaction(lady.boss,shielded),null);
  assert.ok(setBossDamageTarget(lady,lady.players[0].id,'cassandra'));
  const daughter=damageCanastra(lady,'asas','simple',1);
  assert.equal(daughter.targetId,'cassandra');
  assert.equal(canastraHurtReaction(lady.boss,daughter),null);
  const nemesis=scenario('nemesis');
  const zombie=nemesis.boss.combatEntities[0];zombie.status='persistent';
  assert.ok(setBossDamageTarget(nemesis,nemesis.players[0].id,zombie.id));
  const zombieHit=damageCanastra(nemesis,'real');
  assert.equal(zombieHit.targetId,zombie.id);
  assert.equal(canastraHurtReaction(nemesis.boss,zombieHit),null);
  const matriarch=scenario('matriarca_esmeralda');
  Object.assign(matriarch.boss,{hp:1,bloom:5,danger:5,phase:3,rebirthUsed:false});
  const revived=damageCanastra(matriarch,'asas');
  assert.ok(revived.reborn);
  assert.equal(canastraHurtReaction(matriarch.boss,revived),null);
});

test('all published assets exist, are MP3, hash and gain match the manifest, and a local terminal effect exists for every boss',()=>{
  const {assets}=JSON.parse(readFileSync(new URL('../docs/manifesto-audio-imersao-chefes.json',import.meta.url)));
  const files=new Set(assets.map(entry=>entry.path));
  for(const {id} of definitions){
    assert.ok(files.has(bossDeathSound(id)));
    for(const cue of bossImmersionPreviews(id)) if(cue.audio) assert.ok(files.has(cue.audio));
    const win=bossImmersionVictorySound(id);
    if(win) assert.ok(files.has(win));
  }
  for(const entry of assets) {
    const bytes=readFileSync(new URL('../'+entry.path,import.meta.url));
    assert.ok(bytes[0]===0xff || bytes.subarray(0,3).toString()==='ID3');
    assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256);
    assert.ok(entry.peakDb+20*Math.log10(entry.gain)<=-2.99);
    assert.ok(entry.durationMs>200&&entry.durationMs<=3500);
    assert.equal(getAudioBalance(entry.path).gain,entry.gain);
  }
});

for (const {id} of definitions) test(id+' only presents a confirmed terminal match once, never on hydration',()=>{
  const state=scenario(id);
  const tracker=createBossImmersionTracker();tracker.observe(state);
  if(id==='dimitrescu')for(const entity of state.boss.combatEntities){entity.hp=0;entity.status='dead';}
  state.boss.hp=1;
  if(id==='matriarca_esmeralda')state.boss.bloom=0;
  applyBossFinalStrike(state,0,0);state.finished=!!state.boss.result;
  assert.equal(state.boss.result?.victory,true);
  assert.equal(tracker.ready(state),false);
  const before=structuredClone(state);tracker.observe(state);
  assert.deepEqual(state,before);
  assert.equal(tracker.ready(state),true);assert.equal(tracker.takeTerminal(state),true);
  tracker.observe(state);assert.equal(tracker.takeTerminal(state),false);
  const hydrated=createBossImmersionTracker();hydrated.observe(state);
  assert.equal(hydrated.takeTerminal(state),false);
});

for (const {id} of definitions) test(id+' finishes by canonical canastra damage before triggering the scene',async()=>{
  const state=scenario(id);
  const tracker=createBossImmersionTracker();tracker.observe(state);
  state.boss.hp=1;
  if(id==='dimitrescu')for(const entity of state.boss.combatEntities){entity.hp=0;entity.status='dead';}
  if(id==='matriarca_esmeralda')state.boss.bloom=0;
  const runtime=createBattleEngine(state,{newActionId:()=> 'terminal-canastra',commitState:async()=>true});
  const event=await runtime.processBossMeldChange(state.players[0],'simple','limpa',0,state.teams[0].melds[0],true);
  assert.equal(event.type,'bossDamage');assert.equal(state.boss.result?.reason,'boss_defeated');
  assert.equal(state.finished,true);assert.equal(tracker.ready(state),false);
  tracker.observe(state);assert.equal(tracker.takeTerminal(state),true);
});

test('real Matriarch rebirth remains non-terminal until the second fatal strike',()=>{
  const state=scenario('matriarca_esmeralda');
  const tracker=createBossImmersionTracker();tracker.observe(state);
  state.boss.phase=3;state.boss.hp=1;state.boss.bloom=1;state.boss.danger=1;state.boss.rebirthUsed=false;
  assert.equal(applyBossFinalStrike(state,0,0).reborn,true);
  assert.equal(tracker.observe(state).terminal,false);
  assert.equal(tracker.takeTerminal(state),false);
  state.boss.hp=1;
  applyBossFinalStrike(state,0,0);state.finished=true;tracker.observe(state);
  assert.equal(tracker.takeTerminal(state),true);
});

test('real payload fields distinguish missed objectives, locks, increases without error and fulfilled objectives',()=>{
  assert.equal(reactionForBossEvent({id:'banker'},{abilityId:'suit_audit',success:false,appliedDangerDelta:10}).id,'audit');
  assert.equal(reactionForBossEvent({id:'banker'},{abilityId:'suit_audit',success:true,appliedDangerDelta:10}),null);
  assert.equal(reactionForBossEvent({id:'banker'},{abilityId:'suit_audit',success:false,appliedDangerDelta:0}),null);
  assert.equal(reactionForBossEvent({id:'dominadora'},{type:'dominatrixOrder',status:'disobeyed',dominationApplied:8}).id,'punish');
  assert.equal(reactionForBossEvent({id:'dominadora'},{type:'dominatrixOrder',status:'obeyed',dominationApplied:8}),null);
  assert.equal(reactionForBossEvent({id:'matriarca_esmeralda'},{type:'natureThreat',status:'failed',bloomApplied:0,healApplied:2}),null);
  assert.equal(reactionForBossEvent({id:'dimitrescu'},{type:'bloodChange',actionId:'ferida_recurso',amount:5}),null);
  assert.equal(reactionForBossEvent({id:'nehelenia'},{type:'dreamMirror',actionId:'mirrored_meld_fake_progress_a',mirrorProgressDelta:5}),null);
  assert.equal(reactionForBossEvent({id:'nehelenia'},{type:'neheleniaAttendantRelease',attendant:'tiger'}).id,'release');
});

test('Nemesis tracks entering, repel at full HP, corpse, revival and a second kill without replay',()=>{
  const state=scenario('nemesis'), entity=state.boss.combatEntities[0];
  const tracker=createBossImmersionTracker(); tracker.observe(state);
  const sample=(cue,change)=>{
    Object.assign(entity,change); const result=tracker.observe(state);
    assert.equal(result.cues[0]?.id,cue);
    assert.deepEqual(tracker.observe(state).cues,[]);
  };
  sample('enter',{status:'entering',transitionEventId:'wave1:entering'});
  sample('repel',{status:'repelled',hp:entity.maxHp,transitionEventId:'wave1:repelled'});
  sample('enter',{status:'entering',transitionEventId:'wave2:entering'});
  sample(undefined,{status:'persistent',transitionEventId:'wave2:persistent'});
  sample('killed',{status:'corpse',hp:0,diedAt:'hit1'});
  sample('revive',{status:'persistent',hp:entity.maxHp,revivals:1,diedAt:null});
  sample('killed',{status:'dead',hp:0,diedAt:'hit2'});
  state.lastAction={type:'undoMove'};
  sample(undefined,{status:'persistent',hp:entity.maxHp});
  state.lastAction=null;
  sample(undefined,{status:'dead',hp:0,diedAt:'hit2'});
});

test('pressure and low HP require a live crossing, use the boss scale, and only announce once',()=>{
  const state=scenario('nehelenia');
  const tracker=createBossImmersionTracker();
  state.boss.danger=3.8;tracker.observe(state);
  state.boss.danger=4;
  assert.equal(tracker.observe(state).cues[0]?.id,'danger');
  state.boss.danger=2.5;
  assert.equal(tracker.observe(state).cues[0]?.id,'recovery');
  state.boss.danger=4.7;
  assert.deepEqual(tracker.observe(state).cues,[]);
  state.boss.hp=state.boss.maxHp/10;
  assert.equal(tracker.observe(state).cues[0]?.id,'low');
  assert.deepEqual(tracker.observe(state).cues,[]);
  const reload=createBossImmersionTracker();reload.observe(state);
  state.boss.hp-=1;
  assert.deepEqual(reload.observe(state).cues,[]);
});

const abilityCases=[
  ['banker','suit_audit',2,'failure','audit','intent'],
  ['dominadora','iron_etiquette',2,'failure','punish','player'],
  ['matriarca_esmeralda','living_seed',1,'failure','bloom','resource'],
  ['dimitrescu','crimson_brand',1,'failure','punish','resource'],
  ['nehelenia','mirror_prison',1,'success','prison_release','player'],
  ['nehelenia','hawk_watch',2,'success','watch_release','meld'],
  ['nemesis','infectious_tentacle',2,'failure','punish','resource'],
];
function activate(state, onStage=()=>{}) {
  beginBossTurn(state,{first:true,now:1000,debug:true});
  onStage();
  for (let step=0;step<15 && state.boss.bossFlow.stage!=='players';step++) {
    advanceBossTurn(state,state.boss.bossFlow.endsAt+1);
    onStage();
  }
}
for (const [bossId,abilityId,phase,variant,id,anchor] of abilityCases) test(bossId+' surfaces a cue from actual resolved '+abilityId,()=>{
  const {state}=buildBossDebugScenario(null,{bossId,abilityId,phase,variant});
  state.matchStartedAt=1;
  const tracker=createBossImmersionTracker();
  tracker.observe(state);
  activate(state);
  assert.equal(executeBossDebugScenarioVariant(state).executed,true);
  assert.ok(tracker.observe(state).cues.some(cue=>cue.id===id && cue.anchor===anchor && cue.level==='important'));
  assert.deepEqual(tracker.observe(JSON.parse(JSON.stringify(state))).cues,[]);
});

test('real Nemesis invasion, death and reanimation retain subordinate identity across two trackers, reconnect and undo',()=>{
  const start=variant=>buildBossDebugScenario(null,{bossId:'nemesis',abilityId:'horde_invasion',phase:3,
    variant,target:'zombie_grabber'}).state;
  const state=start('success');
  state.matchStartedAt=1;
  const clients=[createBossImmersionTracker(),createBossImmersionTracker()];
  const observe=()=>clients.map(client=>client.observe(structuredClone(state)).cues);
  assert.deepEqual(observe(),[[],[]]);
  activate(state,()=>{
    const [a,b]=observe();
    assert.deepEqual(a,b);
    for (const cue of a) if (cue.id==='enter') assert.equal(cue.entityId,'grabber');
  });
  assert.ok(executeBossDebugScenarioVariant(state).executed);
  for (const cues of observe()) assert.ok(cues.some(cue=>cue.id==='repel' && cue.entityId==='grabber' && cue.bossRecoil));
  assert.deepEqual(observe(),[[],[]]);

  const active=start('failure');
  active.matchStartedAt=2;
  activate(active);
  assert.ok(executeBossDebugScenarioVariant(active).executed);
  for (const client of clients) client.observe(active);
  active.boss.bossFlow={stage:'players'};
  active.currentPlayer=0;
  assert.ok(setBossDamageTarget(active,0,'grabber'));
  const before=structuredClone(active);
  applyBossMeldTransition(active,{teamId:0,playerId:0,meldIndex:0,oldKind:'simples',newKind:'limpa',
    cardsAdded:[{id:'lethal-test-card',rank:'A',suit:'♥'}],actionId:'actual-zombie-hit'});
  assert.equal(active.boss.combatEntities.find(entity=>entity.id==='grabber').status,'corpse');
  for (const client of clients) assert.ok(client.observe(active).cues.some(cue=>cue.id==='killed' && cue.entityId==='grabber'));
  const reconnect=createBossImmersionTracker();
  assert.deepEqual(reconnect.observe(active).cues,[]);
  before.lastAction={type:'undoMove'};
  for (const client of [...clients,reconnect]) {
    assert.deepEqual(client.observe(before).cues,[]);
    assert.deepEqual(client.observe(active).cues,[]);
  }
  active.boss.bossFlow=null;
  active.boss.currentIntent=null;
  assert.ok(queueDebugBossAbility(active,'viral_reanimation',{target:'grabber'}));
  let revived;
  activate(active,()=>{revived ||= clients[0].observe(active).cues.find(cue=>cue.id==='revive');});
  assert.equal(revived?.entityId,'grabber');
});

test('a daughter death comes from damage in the motor and remains separate from Lady terminal defeat',()=>{
  const state=scenario('dimitrescu');
  const tracker=createBossImmersionTracker();tracker.observe(state);
  assert.ok(setBossDamageTarget(state,0,'cassandra'));
  state.boss.combatEntities.find(entity=>entity.id==='cassandra').hp=1;
  applyBossMeldTransition(state,{teamId:0,playerId:0,meldIndex:0,oldKind:'simples',newKind:'simples',
    cardsAdded:[{id:'daughter-hit',rank:'A',suit:'♦'}],actionId:'daughter-hit'});
  const death=state.boss.eventLog.find(event=>event.type==='daughterDeath');
  assert.equal(death?.targetId,'cassandra');
  const batch=tracker.observe(state);
  assert.ok(batch.critical);
  assert.ok(batch.cues.some(cue=>cue.id==='daughter' && cue.entityId==='cassandra' && !cue.audio));
  assert.equal(tracker.takeTerminal(state),false);
});

test('confirmation queues visual effects until a rendered frame, groups them and invalidates stale matches',()=>{
  let callback,match='first';
  const presented=[];
  const queue=createBossImmersionRenderQueue({requestFrame:fn=>{callback=fn;return 1;},cancelFrame:()=>{callback=null;},
    currentMatch:()=>match,present:item=>presented.push(item)});
  queue.enqueue({match,cues:['entry']});
  assert.equal(callback,undefined);
  queue.painted();
  queue.enqueue({match,cues:['penalty']});
  queue.painted();
  assert.equal(presented.length,0);
  callback();
  assert.deepEqual(presented[0].cues,['entry','penalty']);
  queue.enqueue({match,cues:['stale']});queue.painted();
  match='second';callback();assert.equal(presented.length,1);
  queue.enqueue({match,cues:['undone']});queue.painted();queue.cancel();
  assert.equal(callback,null);
  assert.equal(bossSubtitleDuration('Zumbi abatido'),2000);
  assert.equal(bossSubtitleDuration('frase muito extensa '.repeat(10)),4000);
});

test('audio waits for the protected voice, prioritizes critical cues, groups and expires old context',()=>{
  let time=0;
  const heard=[], settled=[];
  const lane=createBossReactionAudioQueue({now:()=>time,playSound:(path,signal,options)=>heard.push({path,signal,...options})});
  try {
    lane.enqueue({path:'daughter',priority:120,voice:true,protected:true});
    lane.enqueue({path:'penalty',priority:50,group:1,onSettled:reason=>settled.push(reason)});
    lane.enqueue({path:'penalty',priority:50,group:1,onSettled:reason=>settled.push(reason)});
    lane.enqueue({path:'expired',priority:60,maxWait:100,onSettled:reason=>settled.push(reason)});
    lane.enqueue({path:'zombie',priority:70});
    assert.deepEqual(heard.map(job=>job.path),['daughter']);
    assert.equal(heard[0].signal.aborted,false);
    time=150;heard[0].onFinish();
    heard[1].onFinish();heard[2].onFinish();
    assert.deepEqual(heard.map(job=>job.path),['daughter','zombie','penalty']);
    assert.deepEqual(settled,['expired','finished','finished']);
    lane.enqueue({path:'final-voice',priority:120,voice:true,protected:true});
    lane.enqueue({path:'stale-penalty',priority:50,onSettled:reason=>settled.push(reason)});
    lane.cancel({keepPlayingProtected:true});
    assert.equal(heard.at(-1).signal.aborted,false);
    lane.cancel({voicesOnly:true});
    assert.equal(heard.at(-1).signal.aborted,true);
    assert.equal(settled.at(-1),'cancelled');
  } finally {lane.cancel();}
});
