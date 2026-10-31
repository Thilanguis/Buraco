// Small paired regression through real app methods, not a difficulty study.
import {installExperimentHooks}from'../scripts/canastra-hp-loader.mjs';
installExperimentHooks({system:'current'}); // Observe only: no damage/HP overrides.
const {battle}=await import('../scripts/canastra-hp-battle.mjs');
const arg=process.argv.find(a=>a.startsWith('--seeds='));
const seeds=(arg?arg.slice(8):'290001,290002').split(',').map(Number),rows=[];
for(const bossId of ['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu'])for(const seed of seeds){
 const start=performance.now();
 try{
  const r=await battle(bossId,seed);
  rows.push({bossId,seed,complete:r.complete,victory:r.victory,reason:r.reason,turns:r.turns,phase:r.phase,maxPhase:r.maxPhase,
   initialHp:r.initialHp,hp:r.hp,danger:r.danger,deadTaken:r.deadTaken,deckHash:r.deckHash,finalCounts:r.finalCounts,
   damage:r.damage,itemsUsed:r.itemsUsed.length,errors:r.errors,elapsedMs:performance.now()-start});
 }catch(e){rows.push({bossId,seed,complete:false,error:e.message,elapsedMs:performance.now()-start});}
}
console.log(JSON.stringify({scope:'12 attempts per policy, real app/motor/BOT; not human win-rate',rows},null,2));
