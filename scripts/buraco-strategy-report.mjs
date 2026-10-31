import{readFileSync,writeFileSync}from'node:fs';
const read=n=>JSON.parse(readFileSync('docs/metrics/'+n+'.json'));
const before=read('buraco-strategy-before'),after=read('buraco-strategy-after'),battles=read('buraco-strategy-battles-final.analysis');
if(before.casesSha256!==after.casesSha256)throw Error('Different battery manifests');
const rows=before.rows.map(b=>{
 const a=after.rows.find(a=>a.id===b.id);if(!a)throw Error('Missing case '+b.id);
 return {id:b.id,split:b.split,category:b.category,source:b.source,classificationBefore:b.classification,classificationAfter:a.classification,
  corrected:b.classification==='demonstrable-error'&&a.classification!=='demonstrable-error',
  regression:b.classification!=='demonstrable-error'&&a.classification==='demonstrable-error',
  proofBefore:b.proof,proofAfter:a.proof};
});
const count=(a,p)=>a.filter(p).length;
const summary={scope:'Counts of independently certified errors, not heuristic accuracy. Repeated controlled variants are one error family.',
 casesSha256:before.casesSha256,n:rows.length,real:count(rows,r=>r.source.kind==='replay'),
 corrected:count(rows,r=>r.corrected),regressions:count(rows,r=>r.regression),
 bySplit:Object.fromEntries(['development','validation'].map(split=>[split,{n:count(rows,r=>r.split===split),
   errorsBefore:count(rows,r=>r.split===split&&r.classificationBefore==='demonstrable-error'),errorsAfter:count(rows,r=>r.split===split&&r.classificationAfter==='demonstrable-error'),
   debatable:count(rows,r=>r.split===split&&r.classificationAfter==='debatable')}])),
 byCategory:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>[c,{n:count(rows,r=>r.category===c),corrected:count(rows,r=>r.category===c&&r.corrected),regressions:count(rows,r=>r.category===c&&r.regression)}])),
 battles:{validPairs:battles.validPairs,invalid:battles.invalid.length,byBoss:battles.byBoss},rows};
writeFileSync('docs/metrics/buraco-strategy-summary.json',JSON.stringify(summary,null,2));
console.log(JSON.stringify({n:summary.n,real:summary.real,corrected:summary.corrected,regressions:summary.regressions,bySplit:summary.bySplit},null,2));
