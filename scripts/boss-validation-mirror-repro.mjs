import{readFileSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';
import{installExperimentHooks}from'./canastra-hp-loader.mjs';installExperimentHooks({system:'current'});
const {isValidBossSequence,validateBossMeldPlay}=await import('../js/boss/boss-engine.js');
const m=JSON.parse(readFileSync('docs/metrics/boss-validation-1200.json'));let found;
for(const r of m.rows.filter(r=>r.bossId==='nehelenia'&&r.policy==='after'&&r.complete)){
 const raw=JSON.parse(gunzipSync(readFileSync(r.rawFile)));
 for(const c of raw.reviewCases){const s=c.state,intent=s.boss.currentIntent;if(intent?.abilityId!=='mirrored_meld')continue;
  const player=s.players[c.player],index=intent.payload.meldIndex,base=s.teams[player.teamId].melds[index];
  for(const card of player.hand){if(!isValidBossSequence([...base,card]))continue;
   const validation=validateBossMeldPlay(s,player.id,[card]);if(!validation.allowed&&validation.message.includes('escolha primeiro')){
    found={boss:r.bossId,seed:r.seed,turn:c.turn,player:c.player,rawFile:r.rawFile,meldIndex:index,cardId:card.id,validation,state:s,decision:c.decision};break;}}
  if(found)break;
 }if(found)break;
}
if(!found){
 const {battle}=await import('./canastra-hp-battle.mjs');
 for(const seed of [401001,401002,401003]){const r=await battle('nehelenia',seed,{trace:true});
  for(const c of r.decisions){const s=c.state,intent=s.boss.currentIntent;if(intent?.abilityId!=='mirrored_meld')continue;
   const player=s.players[c.player],index=intent.payload.meldIndex,base=s.teams[player.teamId].melds[index];
   for(const card of player.hand){if(!isValidBossSequence([...base,card]))continue;const validation=validateBossMeldPlay(s,player.id,[card]);
    if(!validation.allowed&&validation.message.includes('escolha primeiro')){found={boss:'nehelenia',seed,turn:c.turn,player:c.player,meldIndex:index,cardId:card.id,validation,state:s,decision:c.decision,source:'separate deterministic diagnostic replay; not added to statistical sample'};break;}}
   if(found)break;
  }if(found)break;
 }
}
if(!found)throw Error('No recorded mirror reproduction');
writeFileSync('docs/metrics/boss-validation-mirrored-meld-repro.json',JSON.stringify(found,null,2));
console.log(JSON.stringify({seed:found.seed,turn:found.turn,player:found.player,cardId:found.cardId,message:found.validation.message}));
