import{readFileSync,writeFileSync,mkdirSync}from'node:fs';import{spawn}from'node:child_process';import{createHash}from'node:crypto';import{gzipSync}from'node:zlib';
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)||d;
if(process.argv.includes('--worker')){
 const policy=arg('policy','after'),seed=Number(arg('seed',402001));if(policy==='before')await import('../tests/nehelenia-mirror-before-loader.mjs');
 const{installExperimentHooks}=await import('./canastra-hp-loader.mjs');installExperimentHooks({system:'current'});
 const rules=await import('../js/boss/boss-engine.js'),strategy=await import('../js/boss/boss-bot-strategy.js'),{battle}=await import('./canastra-hp-battle.mjs');
 const eligible=new Map(),cases=[];const started=performance.now();
 const r=await battle('nehelenia',seed,{onDecision:(visible,observe)=>{
  const s=observe(),intent=s.boss.currentIntent,p=s.players[visible.player];if(intent?.abilityId!=='mirrored_meld'||intent.payload.targetPlayerId!==p.id||intent.payload.resolved)return;
  let legal=false;
  for(const card of p.hand){const branch=structuredClone(s);branch.boss.currentIntent.payload.realSlot='left';
   const choice=rules.resolveNeheleniaMirroredMeldChoice(branch,p.id,'left',card.id);
   if(choice.allowed&&choice.real&&strategy.simulateBossMove(branch,visible.player,{meldIndex:intent.payload.meldIndex,cardIds:[card.id]})){legal=true;break;}}
  eligible.set(intent.id,{id:intent.id,turn:visible.turn,legal});if(cases.length<5)cases.push({state:s,decision:visible.decision,legal});
 }});
 const resolved=r.events.filter(e=>e.type==='bossAbility'&&e.abilityId==='mirrored_meld');
 const artificial=resolved.filter(e=>e.success===false&&!e.failed&&eligible.get(e.actionId.replace(/^boss_\d+_/,''))?.legal);
 // IDs differ between announced intents and result events; map by target turn.
 const ignored=resolved.filter(e=>e.success===false&&!e.failed),artificialByTurn=ignored.filter(e=>[...eligible.values()].some(v=>v.turn===e.turn&&v.legal));
 const mirrored={resolved:resolved.length,trueChoices:resolved.filter(e=>e.success===true).length,falseChoices:r.events.filter(e=>e.type==='mirrorDeception').length,
  ignored:ignored.length,artificialIgnored:artificialByTurn.length,legitimateIgnored:ignored.length-artificialByTurn.length};
 const dir='docs/metrics/nehelenia-mirror-raw';mkdirSync(dir,{recursive:true});writeFileSync(`${dir}/${policy}-${seed}.json.gz`,gzipSync(JSON.stringify({events:r.events,actions:r.actions,cases,eligibility:[...eligible.values()]})));
 const{events,hits,actions,counterfactualBonusExtra,...summary}=r;console.log(JSON.stringify({...summary,policy,mirrored,elapsedMs:performance.now()-started}));
}else{
 const start=Number(arg('start',402001)),count=Number(arg('count',100)),out=arg('output','docs/metrics/nehelenia-mirror-100.json');
 const files=['boss-bot.js','js/boss/boss-bot-strategy.js','js/boss/boss-engine.js','app.js','bot.js','js/game/bot-planner.js','js/boss/boss-balance.js','scripts/canastra-hp-battle.mjs','scripts/nehelenia-mirror-validation.mjs',
  'tests/fixtures/nehelenia-mirror-before-class.txt','tests/fixtures/nehelenia-mirror-before-strategy.txt'];
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),hashes=Object.fromEntries(files.map(p=>[p,hash(p)]));
 const queue=Array.from({length:count},(_,i)=>start+i),rows=[];mkdirSync('docs/metrics',{recursive:true});
 const run=(seed,policy)=>new Promise((ok,bad)=>{const p=spawn(process.execPath,['scripts/nehelenia-mirror-validation.mjs','--worker',`--seed=${seed}`,`--policy=${policy}`],{windowsHide:true});let data='',err='';
  const timer=setTimeout(()=>p.kill(),120000);p.stdout.on('data',c=>data+=c);p.stderr.on('data',c=>err+=c);p.on('error',bad);p.on('close',code=>{clearTimeout(timer);try{const r=JSON.parse(data);if(code)r.processFailure=code;ok(r);}catch{ok({seed,policy,complete:false,error:err||'TIMEOUT/invalid output'});}});});
 const save=()=>writeFileSync(out,JSON.stringify({start,count,hashes,rows,status:rows.length===count*2?'finished':'running'},null,2));
 await Promise.all(Array.from({length:8},async()=>{while(queue.length){const seed=queue.shift();for(const policy of ['before','after'])rows.push(await run(seed,policy));save();console.log(`${seed}: ${rows.length}/${count*2}`);}}));
 for(const f of files)if(hash(f)!==hashes[f])throw Error('Version changed: '+f);save();
}
