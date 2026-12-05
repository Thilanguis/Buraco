import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const root=resolve('.'),app=fs.readFileSync('app.js','utf8');
const start=app.indexOf('function bossArtSpotlightModel('),end=app.indexOf('function renderBossDaughterStrip(',start);
assert.ok(start>=0&&end>start);
const source=app.slice(start,end);
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const evidence=resolve('.cache/previa-fase/aplicado');fs.mkdirSync(evidence,{recursive:true});
try{
for(const [width,height] of [[1435,900],[1920,1080],[390,844],[320,568],[844,390]]){
 const page=await browser.newPage({viewport:{width,height}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://localhost/**',async route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/styles/boss-mode.css"></head><body style="margin:0;background:#18241d"><script type="module">import {getBossDefinition} from "/js/boss/boss-registry.js";import {createBossReactionAudioQueue} from "/js/boss/ui/boss-reaction-presenter.js";let state,bossArtSpotlightTimer,bossArtSpotlightKey;let audioUnlocked=true,muted=false,reduced=false;const bossImmersionKey=s=>s?.matchStartedAt+":"+s?.boss?.id;const getBossPhaseName=s=>getBossDefinition(s.boss.id).phaseNames[s.boss.phase];const bossImmersionReducedMotion=()=>reduced;const isSystemMuted=()=>muted;const trace=[];const queue=createBossReactionAudioQueue({playSound(path,signal,options){const a=new Audio(path);a.volume=.2;trace.push({path,kind:"play"});a.addEventListener("playing",()=>{trace.push({path,kind:"playing"});options.onStart?.()},{once:true,signal});a.addEventListener("ended",()=>options.onFinish?.(),{once:true,signal});signal.addEventListener("abort",()=>a.pause(),{once:true});a.play().catch(()=>options.onFinish?.())}});const bossImmersion={legacySound:(path,opts)=>queue.enqueue({path, ...opts})};'+source+'\nwindow.demo={start(id,phase,opts={}){reduced=!!opts.reduced;muted=!!opts.muted;state={matchStartedAt:opts.match||id, boss:{id,phase,phaseTransitionId:"phase_"+phase,bossFlow:{id:"flow_"+phase,stage:"phase",endsAt:Date.now()+3000}}};syncBossArtSpotlight(getBossDefinition(id),state.boss);},repeat(){syncBossArtSpotlight(getBossDefinition(state.boss.id),state.boss)},leave(){state.boss.bossFlow.stage="ability";this.repeat()},trace,close:closeBossArtSpotlight,definition:getBossDefinition};</script></body></html>'});
  return route.fulfill({path:resolve(root,'.'+p)});
 });
 await page.goto('http://localhost/');await page.waitForFunction(()=>window.demo);
 for(const id of ['banker','dominadora','matriarca_esmeralda','dimitrescu','nehelenia','nemesis']){
  for(const phase of [2,3]){
   const result=await page.evaluate(([id,phase])=>{demo.start(id,phase);const def=demo.definition(id);return {portrait:def.phasePortraits?.[phase]||def.portrait,name:def.phaseNames[phase]}},[id,phase]);
   const overlay=page.locator('#bossArtSpotlight');
   await overlay.waitFor({state:'attached'});
   assert.equal(await overlay.getAttribute('data-boss'),id);assert.equal(await overlay.getAttribute('data-phase'),String(phase));
   assert.equal(await overlay.locator('.boss-phase-portrait').getAttribute('src'),result.portrait);
   assert.equal(await overlay.locator('.boss-phase-subtitle').textContent(),result.name);
   await overlay.locator('img').evaluate(el=>el.decode());
   const playCount=await page.evaluate(()=>demo.trace.filter(r=>r.kind==='play').length);
   await page.waitForFunction(count=>demo.trace.filter(r=>r.kind==='playing').length===count,playCount);
   await page.evaluate(()=>{demo.repeat();demo.repeat();for(const anim of document.querySelector('#bossArtSpotlight').getAnimations({subtree:true})){anim.pause();anim.currentTime=1350}});
   const bounds=await page.evaluate(()=>{const b=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right}};return {stage:b('.boss-phase-stage'),copy:b('.boss-phase-copy'),portrait:b('.boss-phase-portrait')}});
   assert.ok(bounds.stage.x>=0&&bounds.stage.y>=0&&bounds.stage.right<=width+1&&bounds.stage.bottom<=height+1,JSON.stringify(bounds));
   assert.ok(bounds.copy.bottom<=bounds.stage.bottom+1&&bounds.copy.right<=bounds.stage.right+1,JSON.stringify(bounds));
   assert.ok(bounds.portrait.bottom<=bounds.stage.bottom+1,JSON.stringify(bounds));
   assert.ok(bounds.portrait.w>=bounds.stage.w*(width>620?.70:.92),JSON.stringify(bounds));
   assert.ok(Math.abs(bounds.portrait.w/bounds.portrait.h-8/3)<.03,JSON.stringify(bounds));
   if(width>620)assert.ok(bounds.portrait.right<=bounds.copy.x+5,JSON.stringify(bounds));
   else assert.ok(bounds.portrait.bottom<=bounds.copy.y+5,JSON.stringify(bounds));
   console.log(id,phase,Math.round(bounds.portrait.w)+'x'+Math.round(bounds.portrait.h),'art',Math.round(bounds.portrait.w/bounds.stage.w*100)+'%');
   if(phase===3)await page.screenshot({path:resolve(evidence,id+'-'+width+'.png')});
   await page.evaluate(()=>demo.leave());assert.equal(await overlay.count(),0);
  }
 }
 const count=await page.evaluate(()=>demo.trace.filter(r=>r.kind==='play').length);assert.equal(count,12);
 await page.evaluate(()=>demo.start('matriarca_esmeralda',2,{match:'mute',muted:true,reduced:true}));
 assert.equal(await page.locator('#bossArtSpotlight').getAttribute('data-static'),'true');
 assert.equal(await page.evaluate(()=>demo.trace.filter(r=>r.kind==='play').length),12);
 await page.waitForTimeout(3100);assert.equal(await page.locator('#bossArtSpotlight').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS',width,height,'12 phase scenes, original art, no duplicate, muted/reduced motion, clean exit');
 await page.close();
}
}finally{await browser.close()}

