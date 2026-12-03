import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBossDefinition } from '../js/boss/boss-registry.js';
import { getBossUiAdapter } from '../js/boss/ui/boss-ui-registry.js';
const root = fileURLToPath(new URL('..',import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const source=await readFile(resolve(root,'app.js'),'utf8');
const index=await readFile(resolve(root,'index.html'),'utf8');
const helper=source.slice(source.indexOf('function renderNemesisOmegaAura('),source.indexOf('function renderBossCombatPanel('));
const links=[...index.matchAll(/<link\s[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
const markup=index.match(/<section id="bossHud"[\s\S]*?<\/section>(?=\s*<div id="bossDaughterStrip")/)[0].replace('style="display: none"','style="display: grid"');
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${links}<body class="boss-mode" data-boss-id="nemesis"><main style="padding:12px">${markup}</main><script type="module">
import {renderCastleFuryHeartbeat,finishCastleFuryVoice} from '/js/boss/ui/dimitrescu-castle-view.js';
${helper}
function createBossCombatHelp(label,title,text,caption){const b=document.createElement('button');b.className='boss-intent-help-button boss-combat-help';b.textContent=caption;b.onclick=()=>{b.dataset.help=text()};return b;}
const hud=document.getElementById('bossHud'),portrait=hud.querySelector('.boss-portrait');
const target=document.createElement('button');target.className='boss-combat-main-target';target.setAttribute('aria-label','Selecionar chefe');target.onclick=()=>target.dataset.clicked='true';portrait.append(target);
const stars=document.createElement('span');stars.className='nemesis-stars-overlay';stars.textContent='S.T.A.R.S. — GABRIEL';portrait.append(stars);
const fury=document.createElement('button');fury.id='castleFury';fury.onclick=()=>fury.dataset.clicked='true';portrait.append(fury);
window.showAura=({boss,omega,level,art,hp,lite,scope="fixture",voiceEvents=[],finished=false})=>{
 document.body.dataset.bossId=boss;document.body.classList.toggle('game-performance-lite',lite);
 document.getElementById('bossPortraitImage').src=art;
 document.getElementById('bossHpText').textContent=hp+' / '+hp;
 document.getElementById('bossHpBar').style.width='100%';
 document.getElementById('bossName').textContent=boss==='nemesis'?'NEMESIS':'LADY DIMITRESCU';
 stars.hidden=boss!=='nemesis';fury.hidden=boss!=='dimitrescu'; const stack=fury.closest('#castleFuryStack');if(stack)stack.hidden=boss!=='dimitrescu';
 hud.dataset.fury=level||0;
 const meter=document.getElementById('bossDebtBar');
 meter.closest('.boss-meter').classList.toggle('boss-blood-meter',boss==='dimitrescu');
 meter.style.width='60%';
 document.getElementById('bossDangerLabel').textContent=boss==='dimitrescu'?'Sede de Sangue':'Infecção';
 document.getElementById('bossDebtText').textContent='60 / 100';
 renderNemesisOmegaAura(hud,omega);if(boss==="dimitrescu")renderCastleFuryHeartbeat(document,hud,level||0,{scope,voiceEvents,finished});
};
window.finishVoice=(scope,id)=>finishCastleFuryVoice(document,scope,id);
</script>`;
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/fixture'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fixture);}const file=resolve(root,'.'+decodeURIComponent(p));res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'}[extname(file)]||'application/octet-stream'));res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
const model=(danger,round=23,extra={})=>getBossUiAdapter('nemesis').combatHud({gameState:{players:[{id:0,name:'Gabriel'}],boss:{danger,roundNumber:round,omegaBuff:{expiresRound:24},combatEntities:[],combatTargetsByPlayer:{},...extra}},playerId:0});
for(const [danger,bonus] of [[0,2],[49,2],[50,4],[74,4],[75,6],[99,6]])assert.deepEqual(model(danger).omega,{expiresRound:24,bonus});
assert.equal(model(48,25).omega,null);assert.equal(model(48,24,{result:{victory:false}}).omega,null);assert.equal(model(48,24,{omegaBuff:null}).omega,null);
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const folder=resolve(root,'.cache/boss-buff-auras');await mkdir(folder,{recursive:true});
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const [width,height] of [[1920,1080],[1376,1032],[1024,768],[390,844]]){
  const page=await browser.newPage({viewport:{width,height}});
  await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');await page.waitForFunction(()=>!!window.showAura);
  for(const boss of ['nemesis','dimitrescu']){
   const {portrait:art,maxHp:hp}=getBossDefinition(boss);assert.ok(art);
   const aura=boss==='nemesis'?'#nemesisOmegaAura':'#castleFury';
   for(const level of [1,2,3]){
    const omega=boss==='nemesis'?model([48,60,82][level-1]).omega:null;
    const args={boss,omega,level:boss==='dimitrescu'?level:0,art,hp,lite:false};
    await page.evaluate(args=>window.showAura(args),args);
    await page.locator('#bossPortraitImage').evaluate(el=>el.decode());
    assert.equal(await page.locator(aura).getAttribute('data-level'),String(level));
    if(boss==='nemesis'){const q=await page.locator(aura).evaluate(el=>{const a=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return {pointer:getComputedStyle(el).pointerEvents,motion:getComputedStyle(el,'::after').animationName,inside:el.offsetParent===el.parentElement&&el.offsetLeft===0&&el.offsetTop===0&&Math.abs(el.offsetWidth-el.parentElement.clientWidth)<=1&&Math.abs(el.offsetHeight-el.parentElement.clientHeight)<=1};});
    assert.equal(q.pointer,'none');assert.ok(q.inside,JSON.stringify({width,boss,level,q,rect:await page.locator(aura).evaluate(el=>({a:el.getBoundingClientRect(),p:el.parentElement.getBoundingClientRect(),pos:getComputedStyle(el).position,box:getComputedStyle(el).boxSizing}))}));
    assert.notEqual(q.motion,'none');}
    if(boss==='nemesis'){assert.equal(await page.locator('#nemesisOmegaBadge').innerText(),'SURTO ÔMEGA · +'+level*2);const badge=await page.locator('#nemesisOmegaBadge').boundingBox();const stars=await page.locator('.nemesis-stars-overlay').boundingBox();assert.ok(badge.y>=stars.y+stars.height-1);await page.locator('#nemesisOmegaBadge').click();assert.match(await page.locator('#nemesisOmegaBadge').getAttribute('data-help'),/rodada 24/);}
    if(boss==='dimitrescu'){
      const badge=page.locator('#castleFury'),monitor=page.locator('#castleFuryHeart');
      await page.waitForTimeout(1400);
      assert.equal(await badge.innerText(),['NORMAL','FÚRIA I','FÚRIA II','FÚRIA FINAL'][level]);
      const value=Number(await monitor.locator('.castle-fury-bpm-number').innerText());
      const [lo,hi]=[[68,72],[88,96],[112,124],[146,152]][level];assert.ok(value>=lo&&value<=hi);
      assert.equal(await monitor.getAttribute('data-running'),'true');
      const before=Number(await monitor.getAttribute('data-sweep'));
      const old=await monitor.locator('path').getAttribute('d');
      await page.waitForTimeout(300);
      assert.notEqual(await monitor.locator('path').getAttribute('d'),old);
      const after=Number(await monitor.getAttribute('data-sweep'));
      assert.ok((after-before+120)%120>=6 && (after-before+120)%120<=20);
      await badge.click();assert.equal(await badge.getAttribute('data-clicked'),'true');
      const bounds=await monitor.evaluate(el=>{const b=el.getBoundingClientRect(),p=el.closest('.boss-portrait').getBoundingClientRect(),f=el.previousElementSibling.getBoundingClientRect(),n=el.querySelector('.castle-fury-bpm').getBoundingClientRect(),g=el.querySelector('.castle-fury-trace').getBoundingClientRect();return {inside:b.left>=p.left-1&&b.right<=p.right+1&&b.top>=p.top-1&&b.bottom<=p.bottom+1,aligned:Math.abs(f.right-b.right)<=1&&Math.abs(f.width-b.width)<=1&&b.top>=f.bottom&&b.top-f.bottom<=6,numberBelow:n.top>=g.bottom-1,overflow:el.scrollWidth>el.clientWidth+1};});
      assert.ok(bounds.inside&&bounds.aligned&&bounds.numberBelow&&!bounds.overflow,JSON.stringify({width,level,bounds}));
      await page.evaluate(args=>{const before=document.querySelector('#castleFuryHeart svg');window.showAura(args);if(before!==document.querySelector('#castleFuryHeart svg'))throw Error('trace recreated');},args);
      assert.equal(await page.locator('#castleFuryAura').count(),0);
    }
    if(width===1920||width===390)await page.locator(boss==='dimitrescu'?'#bossHud':'.boss-portrait').screenshot({path:resolve(folder,boss+'-'+level+'-'+width+'.png'),animations:'allow'});
    if(boss==='dimitrescu'&&level===3&&width===1920)await page.locator('.boss-portrait').screenshot({path:resolve(folder,'dimitrescu-furia-retrato.png'),animations:'allow'});
    await page.evaluate(args=>window.showAura({...args,lite:true}),args);assert.equal(await page.locator(aura).evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
    if(boss==='dimitrescu')assert.equal(await page.locator('#castleFuryHeart').getAttribute('data-running'),'false');
    await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(args=>window.showAura(args),args);assert.equal(await page.locator(aura).evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
    if(boss==='dimitrescu')assert.equal(await page.locator('#castleFuryHeart').getAttribute('data-running'),'false');
    await page.emulateMedia({reducedMotion:'no-preference'});
   }
   await page.evaluate(args=>window.showAura(args),{boss,omega:null,level:0,art,hp,lite:false});if(boss==='nemesis')assert.equal(await page.locator(aura).count(),0);else assert.equal(await page.locator('#castleFury .castle-fury-label').innerText(),'NORMAL');
   if(boss==='nemesis')assert.equal(await page.locator('#nemesisOmegaBadge').count(),0);
  }
  if(width===1920){
   const {portrait:art,maxHp:hp}=getBossDefinition('dimitrescu');
   const base={boss:'dimitrescu',omega:null,art,hp,lite:false,scope:'voice-test'};
   await page.evaluate(args=>window.showAura(args),{...base,level:0});
   const number=page.locator('#castleFuryHeart .castle-fury-bpm-number');
   assert.equal(await number.innerText(),'70');
   await page.evaluate(args=>window.showAura(args),{...base,level:1,voiceEvents:['death-1']});
   assert.equal(await page.locator('#castleFury .castle-fury-label').innerText(),'FÚRIA I');
   await page.waitForTimeout(250);assert.equal(await number.innerText(),'70');
   await page.evaluate(()=>window.finishVoice('other-game','death-1'));assert.equal(await number.innerText(),'70');
   await page.evaluate(()=>window.finishVoice('voice-test','death-1'));
   await page.waitForTimeout(400);const mid=Number(await number.innerText());assert.ok(mid>70&&mid<92);
   await page.waitForTimeout(1000);assert.equal(await number.innerText(),'92');
   await page.evaluate(args=>window.showAura(args),{...base,level:3,voiceEvents:['death-2','death-3']});
   await page.evaluate(()=>window.finishVoice('voice-test','death-2'));assert.equal(await number.innerText(),'92');
   await page.evaluate(()=>window.finishVoice('voice-test','death-3'));await page.waitForTimeout(1400);assert.equal(await number.innerText(),'150');
   await page.waitForTimeout(2400); const varied=Number(await number.innerText());assert.ok(varied>=146&&varied<=152&&varied!==150);
   await page.evaluate(args=>window.showAura(args),{...base,level:3,finished:true});
   assert.equal(await page.locator('#castleFuryHeart').getAttribute('data-running'),'false');
   console.log('Voice completion, BPM interpolation, multiple deaths and finished match approved');

   await page.evaluate(({art,hp})=>{
     const grid=document.createElement('div');
     grid.id='furia-comparacao';
     grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;background:#16090c;padding:10px;width:1120px;';
     for(const level of [0,1,2,3]){
       window.showAura({boss:'dimitrescu',omega:null,level,art,hp,lite:true});
       const copy=document.querySelector('.boss-hud-heading').cloneNode(true);
       grid.append(copy);
     }
     document.body.replaceChildren(grid);
   },{art,hp});
   const positions=await page.locator('#furia-comparacao .boss-portrait').evaluateAll(tiles=>tiles.map(el=>{const {x,y}=el.getBoundingClientRect();return `${x},${y}`;}));
   assert.equal(new Set(positions).size,4);
   await page.locator('#furia-comparacao').screenshot({path:resolve(folder,'dimitrescu-furia-quatro-niveis.png')});
  }
  console.log(width+'x'+height+': 6 níveis, encerramento e movimento reduzido aprovados');await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
