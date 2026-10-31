import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const policy=process.argv.includes('--before')?'before':'after';
if(policy==='before')await import('../tests/buraco-strategy-before-loader.mjs');
const {BossBuracoBot}=await import('../boss-bot.js');
const strategy=await import('../js/boss/boss-bot-strategy.js');
const rules=await import('../js/boss/boss-engine.js');
const {fixtureEngine}=await import('../tests/boss-cooperative-fixture.mjs');
const {consequence,purchaseConsequence,capitalEvidence,proofBetter,stripOutcome,moveKey}=await import('../tests/buraco-strategy-oracle.mjs');
class Fast extends BossBuracoBot{
 static async cooperativeYield(){} static async paceBetweenActions(){}
}
const casesPath='docs/metrics/buraco-strategy-cases.json',cases=JSON.parse(readFileSync(casesPath)).rows,rows=[];
const realNow=Date.now;
for(const c of cases){
 const s=structuredClone(c.state),i=s.currentPlayer;rules.normalizeBossState(s);
 const logicalNow=Number(s.boss.currentIntent?.intentAppliedAt||s.boss.currentIntent?.intentAnnouncedAt)||1000;Date.now=()=>logicalNow+1;
 const p=s.players[i],before=JSON.stringify(s),engine=fixtureEngine(s);let decision=null,chosenMove=null;
 const start=performance.now();let selected={},alternatives=[],classification='debatable',proof=null;
 if(c.stage==='purchase'){
  const intent=Fast.evaluateDiscard(s,p.hand,s.teams[p.teamId],engine,{});
  const actual=intent?purchaseConsequence(s,i,intent):null;
  selected={action:intent?'discard-pickup':'stock',intent:intent||null,consequence:actual?stripOutcome(actual):null};
  alternatives=strategy.rankBossDiscardPickups(s,i,{maxCandidates:128}).slice(0,24).map(r=>({action:'discard-pickup',intent:r.intent,quote:r.quote,
    consequence:stripOutcome(purchaseConsequence(s,i,r.intent)),evidence:'canonical top quote; stock outcome intentionally unknown',diagnostics:r.diagnostics}));
  if(actual&&!actual.legal)classification='legality-error';
  else if(actual){const better=alternatives.find(a=>a.consequence.quoteCount===actual.quoteCount&&proofBetter(a.consequence,actual));
    if(better){classification='demonstrable-error';proof={reason:proofBetter(better.consequence,actual),alternative:better.intent};}}
 }else if(c.stage==='discard'){
  const ranked=strategy.rankBossDiscards(s,i);selected={action:'discard',cardId:ranked[0]?.cardId};
  const actual=ranked[0]?consequence(s,i,[],ranked[0].cardId):{legal:false};selected.consequence=stripOutcome(actual);
  alternatives=ranked.slice(0,20).map(r=>({cardId:r.cardId,consequence:stripOutcome(consequence(s,i,[],r.cardId)),diagnostics:r.diagnostics}));
  if(!actual.legal)classification='legality-error';
  else {const superior=alternatives.find(a=>proofBetter(a.consequence,actual));if(superior){classification='demonstrable-error';proof={reason:proofBetter(superior.consequence,actual),alternative:superior.cardId};}}
 }else{
  engine.recordCooperativePlan=d=>decision=d;
  engine.executeMeldNew=async(_i,indexes)=>{chosenMove={meldIndex:null,cardIds:indexes.map(j=>p.hand[j].id)};return false;};
  engine.executeMeldExtend=async(_i,m,indexes)=>{chosenMove={meldIndex:m,cardIds:indexes.map(j=>p.hand[j].id)};return false;};
  await Fast.processCooperativeBossMelds(i,engine);
  const path=chosenMove?(decision?.alternatives.find(a=>moveKey(a.plan[0])===moveKey(chosenMove))?.plan||[chosenMove]):[];
  const actual=consequence(s,i,path),first=consequence(s,i,chosenMove?[chosenMove]:[]);
  selected={action:chosenMove?'contribute':'hold',plan:path,first:stripOutcome(first),consequence:stripOutcome(actual),diagnostics:decision?.alternatives.find(a=>a.plan?.length&&chosenMove&&moveKey(a.plan[0])===moveKey(chosenMove))?.diagnostics};
  const candidates=[...(decision?.alternatives||[]).map(a=>a.plan[0]),
   ...strategy.bossContinuationMoves(s,i,{maxChecks:360,limit:24}),...strategy.bossSupplementalMoves(s,i,{maxChecks:180,limit:16})];
  const unique=[...new Map(candidates.map(m=>[moveKey(m),m])).values()];
  alternatives=unique.map(move=>({move,consequence:stripOutcome(consequence(s,i,[move]))})).filter(a=>a.consequence.legal);
  // Win now is independently certified; a suffix requiring more executions is
  // not an immediate victory, even if its heuristic score is higher.
  const winning=alternatives.find(a=>a.consequence.win&&!first.win);
  const dominating=alternatives.find(a=>proofBetter(a.consequence,actual));
  if(!actual.legal&&chosenMove)classification='legality-error';
  else if(winning||dominating){classification='demonstrable-error';proof={reason:winning?'missed-immediate-victory':proofBetter(dominating.consequence,actual),alternative:(winning||dominating).move};}
  else if(first.win)classification='certified-immediate-victory';
 }
 if(JSON.stringify(s)!==before)throw Error('Decision mutated observable state: '+c.id);
 rows.push({id:c.id,split:c.split,category:c.category,source:c.source,stage:c.stage,capitalBefore:capitalEvidence(s,i),selected,alternatives,classification,proof,
  justification:proof?'Witness verified through canonical transitions: '+proof.reason:classification==='certified-immediate-victory'?'The executed first contribution wins canonically without another action.':
   c.stage==='purchase'?'No certified dominance among known legal purchases; stock identities/results remain unknown.':'No provably superior comparable outcome found in the bounded set; unlike capital/resource exchanges remain debatable, not correct by default.',
  planningMs:decision?.planning.elapsedMs??null,auditElapsedMs:performance.now()-start});
 if(rows.length%24===0)console.log(`${policy}: ${rows.length}/${cases.length}`);
}
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
Date.now=realNow;
const result={policy,casesSha256:hash(casesPath),definition:'Independent canonical consequences; debatable is not an error. Win-now compared to the actually executed first action, not a hypothetical suffix.',
 evaluatedSources:policy==='before'?['tests/fixtures/buraco-strategy-before.txt','tests/fixtures/buraco-class-before.txt']:['js/boss/boss-bot-strategy.js','boss-bot.js'],
 hashes:Object.fromEntries(['js/boss/boss-bot-strategy.js','boss-bot.js','js/boss/boss-engine.js','scripts/buraco-strategy-battery.mjs','tests/buraco-strategy-oracle.mjs'].map(p=>[p,hash(p)])),
 baselineHashes:Object.fromEntries(['tests/fixtures/buraco-strategy-before.txt','tests/fixtures/buraco-class-before.txt','tests/buraco-strategy-before-loader.mjs'].map(p=>[p,hash(p)])),
 summary:Object.fromEntries(['development','validation'].map(split=>[split,{n:rows.filter(r=>r.split===split).length,
  classes:Object.fromEntries([...new Set(rows.map(r=>r.classification))].map(k=>[k,rows.filter(r=>r.split===split&&r.classification===k).length]))}])),rows};
writeFileSync(`docs/metrics/buraco-strategy-${policy}.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result.summary));
