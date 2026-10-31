import{readFileSync,writeFileSync,mkdirSync}from'node:fs';import{createHash}from'node:crypto';import{spawn}from'node:child_process';import{gzipSync}from'node:zlib';
const option=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)||d;
if(process.argv.includes('--worker')){
 const policy=option('policy','after'),boss=option('boss','nemesis'),seed=Number(option('seed',403001));
 if(policy==='before')await import(option('before-loader','../tests/cooperative-deep-before-loader.mjs'));
 const{installExperimentHooks}=await import('./canastra-hp-loader.mjs');installExperimentHooks({system:'current'});
 const{battle}=await import('./canastra-hp-battle.mjs'),start=performance.now(),cpu=process.cpuUsage();
 try{const r=await battle(boss,seed,{trace:true}),used=process.cpuUsage(cpu);
 const{events,hits,actions,decisions,turnStates,counterfactualBonusExtra,...summary}=r;
 const dir=option('raw-root','docs/metrics/cooperative-deep-raw')+'/'+option('raw-tag','initial');mkdirSync(dir,{recursive:true});const rawFile=`${dir}/${policy}-${boss}-${seed}.json.gz`;
 writeFileSync(rawFile,gzipSync(JSON.stringify({events,hits,actions,decisions,turnStates})));
 const picked=decisions.map(d=>d.decision.planning.mirrorChoice?d.decision.alternatives[0]:d.decision.alternatives.find(r=>r.score>0)).filter(Boolean);
 console.log(JSON.stringify({...summary,policy,rawFile,elapsedMs:performance.now()-start,cpuMs:(used.user+used.system)/1000,
  decisions:{count:decisions.length,noPositive:decisions.length-picked.length,wildSpent:picked.reduce((n,r)=>n+(r.diagnostics.wildSpent||0),0),
   cleanSacrifices:picked.filter(r=>r.diagnostics.sacrifice>=650).length,deadPlans:picked.filter(r=>r.diagnostics.deadCards>0).length},
  objectiveEvents:events.filter(e=>['bossAbility','natureThreat','dominatrixOrder','nemesisObjective','dreamMirror'].includes(e.type))}));
 }catch(e){console.log(JSON.stringify({bossId:boss,seed,policy,complete:false,error:e.stack}));process.exitCode=1;}
}else{
 const count=Number(option('count',10)),start=Number(option('start',403101)),out=option('output','docs/metrics/cooperative-deep-10.json');
 const bosses=['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu'],queue=[],rows=[];
 for(let n=0;n<count;n++)for(const boss of bosses)queue.push({boss,seed:start+n});
 const files=['boss-bot.js','js/boss/boss-bot-strategy.js','app.js','bot.js','js/game/bot-planner.js','js/boss/boss-engine.js','js/boss/boss-balance.js','js/boss/boss-special.js','scripts/canastra-hp-battle.mjs','scripts/cooperative-deep-validation.mjs',
 'tests/fixtures/cooperative-deep-before-class.txt','tests/fixtures/cooperative-deep-before-strategy.txt'];
 const beforeLoader=option('before-loader','../tests/cooperative-deep-before-loader.mjs');
 if(beforeLoader.includes('buraco-strategy-before'))files.push('tests/buraco-strategy-before-loader.mjs','tests/fixtures/buraco-strategy-before.txt','tests/fixtures/buraco-class-before.txt');
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),hashes=Object.fromEntries(files.map(p=>[p,hash(p)]));
 const save=status=>writeFileSync(out,JSON.stringify({scope:'same current rules; trace overhead in BOTH policies; exact baseline recorded in beforeLoader and source hashes',beforeLoader,count,start,bosses,hashes,status,rows},null,2));mkdirSync('docs/metrics',{recursive:true});save('running');
 const run=(boss,seed,policy)=>new Promise(ok=>{const p=spawn(process.execPath,['scripts/cooperative-deep-validation.mjs','--worker',`--boss=${boss}`,`--seed=${seed}`,`--policy=${policy}`,`--before-loader=${beforeLoader}`,`--raw-root=${option('raw-root','docs/metrics/cooperative-deep-raw')}`,`--raw-tag=${out.split('/').at(-1).replace('.json','')}`],{windowsHide:true});let data='',err='';
 const timer=setTimeout(()=>p.kill(),120000);p.stdout.on('data',c=>data+=c);p.stderr.on('data',c=>err+=c);p.on('close',code=>{clearTimeout(timer);try{const r=JSON.parse(data);if(code)r.processFailure=code;ok(r);}catch{ok({bossId:boss,seed,policy,complete:false,error:err||'timeout'});}});});
 await Promise.all(Array.from({length:8},async()=>{while(queue.length){const {boss,seed}=queue.shift();for(const policy of ['before','after'])rows.push(await run(boss,seed,policy));save('running');console.log(`${boss} ${seed}: ${rows.length}/${count*12}`);}}));
 for(const f of files)if(hash(f)!==hashes[f])throw Error('Version changed: '+f);save('finished');
}
