// Scheduling only: frozen worker/harness, resume completed pairs, journal every attempt.
import{readFileSync,writeFileSync,appendFileSync,readdirSync,existsSync}from'node:fs';
import{spawn}from'node:child_process';
import{createHash}from'node:crypto';
const dir='docs/metrics/',prefix=dir+'boss-validation-1200',manifest=JSON.parse(readFileSync(prefix+'.json'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const check=()=>{for(const [p,h]of Object.entries(manifest.rules))if(hash(p)!==h)throw Error('Rules changed: '+p);
 if(hash('boss-bot.js')!==manifest.policyHashes.after.bot||hash('js/boss/boss-bot-strategy.js')!==manifest.policyHashes.after.strategy)throw Error('Policy changed');
 for(const [k,p]of Object.entries({runner:'scripts/boss-cooperative-validation.mjs',battle:'scripts/canastra-hp-battle.mjs',observer:'scripts/canastra-hp-loader.mjs'}))if(hash(p)!==manifest.harness[k])throw Error('Harness changed');};
check();const rows=[],journal=prefix+'.journal.ndjson',queue=[],valid=r=>r.complete&&!r.error&&!r.processFailure&&!r.technicalFailures;
for(const boss of manifest.bosses){const p=prefix+'.'+boss+'.json';if(existsSync(p))rows.push(...JSON.parse(readFileSync(p)).rows);}
if(existsSync(journal))for(const l of readFileSync(journal,'utf8').trim().split('\n'))if(l)rows.push(JSON.parse(l));
const unique=new Map(rows.map(r=>[`${r.bossId}:${r.seed}:${r.policy}`,r]));rows.splice(0,rows.length,...unique.values());
const pair=(boss,seed)=>rows.filter(r=>r.bossId===boss&&r.seed===seed);
const good=(boss,seed)=>{const p=['before','after'].map(policy=>pair(boss,seed).filter(r=>r.policy===policy&&valid(r)).at(-1));return p.every(Boolean)&&p[0].deckHash===p[1].deckHash;};
for(let seed=401001;seed<=401100;seed++)for(const boss of manifest.bosses)if(!good(boss,seed))queue.push({boss,seed});
const started=performance.now();manifest.scheduler={file:'scripts/boss-validation-pool.mjs',hash:hash('scripts/boss-validation-pool.mjs'),jobs:8,resumedRows:rows.length,redistributionLog:'docs/metrics/boss-validation-redistribution.json'};
const run=(boss,seed,policy)=>new Promise(resolve=>{
 const child=spawn(process.execPath,['scripts/boss-cooperative-validation.mjs','--worker',`--boss=${boss}`,`--seed=${seed}`,`--policy=${policy}`],{windowsHide:true});let stdout='',stderr='',timed=false;
 child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
 const timer=setTimeout(()=>{timed=true;child.kill();},120000);
 child.on('error',e=>stderr+=e.message);child.on('close',code=>{clearTimeout(timer);let r;
 try{r=JSON.parse(stdout);}catch{r={bossId:boss,seed,policy,complete:false,error:stderr||'Invalid worker result'};}
 if(code||timed)r.processFailure=timed?'TIMEOUT':code;
 appendFileSync(journal,JSON.stringify(r)+'\n');resolve(r);});
});
const snapshot=()=>{const counts=Object.fromEntries(manifest.bosses.map(b=>[b,new Set(rows.filter(r=>r.bossId===b&&good(b,r.seed)).map(r=>r.seed)).size]));
 writeFileSync(prefix+'.progress.json',JSON.stringify({counts,attempts:rows.length,remainingPairs:queue.length,elapsedMs:performance.now()-started}));return counts;};
async function drain(){await Promise.all(Array.from({length:8},async()=>{while(queue.length){const {boss,seed}=queue.shift();
 for(const policy of ['before','after']){if(pair(boss,seed).some(r=>r.policy===policy&&valid(r)))continue;const r=await run(boss,seed,policy);rows.push(r);console.log(`${boss} ${seed} ${policy}: ${r.reason||r.error}`);}
 snapshot();}}));}
await drain();
for(let seed=401101;seed<=401120;seed++){const counts=snapshot();for(const boss of manifest.bosses)if(counts[boss]<100)queue.push({boss,seed});if(!queue.length)break;await drain();}
check();const counts=snapshot();manifest.rows=rows;manifest.status=Object.values(counts).every(n=>n>=100)?'completed':'incomplete-target';manifest.scheduler.elapsedMs=performance.now()-started;
writeFileSync(prefix+'.json',JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({status:manifest.status,counts}));
