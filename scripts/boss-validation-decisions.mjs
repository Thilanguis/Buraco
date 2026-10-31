import{readFileSync,writeFileSync}from'node:fs';
import{bossContinuationMoves,planBossTurn}from'../js/boss/boss-bot-strategy.js';
import{isBossCardNaturalInSequence}from'../js/boss/boss-engine.js';
const path=process.argv[2]||'docs/metrics/boss-validation-1200.analysis.json',a=JSON.parse(readFileSync(path)),out=[];
for(const c of a.cases.filter(c=>c.policy==='after')){
 const s=c.state,i=s.players.findIndex(p=>p.id===s.players[s.currentPlayer].id),p=s.players[i];
 const natural=bossContinuationMoves(s,i,{maxChecks:1000,limit:100}).filter(m=>m.meldIndex!=null&&m.cardIds.every(id=>{
  const card=p.hand.find(v=>v.id===id),after=[...s.teams[p.teamId].melds[m.meldIndex],...p.hand.filter(v=>m.cardIds.includes(v.id))];
  return !card.joker&&!card.forceWild&&(card.rank!=='2'||isBossCardNaturalInSequence(after,id));
 }));
 const d=await planBossTurn(s,i,natural,{maxNodes:0}),chosen=c.decision.alternatives.find(r=>r.score>0);
 out.push({boss:c.boss,seed:c.seed,turn:c.turn,category:c.category,rawFile:c.rawFile,state:c.state,
   chosen:chosen||null,naturalAlternative:d.best?{plan:d.best.plan,score:d.best.score,diagnostics:d.best.diagnostics}:null,
   positiveNaturalMissed:!chosen&&!!d.best,
   naturalDominatesWildcard:!!chosen?.diagnostics.wildSpent&&!!d.best&&d.best.score>chosen.score+.01});
}
writeFileSync(path.replace('.analysis.json','.decisions.json'),JSON.stringify({scope:'Directed audit of sampled observable decision states; positive score is heuristic evidence, not proof of an optimal match outcome.',rows:out},null,2));
console.log(JSON.stringify(out.filter(r=>r.positiveNaturalMissed||r.naturalDominatesWildcard).map(({state,...r})=>r),null,2));
