import{readFileSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';
const read=n=>JSON.parse(readFileSync('docs/metrics/'+n+'.json'));
const b=read('clean-lixo-activation-before'),a=read('clean-lixo-activation-after'),m=read('clean-lixo-battles');
const changes=a.rows.filter(r=>{const old=b.rows.find(o=>o.boss===r.boss&&o.seed===r.seed&&o.turn===r.turn);return JSON.stringify(old?.intent)!==JSON.stringify(r.intent);});
const pairs=[];for(const x of m.rows.filter(r=>r.policy==='before')){const y=m.rows.find(r=>r.bossId===x.bossId&&r.seed===x.seed&&r.policy==='after');
 const raw=r=>JSON.parse(gunzipSync(readFileSync(r.rawFile)));
 pairs.push({boss:x.bossId,seed:x.seed,committedActionsIdentical:JSON.stringify(raw(x).actions)===JSON.stringify(raw(y).actions)});
}
const result={scope:'Candidate rejections reconstructed on identical observed after-policy turn-start states, not a runtime callback counter. Effective decision changes checked separately against committed action traces.',
 states:a.rows.length,rejectedCandidates:a.rows.reduce((n,r)=>n+r.blocked.length,0),statesWithRejection:a.rows.filter(r=>r.blocked.length).length,
 changedPurchases:changes.length,changedAdvancedSacrifices:changes.filter(r=>b.rows.find(o=>o.boss===r.boss&&o.seed===r.seed&&o.turn===r.turn)?.advancedSacrifice&&!r.advancedSacrifice).length,
 changes,rejections:a.rows.filter(r=>r.blocked.length),pairs};
writeFileSync('docs/metrics/clean-lixo-summary.json',JSON.stringify(result,null,2));console.log(JSON.stringify({states:result.states,rejectedCandidates:result.rejectedCandidates,changedPurchases:result.changedPurchases,avoided:result.changedAdvancedSacrifices,identicalPairs:pairs.filter(p=>p.committedActionsIdentical).length}));
