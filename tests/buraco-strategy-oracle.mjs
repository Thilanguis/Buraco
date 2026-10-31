// Test-only consequence comparator. No teamFutureValue/strategyValue/score.
import * as rules from '../js/boss/boss-engine.js';
import {bossObservableState} from '../js/game/bot-planner.js';
import {simulateBossMove,projectBossTurnExit} from '../js/boss/boss-bot-strategy.js';
import {BOSS_DAMAGE_BY_KIND}from'../js/boss/bosses/banker.js';
export const moveKey=m=>`${m.meldIndex??'new'}:${m.cardIds.slice().sort().join(',')}`;
export function consequence(state,index,plan=[],discardId=null){
 let s=bossObservableState(state,index);const original=s.players[index],initial=structuredClone(s),spent=[];
 for(const move of plan){const next=simulateBossMove(s,index,move);if(!next)return {legal:false};s=next;spent.push(...move.cardIds);
  if(s.boss.defeated||s.boss.result||!s.players[index].hand.length)break;}
 const exit=projectBossTurnExit(s,index);if(!exit.legal)return {legal:false};s=exit.state;let deadCards=exit.deadCards;
 if(discardId&&!s.boss.result&&!s.boss.defeated){const p=s.players[index],c=p.hand.find(c=>c.id===discardId);
  if(!c||discardId===s.pickedDiscardCardId||rules.isBossCardBlocked(s,p.id,c.id,'discard'))return {legal:false};
  p.hand=p.hand.filter(x=>x.id!==c.id);s.discard.push(c);rules.notifyBossCardDiscarded(s,p.id,c);
  const after=projectBossTurnExit(s,index);if(!after.legal)return {legal:false};s=after.state;deadCards+=after.deadCards;
 }
 // Only our real deadline. Never assume the partner passes or knows a card.
 if(!s.boss.result&&!s.boss.defeated&&discardId)rules.completeBossPlayerTurn(s,original.id,{deferNextBossTurn:true});
 const entities=b=>Object.fromEntries((b.combatEntities||[]).map(e=>[e.id,['alive','persistent'].includes(e.status)?e.hp:0]));
 const board=s.teams[original.teamId].melds,kinds=board.map(rules.classifyBossMeldKind);
 const wilds=m=>m.filter(c=>c.joker||c.forceWild||String(c.rank)==='2'&&!rules.isBossCardNaturalInSequence(m,c.id)).length;
 const lost=initial.teams[original.teamId].melds.map((m,i)=>({index:i,before:rules.classifyBossMeldKind(m),after:kinds[i]}))
  .filter(x=>['limpa','real','asas'].includes(x.before)&&!['limpa','real','asas'].includes(x.after));
 const hand=s.players[index].hand;
 return {legal:true,win:s.boss.defeated||s.boss.result?.victory===true,loss:s.boss.result?.victory===false,
  hp:s.boss.hp,protection:s.boss.bloodLinkProtection||0,entities:entities(s.boss),
  danger:s.boss.id==='matriarca_esmeralda'?s.boss.bloom:s.boss.danger,bars:s.boss.chainsByPlayer||{},
  kinds,naturalEligible:board.map(m=>wilds(m)===0),cleanLost:lost,handIds:hand.map(c=>c.id).sort(),spentIds:spent.slice().sort(),
  wildSpent:spent.filter(id=>board.some(m=>m.some(c=>c.id===id)&&wilds(m)&&m.some(c=>c.id===id&&(c.joker||c.forceWild||String(c.rank)==='2'&&!rules.isBossCardNaturalInSequence(m,c.id))))).length,
  morto:deadCards,knownContinuations:hand.flatMap(c=>board.map((m,i)=>rules.isValidBossSequence([...m,c])?`${i}:${c.id}`:null).filter(Boolean)),
  intent:s.boss.currentIntent?.payload||null,effects:s.boss.effects||[],state:s};
}
export function proofBetter(a,b){
 if(!a?.legal||!b?.legal)return null;
 if(a.win&&!b.win)return 'canonical-victory';
 if(!a.loss&&b.loss)return 'canonical-deadline-survival';
 // Identical physical spending/retained cards; never call unlike resource
 // exchanges global dominance just because an evaluator assigns a bigger score.
 if(JSON.stringify(a.spentIds)!==JSON.stringify(b.spentIds)||JSON.stringify(a.handIds)!==JSON.stringify(b.handIds))return null;
 if(a.loss||b.win||a.hp>b.hp||a.protection>b.protection||a.danger>b.danger||a.cleanLost.length>b.cleanLost.length||a.wildSpent>b.wildSpent||a.morto<b.morto)return null;
 if(b.naturalEligible.some((v,i)=>v&&!a.naturalEligible[i]))return null;
 if(b.knownContinuations.some(k=>!a.knownContinuations.includes(k)))return null;
 if(Object.keys({...a.entities,...b.entities}).some(k=>(a.entities[k]||0)>(b.entities[k]||0)))return null;
 if(Object.keys({...a.bars,...b.bars}).some(k=>(a.bars[k]||0)>(b.bars[k]||0)))return null;
 if(JSON.stringify(a.intent)!==JSON.stringify(b.intent)||JSON.stringify(a.effects)!==JSON.stringify(b.effects))return null;
 const tier={simple:0,suja:1,limpa:2,real:3,asas:4};
 if(b.kinds.some((kind,i)=>(tier[a.kinds[i]]??0)<tier[kind]))return null;
 return a.hp<b.hp||a.protection<b.protection||a.cleanLost.length<b.cleanLost.length?'same-resources-canonical-dominance':null;
}
export function stripOutcome({state,...o}){return o;}
export function capitalEvidence(state,index){
 const publicState=bossObservableState(state,index),p=publicState.players[index];
 return publicState.teams[p.teamId].melds.map((base,m)=>{
  const kind=rules.classifyBossMeldKind(base),natural=base.every(c=>!c.joker&&!c.forceWild&&rules.isBossCardNaturalInSequence(base,c.id));
  let s=structuredClone(publicState),path=[];
  // A witness, not an exhaustive search and not a promise of unknown draws.
  if(natural&&s.hasDrawnThisTurn)for(let n=0;n<14;n++){
   let next=null,move=null;
   for(const c of s.players[index].hand){
    const after=[...s.teams[p.teamId].melds[m],c];
    if(c.joker||c.forceWild||!rules.isBossCardNaturalInSequence(after,c.id))continue;
    const probe=simulateBossMove(s,index,{meldIndex:m,cardIds:[c.id]});
    if(probe){next=probe;move={meldIndex:m,cardIds:[c.id]};break;}
   }
   if(!next)break;s=next;path.push(move);if(s.boss.defeated||s.boss.result||!s.players[index].hand.length)break;
  }
  const afterKind=rules.classifyBossMeldKind(s.teams[p.teamId].melds[m]);
  return {meldIndex:m,length:base.length,kind,natural,
   remainingTierBonusUpperBound:natural?Math.max(0,BOSS_DAMAGE_BY_KIND.asas-(BOSS_DAMAGE_BY_KIND[kind]||0)):0,
   knownPath:path,knownAfterKind:afterKind,knownIncrementalBonus:Math.max(0,(BOSS_DAMAGE_BY_KIND[afterKind]||0)-(BOSS_DAMAGE_BY_KIND[kind]||0)),
   uncertainty:publicState.stock.length+(publicState.deadPiles||[]).reduce((n,p)=>n+p.length,0)+publicState.players.filter((_,i)=>i!==index).reduce((n,p)=>n+p.hand.length,0)};
 });
}
export function purchaseConsequence(state,index,intent){
 const s=bossObservableState(state,index),p=s.players[index];
 const ids=intent.handIndexes.map(j=>p.hand[j]?.id),m=intent.action==='extend'?intent.meldIndex:null;
 const quote=rules.quoteBossDiscardPickup(s,p.id,{meldIndex:m,handCardIds:ids});if(!quote.allowed)return {legal:false};
 const top=s.discard.at(-1),taken=s.discard.splice(-quote.count);p.hand.push(...taken);s.hasDrawnThisTurn=true;
 rules.notifyBossDiscardTaken(s,p.id,taken);
 const move={meldIndex:m,cardIds:[...ids,top.id]},next=simulateBossMove(s,index,move);if(!next)return {legal:false};
 rules.notifyBossPurchaseCompleted(next,p.id);
 const result=consequence(next,index,[]);result.spentIds=move.cardIds.slice().sort();result.quoteCount=quote.count;
 const after=next.teams[p.teamId].melds[m??s.teams[p.teamId].melds.length];
 result.wildSpent=after.filter(c=>move.cardIds.includes(c.id)&&(c.joker||c.forceWild||String(c.rank)==='2'&&!rules.isBossCardNaturalInSequence(after,c.id))).length;
 return result;
}
