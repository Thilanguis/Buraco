import{readFileSync,writeFileSync}from'node:fs';
const m=JSON.parse(readFileSync('docs/metrics/boss-balance-current-60.json'));
if(m.status!=='finished'||m.rows.length!==60)throw Error('Run has not finished');
const mean=(rs,f)=>rs.reduce((n,r)=>n+(f(r)||0),0)/rs.length;
const rows=m.bosses.map(boss=>{const all=m.rows.filter(r=>r.bossId===boss),rs=all.filter(r=>r.complete&&!r.error&&!r.processFailure&&!r.errors?.some(e=>e.level!=='terminal'));
 return{boss,attempted:all.length,completed:rs.length,invalid:all.filter(r=>!rs.includes(r)),hp:rs[0]?.initialHp,
 bossWins:rs.filter(r=>!r.victory).length,botWins:rs.filter(r=>r.victory).length,
 finalCanastras:Object.fromEntries(['suja','limpa','real','asas'].map(k=>[k,rs.reduce((n,r)=>n+r.finalCounts[k],0)])),
 reachedPerGame:Object.fromEntries(['suja','limpa','real','asas'].map(k=>[k,mean(rs,r=>r.reachedCounts[k])])),
 aaDistribution:Object.fromEntries([0,1,2].map(k=>[k===2?'2+':k,rs.filter(r=>k===2?r.finalCounts.asas>=2:r.finalCounts.asas===k).length])),
 mainDamageMean:mean(rs,r=>r.damage.mainAttack),daggerMean:mean(rs,r=>r.damage.dagger),auxDamageMean:mean(rs,r=>r.damage.auxiliaryAttack),
 healingMean:mean(rs,r=>r.damage.bossHealing),daughterHealingMean:mean(rs,r=>r.damage.daughterHealing),absorbedMean:mean(rs,r=>r.damage.absorbed),
 remainingHpMean:mean(rs,r=>r.hp),deadMean:mean(rs,r=>r.deadTaken),turnsMean:mean(rs,r=>r.turns),
 reasons:Object.fromEntries([...new Set(rs.map(r=>r.reason))].map(k=>[k,rs.filter(r=>r.reason===k).length])),
 stockAtEndMean:mean(rs,r=>r.stock),resourceAtEndMean:mean(rs,r=>r.danger),
 };});
const result={scope:m.scope,seeds:m.seeds,attempted:60,completed:rows.reduce((n,r)=>n+r.completed,0),rows};
writeFileSync('docs/metrics/boss-balance-current-summary.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
