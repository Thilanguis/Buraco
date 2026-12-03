import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBossMeldUiModel } from '../js/boss/ui/boss-ui-registry.js';
const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const source = await readFile(resolve(root,'app.js'),'utf8');
const index = await readFile(resolve(root,'index.html'),'utf8');
const frame = source.slice(source.indexOf('function applyBossMeldEffectFrame('),source.indexOf('\nfunction applyBossMeldCardDecoration('));
const links = [...index.matchAll(/<link\s[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
const cases = [
 {name:'Penhora',boss:'banker',classes:['locked-by-boss']},
 {name:'Posse',boss:'dominadora',classes:['possessed-by-boss']},
 {name:'Interdito e ordem',boss:'dominadora',model:getBossMeldUiModel('dominadora',{boss:{interdicts:[{status:'active',teamId:0,meldId:'m'}],activeOrders:[{status:'active',type:'feed_specific_meld',targetPlayerId:0,meldId:'m'}]},players:[{id:0,teamId:0}],teamId:0,meldId:'m',meldIndex:0,meldInfo:{kind:'limpa'}})},
 {name:'Raiz e Enxerto',boss:'matriarca_esmeralda',model:getBossMeldUiModel('matriarca_esmeralda',{natureThreats:[{type:'root',progress:1,required:2},{type:'graft',id:'g',meldIds:['m','n'],matchedMeldId:'m',fedMeldIds:['m'],required:2}]})},
 {name:'Banquete',boss:'dimitrescu',classes:['feasted-by-cassandra']},
 {name:'S.T.A.R.S. e Impacto',boss:'nemesis',model:getBossMeldUiModel('nemesis',{boss:{roundNumber:3,impactZone:{meldId:'m',expiresRound:3},currentIntent:{abilityId:'stars_extermination',payload:{objectiveVersion:2,partnerMeldIds:['m'],partnerContributed:false}}},meldId:'m'})},
 {name:'Reflexo I',boss:'nehelenia',classes:['mirrored-by-nehelenia'],rowClasses:['nehelenia-mirror-card-frame'],mirror:'REFLEXO I'},
 {name:'Reflexo II',boss:'nehelenia',classes:['mirrored-by-nehelenia'],rowClasses:['nehelenia-mirror-card-frame'],mirror:'REFLEXO II'},
 {name:'Prisão',boss:'nehelenia',model:getBossMeldUiModel('nehelenia',{boss:{currentIntent:{abilityId:'mirror_prison',payload:{meldId:'m',trappedPlayerId:1}}},players:[{id:1,name:'Mariana Alexandre de Albuquerque'}],meldId:'m',meldIndex:0})},
 {name:'Presa e Vigilância',boss:'nehelenia',model:getBossMeldUiModel('nehelenia',{boss:{currentIntent:{abilityId:'hawk_watch',payload:{meldId:'m'}},effects:[{attendant:'tiger',id:'nehelenia_tiger_prey',meldId:'m'},{attendant:'tiger',id:'nehelenia_tiger_claw',meldId:'m'}]},meldId:'m',contributionMeldId:'m',meldIndex:0})},
];
const fixture = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${links}</head><body class="boss-mode"><main style="padding:18px"><div id="gallery" class="meld-container" style="display:flex;flex-wrap:wrap;align-items:flex-start;gap:16px"></div></main><script>
${frame}
window.renderCase=(c,count)=>{
 const gallery=document.getElementById('gallery');gallery.replaceChildren();
 document.body.dataset.bossId=c.boss;
 const make=()=>{
   const div=document.createElement('div');div.className='meld-line';
   const row=document.createElement('div');row.className='meld-line-cards';
   for(let i=0;i<count;i++){const card=document.createElement('div');card.className='carta mini';card.textContent=(i+3)+'♥';card.style.background='#eee0c7';card.style.color='#a82736';row.append(card);}
   const meta=document.createElement('div');meta.className='meld-meta';meta.textContent='Jogo · 15';div.append(row,meta);gallery.append(div);return {div,row,meta};
 };
 const baseline=make();const before=baseline.row.getBoundingClientRect().width;baseline.div.remove();
 const {div,row,meta}=make();
 div.classList.add(...(c.classes||c.model?.divClasses||[]));row.classList.add(...(c.rowClasses||c.model?.rowClasses||[]));Object.assign(row.dataset,c.model?.rowDataset||{});if(c.mirror)row.dataset.neheleniaMirror=c.mirror;
 applyBossMeldEffectFrame(div,row,c.model?.labels||[]);
 const labels=div.querySelector('.boss-meld-effect-labels');
 const r=row.getBoundingClientRect(),l=labels.getBoundingClientRect(),m=meta.getBoundingClientRect();
 return {labels:[...labels.children].map(b=>({text:b.textContent,visible:getComputedStyle(b).display!=='none',rect:JSON.parse(JSON.stringify(b.getBoundingClientRect())),position:getComputedStyle(b).position})),before,width:r.width,cardBottom:r.bottom,cardTop:r.top,labelTop:l.top,labelBottom:l.bottom,metaTop:m.top,center:r.left+r.width/2,labelsCenter:l.left+l.width/2,left:l.left,right:l.right,overlay:getComputedStyle(row,'::before').content,mirror:row.classList.contains('nehelenia-mirror-card-frame')};
};
</script></body></html>`;
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/fixture'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fixture);}const file=resolve(root,'.'+decodeURIComponent(p));res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'}[extname(file)]||'application/octet-stream'));res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const folder=resolve(root,'.cache/meld-label-bottom');await mkdir(folder,{recursive:true});
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const [width,height] of [[1920,1080],[1376,1032],[1024,768],[390,844],[320,568]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');await page.waitForFunction(()=>!!window.renderCase);
  for(const c of cases)for(const count of [3,7,11]){
    const q=await page.evaluate(({c,count})=>window.renderCase(c,count),{c,count});
    const context=width+' '+c.name+' '+count+' cartas '+JSON.stringify(q);
    assert.ok(q.labels.length&&q.labels.every(b=>b.visible&&b.position==='static'&&b.rect.left>=q.left-1&&b.rect.right<=q.right+1),context);
    assert.ok(q.labelTop>=q.cardTop&&q.labelBottom<=q.cardBottom-2&&q.cardBottom-q.labelBottom<=8&&q.metaTop>=q.cardBottom,context);
    assert.ok(Math.abs(q.center-q.labelsCenter)<=1,context);
    assert.ok(Math.abs(q.before-q.width)<=1,context);
    if(q.mirror)assert.equal(q.overlay,'none',context);
    if(count===3&&['S.T.A.R.S. e Impacto','Prisão','Raiz e Enxerto'].includes(c.name))await page.locator('#gallery').screenshot({path:resolve(folder,c.boss+'-'+width+'.png')});
  }
  console.log(width+'x'+height+': '+cases.length*3+' casos aprovados');
  await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
