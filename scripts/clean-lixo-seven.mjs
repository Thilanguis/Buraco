import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const policy=process.argv.includes('--before')?'before':'after';
if(policy==='before')await import('../tests/clean-lixo-before-loader.mjs');
const{BossBuracoBot}=await import('../boss-bot.js');
const{rankBossDiscardPickups}=await import('../js/boss/boss-bot-strategy.js');
const{fixtureEngine}=await import('../tests/boss-cooperative-fixture.mjs');
const{purchaseConsequence,stripOutcome}=await import('../tests/buraco-strategy-oracle.mjs');
const{classifyBossMeldKind,normalizeBossState}=await import('../js/boss/boss-engine.js');
const prior=JSON.parse(readFileSync('docs/metrics/clean-lixo-seven-before.json')).rows;
const cases=JSON.parse(readFileSync('docs/metrics/buraco-strategy-cases.json')).rows.filter(r=>r.source.costlyPurchase),rows=[];
if(cases.length!==7)throw Error('Expected seven original costly purchases');
for(const c of cases){const s=structuredClone(c.state),i=s.currentPlayer;normalizeBossState(s);const p=s.players[i],team=s.teams[p.teamId],e=fixtureEngine(s);
 const intent=BossBuracoBot.evaluateDiscard(s,p.hand,team,e,{}),out=intent?purchaseConsequence(s,i,intent):null;
 const chosen=intent?rankBossDiscardPickups(s,i).find(r=>JSON.stringify(r.intent)===JSON.stringify(intent)):null;
 const m=intent?.action==='extend'?intent.meldIndex:null;
 const old=prior.find(r=>r.id===c.id),oldM=old?.intent?.meldIndex;
 rows.push({id:c.id,boss:s.boss.id,seed:c.source.seed,turn:c.source.turn,purchase:intent?'Lixo':'Monte',intent:intent||null,
  originalKind:m==null?null:classifyBossMeldKind(team.melds[m]),originalLength:m==null?null:team.melds[m].length,
  resultingKind:m==null||!out?.legal?null:out.kinds[m],immediateHpDamage:out?.legal?s.boss.hp-out.hp:null,
  immediateVictory:out?.legal?out.win:null,exception:chosen?.diagnostics.cleanLixoProtection?.exception||null,
  emergencyProof:chosen?.diagnostics.objective?{lossWithout:chosen.diagnostics.objective.lossWithoutAction,lossAfter:chosen.diagnostics.objective.lossAfterAction}:null,
  emergency:{danger:s.boss.danger,bloom:s.boss.bloom,bars:s.boss.chainsByPlayer},
  outcome:out?stripOutcome(out):null,stockOutcomeUnknown:!intent,
  investigation:process.argv.includes('--investigate')?{
   ownHand:p.hand,board:team.melds,discard:s.discard,stockCount:s.stock.length,deadTaken:s.deadChunksTaken,
   oldPurchase:old?.intent,oldConstruction:team.melds[oldM],oldGain:{cards:old?.outcome?.quoteCount,immediateDamage:old?.immediateHpDamage},
   preservingLegalPickups:rankBossDiscardPickups(s,i).filter(r=>!r.diagnostics.sacrifice).map(r=>({intent:r.intent,quote:r.quote,score:r.score,diagnostics:r.diagnostics}))
  }:undefined});
}
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const output=process.argv.find(a=>a.startsWith('--output='))?.slice(9)||`docs/metrics/clean-lixo-seven-${policy}.json`;
writeFileSync(output,JSON.stringify({policy,scope:'Observable seven-state replay. Stock damage remains unknown.',
 hashes:Object.fromEntries(['tests/fixtures/clean-lixo-before-strategy.txt','tests/fixtures/clean-lixo-before-class.txt','js/boss/boss-bot-strategy.js'].map(p=>[p,sha(p)])),rows},null,2));
console.log(JSON.stringify(rows.map(({boss,seed,turn,purchase,originalKind,originalLength,resultingKind,immediateHpDamage})=>({boss,seed,turn,purchase,originalKind,originalLength,resultingKind,immediateHpDamage})),null,2));
