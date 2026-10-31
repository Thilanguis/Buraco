// Directed paired decisions, not simulated full battles or human win rates.
// Optional output file is written by the shell capturing stdout, not game state.
import {BossBuracoBot}from'../boss-bot.js';
import * as strategy from'../js/boss/boss-bot-strategy.js';
import {scenario,card,fixtureEngine}from'./boss-cooperative-fixture.mjs';
import {classifyBossMeldKind}from'../js/boss/boss-engine.js';
const bosses=['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu'];
const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const run=(id,rs,suit='♣')=>rs.map((r,i)=>card(`${id}:${i}`,r,suit));
BossBuracoBot.paceBetweenActions=async()=>{};
const rows=[];
for(const bossId of bosses)for(const phase of [1,2,3])for(const kind of ['natural-final','keep-clean','dead-route','large-pickup','horizon']){
 const seed=29000+bosses.indexOf(bossId)*100+phase*10;
 const s=scenario({bossId,stock:20+seed%20});s.boss.seed=seed;s.boss.phase=phase;
 s.teams[0].melds=[run('table',ranks.slice(0,8))];
 s.players[0].hand=[card('nine','9','♣'),card('reserve','K','♦'),card('spare','Q','♥')];
 const engine=fixtureEngine(s),start=performance.now(),cpu=process.cpuUsage();let chosen=null,nodes=0,details=null;
 engine.recordCooperativePlan=d=>{nodes+=d.planning.nodes;details=d.alternatives[0]?.diagnostics;};
 if(kind==='natural-final')await BossBuracoBot.processDiscard(0,1,engine);
 else if(kind==='keep-clean'){
  s.players[0].hand.unshift({id:'wild',rank:'JOKER',joker:true});
  const moves=[{meldIndex:0,cardIds:['wild']},{meldIndex:0,cardIds:['nine']}];
  const ranked=strategy.rankBossMoves(s,0,moves);chosen=ranked.find(r=>r.score>0)?.move||null;
  details=ranked[0]?.diagnostics;
 }else if(kind==='dead-route'){
  s.teams[0].melds=[run('clean',['3','4','5','6','7','8','9']),run('short',['3','4','5','6','7','8'],'♥')];
  s.players[0].hand=[{id:'wild',rank:'JOKER',joker:true},card('ten','10','♣'),card('nine','9','♥')];
  s.deadPiles=[run('unseen',ranks.slice(0,11),'♠'),[]];
  const moves=[{meldIndex:0,cardIds:['wild'],followups:[{meldIndex:0,cardIds:['ten']},{meldIndex:1,cardIds:['nine']}]},
   {meldIndex:0,cardIds:['ten'],followups:[{meldIndex:1,cardIds:['wild']},{meldIndex:1,cardIds:['nine']}]}];
  if(strategy.planBossTurn){const d=await strategy.planBossTurn(s,0,moves,{maxNodes:12});chosen=d.best?.move||null;details=d.best?.diagnostics;nodes=d.planning.nodes;}
  else{const r=strategy.rankBossMoves(s,0,moves).find(r=>r.score>0);chosen=r?.move||null;details=r?.diagnostics;}
 }else if(kind==='horizon'){
  s.players[0].hand.push(card('ten','10','♣'),card('jack','J','♣'));
  const moves=[{meldIndex:0,cardIds:['nine']}];
  if(strategy.planBossTurn){const d=await strategy.planBossTurn(s,0,moves,{maxNodes:12});chosen=d.best?.move;details=d.best?.diagnostics;nodes=d.planning.nodes;}
  else{const d=strategy.rankBossMoves(s,0,moves)[0];chosen=d?.move;details=d?.diagnostics;}
 }else{
  s.teams[0].melds=[];s.hasDrawnThisTurn=false;s.players[0].hand=[card('a','3','♣'),card('b','4','♣'),card('keep','K','♦')];
  s.discard=[...run('received',['6','7','8','9','10','J','Q','K']),card('top','5','♣')];
  const p=strategy.rankBossDiscardPickups(s,0)[0];chosen=p?.intent;details=p?.diagnostics;
 }
 const usedCpu=process.cpuUsage(cpu);
 rows.push({seed,bossId,phase,kind,elapsedMs:performance.now()-start,cpuMs:(usedCpu.user+usedCpu.system)/1000,nodes,chosen,diagnostics:details,
  naturalPlayed:s.teams[0].melds.some(m=>m.some(c=>c.id==='nine')),
  clean:s.teams[0].melds.filter(m=>['limpa','real','asas'].includes(classifyBossMeldKind(m))).length,
  ...engine.metrics,discardId:s.discard.at(-1)?.id||null});
}
const times=rows.map(r=>r.elapsedMs).sort((a,b)=>a-b);
const cpuTimes=rows.map(r=>r.cpuMs).sort((a,b)=>a-b);
console.log(JSON.stringify({scope:'90 directed paired decisions; no full battles; no human win-rate',
 summary:{cases:rows.length,naturalPlayed:rows.filter(r=>r.kind==='natural-final'&&r.naturalPlayed).length,
  dirtyChosen:rows.filter(r=>r.chosen?.cardIds?.[0]==='wild').length,deadAccessPlans:rows.filter(r=>r.diagnostics?.deadCards>0).length,
  damage:rows.reduce((n,r)=>n+r.damage,0),nodes:rows.reduce((n,r)=>n+r.nodes,0),
  medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.floor(times.length*.95)],maxMs:times.at(-1),
  medianCpuMs:cpuTimes[Math.floor(cpuTimes.length/2)],p95CpuMs:cpuTimes[Math.floor(cpuTimes.length*.95)]},rows},null,2));
