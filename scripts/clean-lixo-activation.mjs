import{readFileSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';
const before=process.argv.includes('--before');if(before)await import('../tests/clean-lixo-before-loader.mjs');
const{BossBuracoBot}=await import('../boss-bot.js');const{rankBossDiscardPickups}=await import('../js/boss/boss-bot-strategy.js');
const{fixtureEngine}=await import('../tests/boss-cooperative-fixture.mjs');
const{classifyBossMeldKind}=await import('../js/boss/boss-engine.js');
const input=JSON.parse(readFileSync('docs/metrics/clean-lixo-battles.json')),rows=[];
for(const b of input.rows.filter(b=>b.policy==='after')){
 const raw=JSON.parse(gunzipSync(readFileSync(b.rawFile)));
 for(const s of raw.turnStates){if(s.hasDrawnThisTurn)continue;const i=s.currentPlayer,p=s.players[i],blocked=[];
 const intent=BossBuracoBot.evaluateDiscard(s,p.hand,s.teams[p.teamId],fixtureEngine(s),{});
 const ranked=rankBossDiscardPickups(s,i,{onCleanProtection:e=>blocked.push(e)});
 const chosen=intent?ranked.find(r=>JSON.stringify(r.intent)===JSON.stringify(intent)):null;
 const m=intent?.action==='extend'?intent.meldIndex:null,base=m==null?[]:s.teams[p.teamId].melds[m];
 rows.push({boss:b.bossId,seed:b.seed,turn:s.turnNumber,intent:intent||null,kind:classifyBossMeldKind(base),length:base.length,
  advancedSacrifice:base.length>=10&&['limpa','real','asas'].includes(classifyBossMeldKind(base))&&(chosen?.diagnostics.sacrifice||0)>0,
  exception:chosen?.diagnostics.cleanLixoProtection?.exception||null,blocked});
 }
}
writeFileSync(`docs/metrics/clean-lixo-activation-${before?'before':'after'}.json`,JSON.stringify({scope:'Counterfactual replay of identical observed after-policy turn-start states; candidate rejections and selected decision changes counted separately',rows},null,2));
console.log({rows:rows.length,blocked:rows.reduce((n,r)=>n+r.blocked.length,0),decisionsWithRejection:rows.filter(r=>r.blocked.length).length});
