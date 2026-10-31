import{readFileSync,writeFileSync,mkdirSync}from'node:fs';
import{gunzipSync}from'node:zlib';
import{resolve,dirname}from'node:path';
const input=process.argv[2]||'docs/metrics/boss-validation-1200.json',m=JSON.parse(readFileSync(input));
const sum=(a,f)=>a.reduce((n,r)=>n+(Number(f(r))||0),0),count=a=>Object.fromEntries([...new Set(a)].sort().map(k=>[k,a.filter(v=>v===k).length]));
const stats=a=>{a=a.filter(Number.isFinite).sort((a,b)=>a-b);return{n:a.length,mean:a.length?sum(a,x=>x)/a.length:null,median:a[Math.floor(a.length*.5)]??null,p95:a[Math.min(a.length-1,Math.floor(a.length*.95))]??null,max:a.at(-1)??null};};
const ci=(k,n)=>{if(!n)return null;const z=1.959964,p=k/n,d=1+z*z/n,mid=(p+z*z/(2*n))/d,delta=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return[mid-delta,mid+delta];};
const valid=r=>r.complete&&!r.processFailure&&!r.technicalFailures&&!r.error;
const bosses=m.bosses,analyses=[],cases=[],audit={attempts:m.rows.length,invalid:[],deckMismatch:[],validPairs:0};
for(const boss of bosses){
 const rows=m.rows.filter(r=>r.bossId===boss),seeds=[...new Set(rows.map(r=>r.seed))],paired=[];
 for(const seed of seeds){const attempts=rows.filter(r=>r.seed===seed),pair=['before','after'].map(policy=>attempts.filter(r=>r.policy===policy&&valid(r)).at(-1));
 audit.invalid.push(...attempts.filter(r=>!valid(r)).map(r=>({boss,seed,policy:r.policy,reason:r.reason,error:r.error,errors:r.errors,processFailure:r.processFailure})));
 if(pair.every(Boolean)&&pair[0].deckHash===pair[1].deckHash){paired.push(...pair);audit.validPairs++;}else if(pair.every(Boolean)&&pair[0].deckHash!==pair[1].deckHash)audit.deckMismatch.push({boss,seed});}
 const out={boss,validPairs:paired.length/2,policies:{},pairedOutcomes:{improved:0,worsened:0,same:0}};
 for(const seed of new Set(paired.map(r=>r.seed))){const before=paired.find(r=>r.seed===seed&&r.policy==='before'),after=paired.find(r=>r.seed===seed&&r.policy==='after');out.pairedOutcomes[before.victory===after.victory?'same':after.victory?'improved':'worsened']++;}
 for(const policy of ['before','after']){
 const rs=paired.filter(r=>r.policy===policy),loss=rs.filter(r=>!r.victory),wins=rs.filter(r=>r.victory).length;
 const objectives={},terminalAssociations={},caseCounts={},pressureSources={},lifecycle={};
 for(const r of rs){
  const raw=JSON.parse(gunzipSync(readFileSync(r.rawFile)));
  for(const e of raw.events){
   if(e.type==='bossAbility'&&['viral_reanimation','parasite_regeneration'].includes(e.abilityId))lifecycle[e.abilityId]=(lifecycle[e.abilityId]||0)+1;
   const pressure=e.type==='dreamMirror'?e.mirrorProgressDelta:e.type==='chainChange'?e.dominationDelta:
     ['bloodChange','infection','nemesisObjective'].includes(e.type)?e.amount:e.type==='bossAbility'?e.appliedDangerDelta:0;
   if(pressure>0){const source=`${e.type}: ${e.origin||e.reason||e.abilityId||e.actionId?.replace(/^intent_\d+_\d+_|:objective$/g,'')||'unknown'}`;pressureSources[source]=(pressureSources[source]||0)+pressure;}
   if(e.type==='nemesisObjective'){
    const key=e.actionId?.replace(/^intent_\d+_\d+_|:objective$/g,'')||e.type,o=objectives[key]||={success:0,failure:0,unclassified:0};
    if(Number(e.amount)>0)o.failure++;else o.success++;
   }
   if(e.type==='bossAbility'||e.type==='natureThreat'||e.type==='dominatrixOrder'||e.type==='daughterPassive'){
    const key=e.abilityId||e.sourceAbilityId||e.threatType||e.orderType||e.type;
    const o=objectives[key]||={success:0,failure:0,unclassified:0};
    if(e.success===true||e.exposureSuccess===true||['obeyed','fulfilled','success','succeeded','repelled'].includes(e.status))o.success++;
    else if(e.success===false||e.exposureSuccess===false||['disobeyed','failed','failure'].includes(e.status))o.failure++;
    else if(!Array.isArray(e.crimsonMarks))o.unclassified++;
    if(Array.isArray(e.crimsonMarks)){o.success+=e.crimsonMarks.filter(v=>v.status==='success').length;o.failure+=e.crimsonMarks.filter(v=>v.status==='failed').length;}
    for(const sub of e.objectives||[]){const target=objectives['daughter_'+sub.type]||={success:0,failure:0,unclassified:0};if(sub.status==='success')target.success++;else if(sub.status==='failed')target.failure++;else target.unclassified++;}
   }
  }
  if(!r.victory){const tail=raw.events.filter(e=>e.type==='bossAbility').at(-1);const key=tail?.abilityId||'no_ability';terminalAssociations[key]=(terminalAssociations[key]||0)+1;}
  for(const c of raw.reviewCases){caseCounts[c.category]=(caseCounts[c.category]||0)+1;
   if(cases.filter(v=>v.boss===boss&&v.policy===policy&&v.category===c.category).length<3)cases.push({boss,policy,seed:r.seed,rawFile:r.rawFile,...c});
  }
 }
 out.policies[policy]={n:rs.length,wins,losses:loss.length,botWinRate:rs.length?wins/rs.length:null,botWinCI95:ci(wins,rs.length),bossWinRate:rs.length?loss.length/rs.length:null,bossWinCI95:ci(loss.length,rs.length),
 reasons:count(loss.map(r=>r.reason)),turns:stats(rs.map(r=>r.turns)),rounds:stats(rs.map(r=>r.rounds)),phases:count(rs.map(r=>r.maxPhase)),hpAtLoss:stats(loss.map(r=>r.hp)),
 nearlyDead:loss.filter(r=>r.hp/r.initialHp<=.1).map(r=>({seed:r.seed,hp:r.hp,initialHp:r.initialHp,reason:r.reason})),
 damage:Object.fromEntries(Object.keys(rs[0]?.damage||{}).map(k=>[k,stats(rs.map(r=>r.damage[k]))])),
 dead:stats(rs.map(r=>r.deadTaken)),canastras:Object.fromEntries(['suja','limpa','real','asas'].map(k=>[k,stats(rs.map(r=>r.finalCounts[k]))])),
 items:count(rs.flatMap(r=>r.itemsUsed.map(i=>i.item))),itemCount:stats(rs.map(r=>r.itemsUsed.length)),objectives,terminalAssociations,pressureSources,lifecycle,
 wall:stats(rs.map(r=>r.elapsedMs)),totalWall:sum(rs,r=>r.elapsedMs),cpu:stats(rs.map(r=>r.cpuMs)),planning:stats(rs.flatMap(r=>r.decisionTimes)),turnProcessing:stats(rs.flatMap(r=>r.turnTimes)),
 specialActivations:sum(rs,r=>r.specialActivations),specialPointsUnused:stats(rs.map(r=>r.specialChargesUnused)),caseCounts};
 }
 analyses.push(out);
}
const result={input,status:m.status,audit,analyses,cases,notes:['Wilson 95% CIs; BOT win rate is not human win rate.','Terminal ability is temporal association, not proven causation.','Only structured success/status counts as classified objective.','Review cases are candidates, not automatically strategic errors.']};
const target=input.replace(/\.json$/,'.analysis.json');writeFileSync(target,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({audit,byBoss:analyses.map(a=>({boss:a.boss,pairs:a.validPairs,outcomes:a.pairedOutcomes,before:a.policies.before.wins,after:a.policies.after.wins,reasons:a.policies.after.reasons,nearDead:a.policies.after.nearlyDead.length,ms:a.policies.after.wall.mean}))},null,2));
