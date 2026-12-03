import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBossDebugCatalog, buildBossDebugScenario } from '../js/boss/boss-debug-scenarios.js';
import { getBossDefinition } from '../js/boss/boss-registry.js';
import { selectNextBossIntent } from '../js/boss/boss-engine.js';
import { buildBossActionPresentation } from '../js/boss/boss-presentation.js';
const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const source = await readFile(resolve(root,'app.js'),'utf8');
const index = await readFile(resolve(root,'index.html'),'utf8');
const markup = index.match(/<section id="bossHud"[\s\S]*?<\/section>(?=\s*<div id="bossDaughterStrip")/)[0].replace('style="display: none"', 'style="display: grid"');
const funcs = source.slice(source.indexOf('function renderBossHudRichText('),source.indexOf('const BOSS_GUIDE_CORE'));
const render = source.slice(source.indexOf("  const intentDescription = document.getElementById('bossIntentDescription');"),source.indexOf("  renderBossDetailFields(document.getElementById('bossActionDetails'), actionPresentation.details);"));
const links = [...index.matchAll(/<link\s[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${links}
<body class="boss-mode" data-boss-id="nemesis"><main style="padding:12px;min-width:0">${markup}</main>
<script>
${funcs}
window.showCase = (bossId, actionPresentation) => {
  document.body.dataset.bossId = bossId;
  document.getElementById('bossName').textContent = bossId;
  document.getElementById('bossActionType').textContent = actionPresentation.category.toUpperCase();
  document.getElementById('bossIntentName').textContent = actionPresentation.name;
  document.getElementById('bossIntentHelpButton').hidden = false;
  ${render}
  renderBossDetailFields(document.getElementById('bossActionDetails'), actionPresentation.details);
};
</script>`;
const server = createServer(async (req,res)=>{
  try {
    const pathname = new URL(req.url,'http://localhost').pathname;
    if(pathname==='/fixture'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fixture);}
    const file=resolve(root,'.'+decodeURIComponent(pathname));if(!file.startsWith(root))throw Error('outside root');
    res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'}[extname(file)]||'application/octet-stream'));
    res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
});
const cases=[];
for(const boss of getBossDebugCatalog())for(const a of getBossDefinition(boss.id).abilities)for(const phase of a.phases){
  const {state}=buildBossDebugScenario(null,{bossId:boss.id,abilityId:a.id,phase,variant:'interactive',target:'auto'});
  state.players[0].name='Gabriel';state.players[1].name='BOT Luana';
  selectNextBossIntent(state,{debug:true});
  cases.push({boss:boss.id,id:a.id,phase,p:buildBossActionPresentation(state)});
  state.players[0].name='Gabriel Alexandre de Oliveira';state.players[1].name='BOT Luana Maria de Albuquerque';
  cases.push({boss:boss.id,id:a.id,phase,long:true,p:buildBossActionPresentation(state)});
}
const picks={banker:'fixed_interest',dominadora:'forced_choice',matriarca_esmeralda:'discard_pollen',dimitrescu:'cassandra_dead_feast',nehelenia:'follow_reflection',nemesis:'horde_invasion'};
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const folder=resolve(root,'.cache/hud-feedback-visual');await mkdir(folder,{recursive:true});
let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:true});
  const issues=[];
  for(const [width,height] of [[1920,1080],[1376,1032],[1024,768],[390,844]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:width<1920,reducedMotion:'reduce'});
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');await page.waitForFunction(()=>!!window.showCase);
    const captured=new Set();let maxHeight=0;
    for(const c of cases){
      const dims=await page.evaluate(({boss,p})=>{
        window.showCase(boss,p);
        const panel=document.getElementById('bossIntent'),hud=document.getElementById('bossHud');
        const r=panel.getBoundingClientRect(),h=hud.getBoundingClientRect();
        return {height:r.height,overflow:panel.scrollWidth>panel.clientWidth+2,below:r.bottom>h.bottom+2,viewport:document.documentElement.scrollWidth>innerWidth+2,
          textOverflow:[...panel.querySelectorAll('#bossIntentDescription,#bossIntentProgress,.boss-intent-consequence')].some(el=>el.scrollWidth>el.clientWidth+2)};
      },c);
      maxHeight=Math.max(maxHeight,dims.height);
      if(dims.overflow||dims.below||dims.viewport||dims.textOverflow)issues.push({width,boss:c.boss,id:c.id,phase:c.phase,long:!!c.long,...dims});
      if (!c.long && c.id==='omega_outbreak') {
        const rows=page.locator('.boss-intent-summary-row');
        assert.equal(await rows.count(),3);
        assert.equal(await rows.filter({has:page.locator('strong')}).count(),3);
        assert.equal(await page.locator('.boss-intent-summary-row.is-current').count(),1);
        const bounds=await rows.evaluateAll(nodes=>nodes.map(n=>({top:n.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom})));
        assert.ok(bounds.every((b,i)=>i===0||b.top>=bounds[i-1].bottom));
        await page.locator('#bossIntent').screenshot({path:resolve(folder,'omega-'+width+'.png')});
      }
      if(!c.long&&picks[c.boss]===c.id&&!captured.has(c.boss)){
        await page.locator('#bossIntent').screenshot({path:resolve(folder,c.boss+'-'+width+'.png')});captured.add(c.boss);
      }
    }
    assert.deepEqual(errors,[]);
    console.log(width+'x'+height+': '+cases.length+' estados, maior painel '+Math.round(maxHeight)+'px; '+issues.filter(i=>i.width===width).length+' problemas de layout.');
    await context.close();
  }
  await import('node:fs/promises').then(m=>m.writeFile(resolve(folder,'layout.json'),JSON.stringify(issues,null,2)));
  assert.deepEqual(issues.slice(0,12),[]);
}finally{await browser?.close();await new Promise(done=>server.close(done));}
