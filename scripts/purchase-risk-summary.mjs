import{readFileSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';
const m=JSON.parse(readFileSync('docs/metrics/purchase-risk-replays.json')),rows=[];
const raw=r=>JSON.parse(gunzipSync(readFileSync(r.rawFile)));
const sig=a=>JSON.stringify([a?.type,a?.playerId,a?.card?.id,a?.cards?.map(c=>c.id),a?.meldIndex,a?.discardPresentation]);
const purchases=(actions)=>{const seen=new Set();let stock=0,discard=0;for(const a of actions){if(!a?.id||seen.has(a.id))continue;seen.add(a.id);
 if(a.type==='drawStock')stock+=a.count||1;
 if(a.type==='drawDiscardFechado')discard+=(a.discardPresentation?.cards?.length||0)+1;
 }return {stock,discard};};
for(const b of m.rows.filter(r=>r.policy==='before')){
 const a=m.rows.find(r=>r.policy==='after'&&r.bossId===b.bossId&&r.seed===b.seed);if(!a||!a.complete||!b.complete||a.deckHash!==b.deckHash)throw Error('Invalid pair');
 const x=raw(b),y=raw(a);let n=0;while(n<Math.min(x.actions.length,y.actions.length)&&sig(x.actions[n])===sig(y.actions[n]))n++;
 const action=x.actions[n],eventTurns=new Set(x.events.filter(e=>e.at===action?.ts).map(e=>e.turn));
 const states=x.turnStates.filter(s=>s.players[s.currentPlayer].id===action?.playerId&&eventTurns.has(s.turnNumber));
 const first=states.length===1?states[0]:null;
 const summarize=(r,t)=>({victory:r.victory,reason:r.reason,turns:r.turns,remainingTurns:first?r.turns-first.turnNumber:null,
   hp:r.hp,damage:r.damage,dead:r.deadTaken,stockRemaining:r.stock,kinds:r.finalCounts,purchases:purchases(t.actions),
   purchasesFromDivergence:purchases(t.actions.slice(n)),
   dirtied:t.events.filter(e=>e.type==='bossDamage'&&['limpa','real','asas'].includes(e.oldKind)&&e.newKind==='suja').length,
   evolutions:r.evolution,penalties:t.events.filter(e=>Number(e.appliedDangerDelta)>0||Number(e.bloomApplied)>0)
 });
 rows.push({boss:b.bossId,seed:b.seed,firstDivergence:{actionIndex:n,turn:first?.turnNumber??null,before:action,after:y.actions[n],observableState:first},before:summarize(b,x),after:summarize(a,y)});
}
writeFileSync('docs/metrics/purchase-risk-summary.json',JSON.stringify({executions:m.rows.length,pairs:rows.length,scope:'Full paired trajectories; downstream metrics are observed outcomes, not information supplied to the planner.',rows},null,2));
for(const r of rows)console.log(JSON.stringify({boss:r.boss,seed:r.seed,turn:r.firstDivergence.turn,before:r.before,after:r.after},(k,v)=>['evolutions','penalties','damage'].includes(k)?undefined:v));
