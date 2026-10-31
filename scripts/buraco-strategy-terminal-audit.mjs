import{readFileSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';
import{consequence}from'../tests/buraco-strategy-oracle.mjs';
import{isBossCardNaturalInSequence,isValidBossSequence}from'../js/boss/boss-engine.js';
import{hasPendingBossMirrorChoice}from'../js/boss/boss-bot-strategy.js';
const input=JSON.parse(readFileSync('docs/metrics/buraco-strategy-battles-final.json')),rows=[];
for(const battle of input.rows){
 const raw=JSON.parse(gunzipSync(readFileSync(battle.rawFile)));let states=0,missed=0,waste=0,skippedMirror=0,checks=0;
 for(const d of raw.decisions){
  const s=d.state,i=d.player,p=s.players[i];if(hasPendingBossMirrorChoice(s,i)){skippedMirror++;continue;}
  const selected=d.decision.alternatives.find(a=>a.diagnostics?.immediateVictory||a.score>0),move=selected?.plan[0];
  const actual=consequence(s,i,move?[move]:[]);if(!actual.legal)continue;states++;
  const spendsJoker=!!move?.cardIds.some(id=>p.hand.some(c=>c.id===id&&c.joker));
  if(actual.win&&!spendsJoker)continue;
  let witness=null,localChecks=0;
  for(let m=0;m<s.teams[p.teamId].melds.length&&!witness;m++)for(const c of p.hand){
   const after=[...s.teams[p.teamId].melds[m],c];
   if(c.joker||!isBossCardNaturalInSequence(after,c.id)||!isValidBossSequence(after))continue;
   if(localChecks>=24)break;localChecks++;checks++;
   const alternative=consequence(s,i,[{meldIndex:m,cardIds:[c.id]}]);if(alternative.legal&&alternative.win){witness={meldIndex:m,cardIds:[c.id]};break;}
  }
  if(witness){if(!actual.win)missed++;if(spendsJoker)waste++;}
 }
 rows.push({boss:battle.bossId,seed:battle.seed,policy:battle.policy,states,checks,skippedMirror,
  missedCertifiedNaturalFinish:missed,avoidableJokerInCertifiedFinish:waste});
}
const summary=Object.fromEntries(['before','after'].map(policy=>[policy,Object.fromEntries(['states','checks','skippedMirror','missedCertifiedNaturalFinish','avoidableJokerInCertifiedFinish']
 .map(key=>[key,rows.filter(r=>r.policy===policy).reduce((n,r)=>n+r[key],0)]))]));
writeFileSync('docs/metrics/buraco-strategy-terminal-audit.json',JSON.stringify({scope:'Bounded single-natural terminal audit of recorded decisions, not a count of all wasted wildcards or all missed extensions. No hidden mirror choice is resolved.',summary,rows},null,2));
console.log(JSON.stringify(summary,null,2));
