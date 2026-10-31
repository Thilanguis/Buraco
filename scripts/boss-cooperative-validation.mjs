// Current rules, frozen before/current policies; no HP/damage overrides.
// Default is a dry plan. Explicit --run executes real canonical battles.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {cpus} from 'node:os';
import {gzipSync} from 'node:zlib';
const root=fileURLToPath(new URL('../',import.meta.url));
const option=(key,fallback)=>process.argv.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3)??fallback;
const policies=['before','after'],bosses=['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu']
  .filter(b=>!option('bosses','')||option('bosses','').split(',').includes(b));
const count=Number(option('count',100)),start=Number(option('start',290001)),maxAttempts=Number(option('max-attempts',count+Math.ceil(count*.2)));
if(!Number.isInteger(count)||count<1||!Number.isInteger(start)||!Number.isInteger(maxAttempts)||maxAttempts<count)throw Error('Invalid sample bounds');
if(process.argv.includes('--worker')){
  const policy=option('policy','after'),boss=option('boss','nemesis'),seed=Number(option('seed',start));
  if(policy==='before')await import('../tests/boss-cooperative-pre-optimization-loader.mjs');
  const {installExperimentHooks}=await import('./canastra-hp-loader.mjs');installExperimentHooks({system:'current'});
  const {battle}=await import('./canastra-hp-battle.mjs');
  const began=performance.now(),cpu=process.cpuUsage();
  try{
    const reviewCases=[],categories=new Map();
    const r=await battle(boss,seed,{onDecision:(visible,observe)=>{
      const best=visible.decision.alternatives.find(a=>a.score>0),d=best?.diagnostics;
      const category=d?.sacrifice?'clean-sacrifice':d?.wildSpent?'wildcard-use':!best?'no-positive-plan':null;
      if(category&&(categories.get(category)||0)<2){categories.set(category,(categories.get(category)||0)+1);
        reviewCases.push({category,turn:visible.turn,player:visible.player,state:observe(),decision:visible.decision});}
    }}),used=process.cpuUsage(cpu);
    const {events,hits,actions,counterfactualBonusExtra,...summary}=r;
    const rawDir=resolve(root,option('raw-dir','docs/metrics/boss-validation-raw'));
    if(!rawDir.startsWith(root))throw Error('Raw output must stay inside workspace');
    mkdirSync(rawDir,{recursive:true});const rawFile=resolve(rawDir,`${policy}-${boss}-${seed}.json.gz`);
    writeFileSync(rawFile,gzipSync(JSON.stringify({bossId:boss,seed,policy,events,hits,actions,reviewCases})));
    console.log(JSON.stringify({...summary,policy,elapsedMs:performance.now()-began,cpuMs:(used.user+used.system)/1000,
      rawFile:rawFile.slice(root.length),reviewCaseCounts:Object.fromEntries(categories),
      objectiveEvents:events.filter(e=>['dreamMirror','chainChange','chainOverflow','dominatrixOrder','bossAbility','possessionReleased'].includes(e.type)),
      technicalFailures:r.errors.filter(e=>e.level!=='terminal').length}));
  }catch(e){console.log(JSON.stringify({bossId:boss,seed,policy,complete:false,error:e.stack,elapsedMs:performance.now()-began}));process.exitCode=1;}
}else{
  const rules=['js/boss/boss-engine.js','js/boss/boss-balance.js','js/deck.js','app.js','bot.js','js/game/bot-planner.js',
    'js/boss/dimitrescu-castle.js',
    ...readdirSync(resolve(root,'js/boss/mechanics')).filter(f=>f.endsWith('.js')).map(f=>`js/boss/mechanics/${f}`),
    ...bosses.map(id=>`js/boss/bosses/${id==='dominadora'?'dominatrix':id==='matriarca_esmeralda'?'matriarch':id}.js`)];
  const hash=file=>createHash('sha256').update(readFileSync(resolve(root,file))).digest('hex');
  const manifest={scope:'Paired BOT policies; actual app/motor/deck/Mortos/Lixo. Not a human win-rate study.',
    targetCompletePerBossPerPolicy:count,maximumAttemptsPerBossPerPolicy:maxAttempts,startSeed:start,
    policies,bosses,node:process.version,cpu:cpus()[0]?.model,rules:Object.fromEntries(rules.map(f=>[f,hash(f)])),
    harness:{runner:hash('scripts/boss-cooperative-validation.mjs'),battle:hash('scripts/canastra-hp-battle.mjs'),observer:hash('scripts/canastra-hp-loader.mjs')},
    policyHashes:{before:{strategy:hash('tests/fixtures/boss-cooperative-pre-optimization-strategy.txt'),bot:hash('tests/fixtures/boss-cooperative-pre-optimization-class.txt')},
      after:{strategy:hash('js/boss/boss-bot-strategy.js'),bot:hash('boss-bot.js')}},rows:[]};
  if(!process.argv.includes('--run'))console.log(JSON.stringify({...manifest,status:'prepared-only; use --run to execute',plannedMinimumBattles:bosses.length*policies.length*count},null,2));
  else if(Number(option('jobs',1))>1){
    const out=resolve(root,option('output','docs/metrics/bot-cooperativo-validacao.json'));
    if(!out.startsWith(root))throw Error('Output outside workspace');
    mkdirSync(dirname(out),{recursive:true});const began=performance.now();
    const jobs=Math.min(bosses.length,Math.max(1,Number(option('jobs',1)))),queue=[...bosses];
    manifest.parallelBossJobs=jobs;manifest.status='running';writeFileSync(out,JSON.stringify(manifest,null,2));
    await Promise.all(Array.from({length:jobs},async()=>{
      while(queue.length){const boss=queue.shift(),part=out.replace(/\.json$/,`.${boss}.json`);
        const args=process.argv.slice(2).filter(a=>!a.startsWith('--jobs=')&&!a.startsWith('--output=')&&!a.startsWith('--bosses='));
        const child=spawn(process.execPath,[fileURLToPath(import.meta.url),...args,'--jobs=1',`--bosses=${boss}`,`--output=${part}`],{cwd:root,windowsHide:true});
        child.stdout.on('data',c=>process.stdout.write(c));child.stderr.on('data',c=>process.stderr.write(c));
        const code=await new Promise((ok,bad)=>{child.on('error',bad);child.on('exit',ok);});
        const p=JSON.parse(readFileSync(part));manifest.rows.push(...p.rows);
        if(code||p.status!=='completed')process.exitCode=1;
        if(JSON.stringify(p.policyHashes)!==JSON.stringify(manifest.policyHashes)||p.versionChangedDuringRun)process.exitCode=1;
        manifest.elapsedMs=performance.now()-began;writeFileSync(out,JSON.stringify(manifest,null,2)+'\n');
      }
    }));
    if(rules.some(f=>hash(f)!==manifest.rules[f])||hash('js/boss/boss-bot-strategy.js')!==manifest.policyHashes.after.strategy||hash('boss-bot.js')!==manifest.policyHashes.after.bot){manifest.versionChangedDuringRun=true;process.exitCode=1;}
    manifest.status=process.exitCode?'incomplete-target or changed version; inspect evidence':'completed';
    manifest.elapsedMs=performance.now()-began;writeFileSync(out,JSON.stringify(manifest,null,2)+'\n');
  }else{
    const out=resolve(root,option('output','docs/metrics/bot-cooperativo-validacao.json'));
    if(!out.startsWith(root))throw Error('Output must stay inside the workspace');
    mkdirSync(dirname(out),{recursive:true});const began=performance.now();
    for(const boss of bosses){let completePairs=0;
      for(let n=0;n<maxAttempts&&completePairs<count;n++){
        const pair=[];
        for(const policy of policies){
          const r=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--worker',`--boss=${boss}`,`--policy=${policy}`,`--seed=${start+n}`],
            {cwd:root,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
          let row;try{row=JSON.parse(r.stdout);}catch{row={bossId:boss,seed:start+n,policy,complete:false,error:r.error?.message||r.stderr||'No valid result'};}
          if(r.error||r.status!==0)row.processFailure=r.error?.code||r.status;
          pair.push(row);manifest.rows.push(row);
          console.log(`${policy} ${boss} ${start+n}: ${row.reason||row.error}; ${Math.round(row.elapsedMs||0)} ms`);
        }
        if(pair.every(r=>r.complete&&!r.technicalFailures&&!r.processFailure)&&pair[0].deckHash===pair[1].deckHash)completePairs++;
        manifest.elapsedMs=performance.now()-began;writeFileSync(out,JSON.stringify(manifest,null,2)+'\n');
      }
      console.log(`${boss}: ${completePairs}/${count} complete, technically clean pairs`);
      if(completePairs<count)process.exitCode=1;
    }
    const unchanged=rules.every(f=>hash(f)===manifest.rules[f])&&hash('js/boss/boss-bot-strategy.js')===manifest.policyHashes.after.strategy
      &&hash('boss-bot.js')===manifest.policyHashes.after.bot;
    if(!unchanged){manifest.versionChangedDuringRun=true;process.exitCode=1;}
    manifest.status=process.exitCode?'incomplete-target or changed version; inspect evidence':'completed';
    manifest.elapsedMs=performance.now()-began;writeFileSync(out,JSON.stringify(manifest,null,2)+'\n');
  }
}
