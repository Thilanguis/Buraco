import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildBossDebugScenario, executeBossDebugScenarioVariant } from '../js/boss/boss-debug-scenarios.js';
import { applyBossFinalStrike } from '../js/boss/boss-engine.js';
import { createUndoTransaction, restoreUndoTransaction } from '../js/game/undo-transaction.js';

const address=process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8879';
const [host,port]=address.split(':');
assert.ok(['127.0.0.1','localhost'].includes(host));
const require=createRequire(new URL('../.cache/buraco-audit-firestore/package.json',import.meta.url));
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,updateDoc,onSnapshot,runTransaction,disableNetwork,enableNetwork}=require('firebase/firestore');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const environment=await initializeTestEnvironment({projectId:'demo-buraco-immersion',firestore:{host,port:Number(port),
  rules:await readFile('firestore.rules','utf8')}});
const browser=await chromium.launch({channel:'msedge',headless:true});
const app=await readFile('app.js','utf8');
const markup=await readFile('index.html','utf8');
const slice=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const preferences=markup.match(/<label for="bossVoiceVolume"[\s\S]*?<input id="bossVoiceVolume"[^>]*>/)[0];
const path='buracoGames/immersion-local';

async function mount(page) {
  await page.route('http://localhost/**',route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(pathname==='/') return route.fulfill({contentType:'text/html',body:`<body>${preferences}<section id="bossHud"><div class="boss-portrait">Chefe</div><div class="boss-intent">Objetivo</div></section></body>`});
    return route.fulfill({path:resolve('.','.'+pathname)});
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({type:'module',content:`
    import {createBossImmersionTracker,createBossImmersionRenderQueue,createBossReactionPresenter,isConfirmedBossSnapshot} from '/js/boss/ui/boss-reaction-presenter.js';
    import {buildBossFinalPresentation} from '/js/boss/boss-presentation.js';
    import {playSfxClone,setSfxCloneLevel,clampMediaVolume,isSystemMuted} from '/js/audio.js';
    let state,bossImmersionMatch=null,bossImmersionLastPaint=null,resultPresented=false;
    const timings=[],scenes=[],confirmations=[],samples=[],bossImmersionSources=new Map(),bossImmersionWithdrawals=new Map();
    const bossImmersionConfirmedRebirths=new Set();
    const bossImmersionTracker=createBossImmersionTracker();
    const audioUnlocked=true,audioCtx=null;
    const tableAmbientAudio={paused:false,volume:.2}, tableAmbientTheme='local', tableAmbientEnabled=true;
    const dominationAudioHasPriority=()=>false, getSafeAmbientVolume=()=>bossVoiceDucking ? .112 : .2;
    const fadeTableAmbientTo=volume=>{tableAmbientAudio.volume=volume;};
    ${slice('let bossVoiceDucking =', 'const bossImmersionKey =')}
    ${slice('function playBossImmersionSound(', '\nconst bossImmersionOptions=')}
    ${slice('function setBossVoiceDucking(', '\nfunction dominationAudioHasPriority(')}
    const bossImmersionKey=s=>String(s?.matchStartedAt);
    const bossImmersionPaintKey=s=>String(s?.bossStateRevision);
    const bossImmersion=createBossReactionPresenter({document,
      getAnchors:()=>[document.querySelector('#bossHud .boss-intent')],
      playSound:(file,signal,options={})=>playBossImmersionSound(file,signal,{...options,onStart:()=>{
        timings.push({file,time:performance.now()});options.onStart?.();
      }})});
    const bossImmersionQueue=createBossImmersionRenderQueue({
      requestFrame:fn=>requestAnimationFrame(fn),cancelFrame:id=>cancelAnimationFrame(id),currentMatch:()=>bossImmersionKey(state),
      present:({bossId,cues,match,round})=>{
        samples.push(...cues.map(cue=>({id:cue.id,time:performance.now()})));
        bossImmersion.reactions(bossId,cues,{match,round});
      }});
    ${slice('function primeBossImmersion(', '\nfunction syncBossResourceSounds(')}
    function renderAll() {
      primeBossImmersion(state);
      if(state.finished && !resultPresented && bossImmersionTracker.ready(state)) {
        resultPresented=true;
        if(bossImmersionTracker.takeTerminal(state) && bossImmersion.showResult(state.boss.id,true,
          buildBossFinalPresentation(state),{match:bossImmersionKey(state),onFinish:()=>scenes.push('done')})) scenes.push('started');
      }
      bossImmersionLastPaint=bossImmersionPaintKey(state);
      bossImmersionQueue.painted();
    }
    window.client={receive(incoming,metadata){
      confirmations.push({revision:incoming.bossStateRevision,...metadata});
      if(incoming.bossStateRevision<state?.bossStateRevision && !state?.optimistic) return;
      state={...incoming,optimistic:metadata.hasPendingWrites};
      if(isConfirmedBossSnapshot({metadata})) confirmBossImmersionState(state);
      renderAll();
    },disconnect:()=>{bossImmersionQueue.cancel();bossImmersion.disconnect();},
    voice:()=>bossImmersion.legacySound('assets/sfx/what-have-you-done-to-my-daughter.mp3',{voice:true}),
    effect:()=>bossImmersion.legacySound('assets/sfx/boss-effects/banker/audit.mp3'),
    state:()=>({samples,timings,scenes,confirmations,volume:tableAmbientAudio.volume,revision:state?.bossStateRevision})};
  `});
  await page.waitForFunction(()=>window.client);
}

const contexts=[];
const unsubscribes=[];
try {
  const a=environment.authenticatedContext('audit-a').firestore();
  const b=environment.authenticatedContext('audit-b').firestore();
  const {state:initial}=buildBossDebugScenario(null,{bossId:'banker',abilityId:'suit_audit',phase:2,variant:'failure'});
  Object.assign(initial,{matchStartedAt:1000,bossStateRevision:0});
  await environment.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),path),{roomParticipantIds:['audit-a','audit-b'],stateJson:JSON.stringify(initial)});
  });
  for(let i=0;i<2;i++) contexts.push(await browser.newContext());
  const [pageA,pageB]=await Promise.all(contexts.map(ctx=>ctx.newPage()));
  await Promise.all([mount(pageA),mount(pageB)]);
  const connect=(db,page,latency)=>{
    let delivery=Promise.resolve();
    const errors=[];
    const unsubscribe=onSnapshot(doc(db,path),{includeMetadataChanges:true},snap=>{
      if(!snap.exists()) return;
      const data=JSON.parse(snap.data().stateJson), metadata={hasPendingWrites:snap.metadata.hasPendingWrites,fromCache:snap.metadata.fromCache};
      delivery=delivery.then(async()=>{if(latency)await delay(latency);await page.evaluate(([s,m])=>client.receive(s,m),[data,metadata]);}).catch(error=>errors.push(error));
    },error=>errors.push(error));
    unsubscribes.push(unsubscribe);
    return {unsubscribe,errors};
  };
  const hostClient=connect(a,pageA,0), partner=connect(b,pageB,130);
  const serverRevision=(page,revision)=>page.waitForFunction(value=>client.state().confirmations.some(row=>row.revision===value&&!row.fromCache&&!row.hasPendingWrites),revision);
  await Promise.all([serverRevision(pageA,0),serverRevision(pageB,0)]);
  const penalty=structuredClone(initial);
  assert.ok(executeBossDebugScenarioVariant(penalty).executed);
  penalty.bossStateRevision=1;
  await assertFails(updateDoc(doc(a,path),{stateJson:JSON.stringify(penalty),roomParticipantIds:['audit-a']}));
  await pageA.waitForFunction(()=>client.state().confirmations.some(row=>row.revision===1&&row.hasPendingWrites));
  assert.equal(await pageA.evaluate(()=>client.state().samples.length),0);
  assert.equal(await pageB.evaluate(()=>client.state().samples.length),0);
  const commit=next=>runTransaction(a,async transaction=>{
    const ref=doc(a,path), previous=JSON.parse((await transaction.get(ref)).data().stateJson);
    if(previous.bossStateRevision!==next.bossStateRevision-1) return false;
    transaction.update(ref,{stateJson:JSON.stringify(next)});return true;
  });
  assert.equal(await commit(penalty),true);
  for(const page of [pageA,pageB]) {
    await page.waitForFunction(()=>client.state().timings.some(item=>item.file.endsWith('/audit.mp3')));
    const result=await page.evaluate(()=>client.state());
    assert.equal(result.samples.filter(cue=>cue.id==='audit').length,1);
    assert.ok(result.timings[0].time-result.samples[0].time < 1000);
    await page.evaluate(value=>client.receive(value,{}),penalty);
  }
  assert.equal(await commit(penalty),false);
  assert.equal(await pageA.evaluate(()=>client.state().samples.length),1);
  await disableNetwork(b);
  await pageB.evaluate(()=>client.disconnect());

  const restored=restoreUndoTransaction(createUndoTransaction(initial)).state;
  Object.assign(restored,{bossStateRevision:2,lastAction:{id:'undo-2',type:'undoMove',playerId:0}});
  assert.equal(await commit(restored),true);
  await serverRevision(pageA,2);
  assert.equal(await pageA.locator('.boss-immersion-reaction').count(),0);
  await enableNetwork(b);
  await serverRevision(pageB,2);
  assert.equal(await pageB.evaluate(()=>client.state().samples.length),1);

  await pageA.evaluate(()=>client.voice());
  await pageA.waitForFunction(()=>client.state().volume<.2);
  await pageA.locator('#bossVoiceVolume').fill('0');
  await pageA.waitForFunction(()=>client.state().volume===.2);
  await pageA.evaluate(()=>{client.voice();client.effect();});
  await pageA.waitForFunction(()=>client.state().timings.filter(item=>item.file.endsWith('/audit.mp3')).length===2);
  assert.equal(await pageA.evaluate(()=>client.state().timings.filter(item=>item.file.includes('daughter')).length),1);
  assert.equal(await pageB.locator('#bossVoiceVolume').inputValue(),'100');
  const terminal=structuredClone(restored);
  terminal.bossStateRevision=3;terminal.lastAction=null;terminal.boss.currentIntent=null;
  terminal.boss.hp=1;applyBossFinalStrike(terminal,0,0);terminal.finished=terminal.boss.result.victory;
  assert.equal(await commit(terminal),true);
  for(const page of [pageA,pageB]) {
    await page.locator('.boss-immersion-cinematic[data-outcome="fall"]').waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>client.state().scenes),['started','done']);
  }
  partner.unsubscribe();
  await pageB.unrouteAll();
  await mount(pageB);
  const reloaded=connect(b,pageB,0);
  await serverRevision(pageB,3);
  assert.deepEqual(await pageB.evaluate(()=>client.state().scenes),[]);
  hostClient.unsubscribe();
  await pageA.unrouteAll();
  await mount(pageA);
  assert.equal(await pageA.locator('#bossVoiceVolume').inputValue(),'0');
  assert.deepEqual([...hostClient.errors,...partner.errors,...reloaded.errors],[]);
  console.log('PASS: dois clientes independentes, rejeição real, retry CAS, atraso, duplicação, reconexão, undo, terminal e áudio no emulador.');
} finally {
  unsubscribes.forEach(unsubscribe=>unsubscribe());
  await Promise.all(contexts.map(context=>context.close()));
  await browser.close();
  await environment.cleanup();
}
