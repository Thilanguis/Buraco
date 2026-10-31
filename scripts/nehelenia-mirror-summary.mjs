import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const m=JSON.parse(readFileSync('docs/metrics/nehelenia-mirror-100.json')),sum=(rs,f)=>rs.reduce((n,r)=>n+(f(r)||0),0),stats=a=>{a=a.sort((a,b)=>a-b);return{mean:sum(a,v=>v)/a.length,median:a[Math.floor(a.length/2)],p95:a[Math.min(a.length-1,Math.floor(a.length*.95))],max:a.at(-1)};};
const summary={pairs:0,invalid:[],deckMismatch:[],policies:{},changed:[]};
for(let seed=402001;seed<=402100;seed++){
 const p=m.rows.filter(r=>r.seed===seed);if(p.length!==2||p.some(r=>!r.complete||r.error||r.processFailure||r.errors.some(e=>e.level!=='terminal'))){summary.invalid.push({seed,rows:p});continue;}
 if(p[0].deckHash!==p[1].deckHash){summary.deckMismatch.push(seed);continue;}summary.pairs++;
 const a=p.find(r=>r.policy==='before'),b=p.find(r=>r.policy==='after');if(a.victory!==b.victory)summary.changed.push({seed,before:a.victory,after:b.victory});
}
for(const policy of ['before','after']){
 const rs=m.rows.filter(r=>r.policy===policy),loss=rs.filter(r=>!r.victory),mirrors=rs.map(r=>r.mirrored);
 summary.policies[policy]={n:rs.length,wins:rs.filter(r=>r.victory).length,losses:loss.length,
  reasons:Object.fromEntries([...new Set(loss.map(r=>r.reason))].map(k=>[k,loss.filter(r=>r.reason===k).length])),
  mirrored:Object.fromEntries(Object.keys(mirrors[0]).map(k=>[k,sum(mirrors,r=>r[k])])),
  finalMirrorPoints:stats(rs.map(r=>r.danger*20)),damage:stats(rs.map(r=>r.damage.mainAttack)),hpAtLoss:stats(loss.map(r=>r.hp)),
  turns:stats(rs.map(r=>r.turns)),planning:stats(rs.flatMap(r=>r.decisionTimes)),wall:stats(rs.map(r=>r.elapsedMs))};
}
summary.hashesMatch=Object.entries(m.hashes).every(([p,h])=>createHash('sha256').update(readFileSync(p)).digest('hex')===h);
writeFileSync('docs/metrics/nehelenia-mirror-summary.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
