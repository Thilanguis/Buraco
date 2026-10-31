import { readFileSync, writeFileSync } from 'node:fs';
const read = name => JSON.parse(readFileSync(`docs/metrics/${name}.analysis.json`));
const names=process.argv.slice(2);
if(!names.length)names.push('cooperative-deep-final-holdout-15');
const cohorts=names.map(read);
const audits = a => ({samples:a.audits.length, flags:a.audits.filter(x=>x.audit.classification==='planning-opportunity').length,
  unhandled:a.audits.filter(x=>x.audit.classification==='planning-opportunity'&&!x.handledLaterSameTurn)
    .map(x=>({boss:x.boss,seed:x.seed,turn:x.turn,policy:x.policy,gain:x.audit.bestEvaluated.score-(x.audit.chosen?.scoreUnderReference||0)}))});
const rows = cohorts[0].byBoss.map(d => {
  const policies={};
  for(const policy of ['before','after']) {
    const samples=cohorts.map(c=>c.byBoss.find(b=>b.boss===d.boss).policies[policy]),sum=key=>samples.reduce((n,x)=>n+x[key],0);
    policies[policy]={n:sum('n'),wins:sum('wins'),damage:sum('damage'),auxiliary:sum('auxiliary'),healing:sum('healing'),dead:sum('dead'),
      kinds:Object.fromEntries(['suja','limpa','real','asas'].map(k=>[k,samples.reduce((n,x)=>n+x.kinds[k],0)])),
      observed:Object.fromEntries(['stockPurchases','discardPurchases','playedWildcards','naturalTwos','cleanCanastrasDirtied','itemsUsed','turns']
        .map(k=>[k,samples.reduce((n,x)=>n+x.observed[k],0)]))};
  }
  return {boss:d.boss,policies,changed:cohorts.flatMap(c=>c.byBoss.find(b=>b.boss===d.boss).changed)};
});
const report={scope:'Final frozen policy; fresh holdout 403301–403315 by default. Other input cohorts must be labelled separately.',sources:names,
  validPairs:cohorts.reduce((n,c)=>n+c.validPairs,0),invalid:cohorts.reduce((n,c)=>n+c.invalid.length,0),rows,
  audits:Object.fromEntries(cohorts.map((c,i)=>[names[i],audits(c)]))};
writeFileSync('docs/metrics/cooperative-deep-final-summary.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
