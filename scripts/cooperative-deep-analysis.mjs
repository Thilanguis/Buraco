import{readFileSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';
import{createHash}from'node:crypto';
import{auditCooperativeDecision}from'../js/boss/boss-bot-strategy.js';
import{isBossCardNaturalInSequence}from'../js/boss/boss-engine.js';
const file=process.argv[2]||'docs/metrics/cooperative-deep-10.json',m=JSON.parse(readFileSync(file)),sum=(a,f)=>a.reduce((n,r)=>n+(f(r)||0),0),stats=a=>{a=a.sort((a,b)=>a-b);return{mean:sum(a,v=>v)/a.length,median:a[Math.floor(a.length/2)],p95:a[Math.min(a.length-1,Math.floor(a.length*.95))],max:a.at(-1)};};
const valid=r=>r.complete&&!r.error&&!r.processFailure&&!r.errors.some(e=>e.level!=='terminal'),result={source:file,validPairs:0,invalid:[],byBoss:[],audits:[]},samples=new Map();
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
result.provenance={inputSha256:digest(file),reference:'Current bounded heuristic auditor, independent of the observed policy in each row',
  hashes:Object.fromEntries(['scripts/cooperative-deep-analysis.mjs','js/boss/boss-bot-strategy.js','js/boss/boss-engine.js'].map(path=>[path,digest(path)]))};
for(const boss of m.bosses){const rs=m.rows.filter(r=>r.bossId===boss),paired=[];
 for(const seed of new Set(rs.map(r=>r.seed))){const p=rs.filter(r=>r.seed===seed);if(p.length===2&&p.every(valid)&&p[0].deckHash===p[1].deckHash){paired.push(...p);result.validPairs++;}else result.invalid.push({boss,seed,rows:p});}
 const b={boss,policies:{},changed:[]};
 for(const policy of ['before','after']){const a=paired.filter(r=>r.policy===policy);if(!a.length)continue;
 b.policies[policy]={n:a.length,wins:a.filter(r=>r.victory).length,damage:sum(a,r=>r.damage.mainAttack),auxiliary:sum(a,r=>r.damage.auxiliaryAttack),healing:sum(a,r=>r.damage.bossHealing),dead:sum(a,r=>r.deadTaken),
 kinds:Object.fromEntries(['suja','limpa','real','asas'].map(k=>[k,sum(a,r=>r.finalCounts[k])])),hpLoss:stats(a.filter(r=>!r.victory).map(r=>r.hp)),
 reasons:Object.fromEntries([...new Set(a.filter(r=>!r.victory).map(r=>r.reason))].map(k=>[k,a.filter(r=>!r.victory&&r.reason===k).length])),
 decisions:Object.fromEntries(Object.keys(a[0].decisions).map(k=>[k,sum(a,r=>r.decisions[k])])),planning:stats(a.flatMap(r=>r.decisionTimes)),wall:sum(a,r=>r.elapsedMs),special:sum(a,r=>r.specialActivations)};
 const observed={stockPurchases:0,discardPurchases:0,playedWildcards:0,playedJokers:0,naturalTwos:0,cleanCanastrasDirtied:0,itemsUsed:sum(a,r=>r.itemsUsed.length),
   turns:sum(a,r=>r.turns),bossObjectives:{},specialPointsAtEnd:stats(a.map(r=>r.specialChargesUnused||0)),deathsByResource:{}};
 for(const r of a){
   const raw=JSON.parse(gunzipSync(readFileSync(r.rawFile))),board=[],seen=new Set();
   for(const action of raw.actions){
     if(!action?.id||seen.has(action.id))continue;seen.add(action.id);
     if(action.type==='drawStock')observed.stockPurchases++;
     if(['drawDiscard','drawDiscardFechado'].includes(action.type))observed.discardPurchases++;
     const cards=action.cards||action.discardPresentation?.meldCards||[],m=action.meldIndex??action.discardPresentation?.meldIndex;
     if(m==null||!cards.length)continue;
     const after=[...(board[m]||[]),...cards];
     for(const card of cards){const natural=isBossCardNaturalInSequence(after,card.id);
       if(card.joker)observed.playedJokers++;
       if(card.joker||String(card.rank)==='2'&&!natural)observed.playedWildcards++;
       else if(String(card.rank)==='2')observed.naturalTwos++;
     }
     board[m]=after;
   }
   observed.cleanCanastrasDirtied+=raw.events.filter(e=>e.type==='bossDamage'&&['limpa','real','asas'].includes(e.oldKind)&&e.newKind==='suja').length;
   for(const e of raw.events.filter(e=>['bossAbility','natureThreat','dominatrixOrder','nemesisObjective','dreamMirror'].includes(e.type))){
     const key=[e.type,e.abilityId||e.threatType||'',e.status||'resolved'].join(':');observed.bossObjectives[key]=(observed.bossObjectives[key]||0)+1;
   }
 }
 b.policies[policy].observed=observed;
 if(!process.argv.includes('--audit'))continue;
 for(const r of a){const raw=JSON.parse(gunzipSync(readFileSync(r.rawFile)));
 for(const d of raw.decisions){const choice=d.decision.planning.mirrorChoice?d.decision.alternatives[0]:d.decision.alternatives.find(r=>r.score>0);
 const category=choice?.diagnostics.sacrifice>=650?'clean-sacrifice':choice?.diagnostics.wildSpent?'wildcard':!choice?'hold':'natural';
 const key=`${boss}:${policy}:${category}:${d.state.boss.phase}`;
 if(!samples.has(key)){
   const times=new Set(raw.events.filter(e=>e.turn===d.turn).map(e=>e.at)),actor=d.state.players[d.player].id;
   const laterCardIds=raw.actions.filter(a=>a?.playerId===actor&&times.has(a.ts)&&['meldExtend','meldNew'].includes(a.type)).flatMap(a=>(a.cards||[]).map(c=>c.id));
   samples.set(key,{boss,seed:r.seed,policy,turn:d.turn,state:d.state,choice,category,rawFile:r.rawFile,laterCardIds});
 }
 }}
 }
 for(const seed of new Set(paired.map(r=>r.seed))){const a=paired.find(r=>r.seed===seed&&r.policy==='before'),z=paired.find(r=>r.seed===seed&&r.policy==='after');if(a.victory!==z.victory)b.changed.push({seed,before:a.victory,after:z.victory});}
 result.byBoss.push(b);
}
for(const s of samples.values()){
 const decision=await auditCooperativeDecision(s.state,s.state.currentPlayer,s.choice);
 const first=decision.bestEvaluated?.plan?.[0];
 const handledLaterSameTurn=!!first&&first.cardIds.every(id=>s.laterCardIds.includes(id));
 result.audits.push({...s,audit:decision,handledLaterSameTurn});
}
writeFileSync(file.replace('.json','.analysis.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({validPairs:result.validPairs,invalid:result.invalid.length,byBoss:result.byBoss,auditClasses:Object.fromEntries([...new Set(result.audits.map(r=>r.audit.classification))].map(k=>[k,result.audits.filter(r=>r.audit.classification===k).length]))},null,2));
