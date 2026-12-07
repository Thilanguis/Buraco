// Strategy only. All legality, damage and deadline outcomes stay in the engine.
import { bossObservableState, bossStockOpportunityValue, cooperativeHandValue, cooperativeHandMarginals, planPairIndexesWithTop } from '../game/bot-planner.js';
import { isCombatEntityAlive } from './boss-combat.js';
import { hasUnspentCastleItem } from './dimitrescu-castle.js';
import { BOSS_DAMAGE_BY_KIND } from './bosses/banker.js';
import { classifyMeldForUi, normalizePlayedMeld } from '../game/played-meld.js';
import { applyBossMeldTransition, classifyBossMeldKind, isValidBossSequence,
  isBossCardNaturalInSequence, completeBossPlayerTurn, notifyBossCardDiscarded,
  quoteBossDiscardPickup, notifyBossDiscardTaken, notifyBossPurchaseCompleted,
  isBossCardBlocked, canBossUseMeld, canBossCreateMeld, isBossMeldLocked,
  getBossNeheleniaPriorities, getBossCombatPriorities, getBossNaturePriorities,
  getBossDimitrescuPriorities, getBossDominatrixPriorities, normalizeBossState, applyBossFinalStrike,
  validateBossMeldPlay, applyBossDeadTaken, resolveNeheleniaMirroredMeldChoice, getBossSpecialUseStatus,
  getBossVaultQuote, getCooperativeReinforcementStatus, prepareCooperativeReinforcement,
  resolveCooperativeReinforcement, quoteBossFinalStrike, forecastMatriarchCollectiveRound } from './boss-engine.js';

// Internal states have already crossed bossObservableState's JSON boundary.
// Clone every mutable array/object without serializing the same history and
// cards for each branch. No shared mutable cache survives a decision/yield.
function copy(s) {
  if(s===null || typeof s!=='object')return s;
  if(Array.isArray(s))return s.map(copy);
  const result={};for(const key of Object.keys(s))result[key]=copy(s[key]);return result;
}
const wild = (c, meld) => c.joker || c.forceWild || (String(c.rank) === '2' && !isBossCardNaturalInSequence(meld, c.id));
export function knownNaturalDevelopment(s,i,{minimumLength=7}={}) {
  const p=s.players[i],board=s.teams[p.teamId].melds,used=new Set();let value=0;
  const indexes=board.map((_,m)=>m).sort((a,b)=>board[b].length-board[a].length);
  for(const m of indexes){const base=board[m];if(base.length<minimumLength||base.some(c=>wild(c,base))||!canBossUseMeld(s,p.id,m)||isBossMeldLocked(s,p.teamId,m))continue;
    let after=base.slice(),added=[];
    for(let pass=0;pass<14;pass++){
      const c=p.hand.find(c=>!used.has(c.id)&&!added.includes(c.id)&&!hasUnspentCastleItem(s,c.id)&&!isBossCardBlocked(s,p.id,c.id,'play')
        &&isValidBossSequence([...after,c])&&!wild(c,[...after,c]));
      if(!c||p.hand.length-used.size-added.length<=1)break;added.push(c.id);after=[...after,c];
    }
    const delta=Math.max(0,BOSS_DAMAGE_BY_KIND[classifyBossMeldKind(after)]-BOSS_DAMAGE_BY_KIND[classifyBossMeldKind(base)]);
    if(delta){added.forEach(id=>used.add(id));value+=delta*.65/(1+added.length/4);}
  }return value;
}

// Offline/optional diagnostics; best means best in the evaluated, bounded set,
// never a claim to exhaustive optimal play. No live mutation or UI side effect.
export async function auditCooperativeDecision(state,i,chosen=null,candidates=[]) {
  const s=bossObservableState(state,i),before=JSON.stringify(s);
  const reference=[...bossContinuationMoves(s,i,{maxChecks:480,limit:40}),
    ...bossSupplementalMoves(s,i,{maxChecks:240,limit:16})];
  const moves=[...(chosen?.plan || [] ).slice(0,1),...candidates,...reference];
  const evaluated=await planBossTurn(s,i,moves,{depth:6,maxNodes:32,extendedSearch:true});
  const baseline=deadlineProjection(s,i),selected=chosen?.plan?.length?projectedMovePath(s,i,chosen.plan):null;
  const selectedValue=selected?deadlineProjection(selected.next,i).value-baseline.value+selected.naturalBonus-selected.wildcardPenalty:0;
  return {scope:'bounded reference candidates; heuristic comparison, not proof of optimality',
    chosen:chosen?{plan:chosen.plan,scoreUnderReference:selectedValue,diagnostics:chosen.diagnostics}:null,
    bestEvaluated:evaluated.alternatives[0]||null,holdScore:0,referenceCandidates:reference.length,
    classification:chosen?.plan?.[0]?.mirrorChoice?'canonical-choice':chosen&&!selected?'legality':
      (evaluated.best?.score||0)>Math.max(0,selectedValue)+.01?'planning-opportunity':'no-dominance-found',
    knownNaturalDevelopment:knownNaturalDevelopment(s,i),stateUnchanged:JSON.stringify(s)===before};
}
export function inspectCooperativeSpecial(state,i) {
  const actor=state.players[i];
  // Canonical actor policy deliberately forbids bots. Never impersonate the
  // human, strip isBot/name flags, or grant a test-only activation exception.
  const choices=state.players.filter(p=>p.teamId===actor.teamId).map(p=>({recipientId:p.id,
    ...getBossSpecialUseStatus(copy(state),{actorId:actor.id,recipientId:p.id})}));
  return {actorId:actor.id,choices,automaticAllowed:choices.some(c=>c.allowed)};
}
export function bossSupplementalMoves(state,botIndex,{maxChecks=120,limit=8}={}) {
  const p=state.players[botIndex],board=state.teams[p.teamId].melds,rows=new Map();let checks=0;
  const add=(meldIndex,ids)=>{
    if(++checks>maxChecks)return false;
    const cards=ids.map(id=>p.hand.find(c=>c.id===id)),base=board[meldIndex] || [];
    if(cards.some(c=>!c || isBossCardBlocked(state,p.id,c.id,'play')))return false;
    const after=[...base,...cards];if(!isValidBossSequence(after))return false;
    const move={meldIndex,cardIds:ids};
    rows.set(moveKey(move),{move,rough:teamFutureValue([after])-teamFutureValue([base])+cards.length*8
      -wildcardCost(state,botIndex,move,cards,after).total});return true;
  };
  const existing=Math.floor(maxChecks/2),quota=Math.max(1,Math.floor(existing/Math.max(1,board.length)));
  for(let m=0;m<board.length&&checks<existing;m++){
    const suit=board[m].find(c=>!c.joker&&String(c.rank)!=='2')?.suit;
    const cards=p.hand.slice().sort((a,b)=>Number(b.suit===suit)-Number(a.suit===suit)||Number(!!a.joker)-Number(!!b.joker));
    for(const c of cards.slice(0,quota)){if(checks>=existing)break;add(m,[c.id]);}
  }
  // Rank windows avoid exhausting a raw triple scan on one suit/hand prefix.
  if(canBossCreateMeld(state,p.id)){
    const low=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],wilds=p.hand.filter(c=>c.joker||String(c.rank)==='2');
    outer:for(const order of [low,[...low.slice(1),'A']])for(let k=0;k<=order.length-3;k++)for(const suit of ['♠','♦','♣','♥']){
      const bags=order.slice(k,k+3).map(rank=>p.hand.filter(c=>!c.joker&&String(c.rank)===rank&&c.suit===suit).slice(0,2));
      for(const missing of [-1,0,1,2]){
        const options=bags.map((bag,j)=>j===missing?wilds:bag);if(options.some(a=>!a.length))continue;
        for(const a of options[0])for(const b of options[1])for(const c of options[2]){
          if(checks>=maxChecks)break outer;if(new Set([a.id,b.id,c.id]).size===3)add(null,[a.id,b.id,c.id]);
        }
      }
    }
  }
  const sorted=[...rows.values()].sort((a,b)=>b.rough-a.rough||moveKey(a.move).localeCompare(moveKey(b.move)));
  const diverse=[...sorted.filter(r=>r.move.meldIndex!=null).slice(0,2),...sorted.filter(r=>r.move.meldIndex==null).slice(0,2),...sorted];
  return [...new Map(diverse.map(r=>[moveKey(r.move),r])).values()].slice(0,limit).map(r=>r.move);
}
function deadHandCount(s,i) {
  const p=s.players[i],dead=new Set((s.boss.effects||[]).filter(e=>e.id==='nehelenia_fish_dead_card'&&e.playerId===p.id).map(e=>e.cardId));
  return p.hand.filter(c=>dead.has(c.id)).length;
}
export function cooperativeBossPriorities(state,botIndex) {
  const s=bossObservableState(state,botIndex),id=s.players[botIndex].id;
  return {combat:getBossCombatPriorities(s,id), other:[getBossNaturePriorities(s,id),
    getBossDimitrescuPriorities(s,id),getBossDominatrixPriorities(s,id),getBossNeheleniaPriorities(s,id)].filter(Boolean)};
}
export const prepareBossStrategyState = state => normalizeBossState(state);
// Accepting a future order is not proof we can fulfil it. Test known legal
// contributions, including safe exit and actual tier change. Unknown purchases
// retain a small chance rather than being treated as guaranteed useful cards.
export function bossOrderFeasibility(state,playerId,order) {
  const i=state.players.findIndex(p=>p.id===playerId);if(i<0)return .1;
  const s=bossObservableState(state,i),p=s.players[i],team=s.teams[p.teamId];
  // Older/incomplete diagnostic snapshots cannot prove either feasibility or
  // impossibility. Keep uncertainty instead of throwing or promising success.
  if(!team)return .5;
  s.boss.pendingChoices=[];
  const index=order.meldId ? team.melds.findIndex((_,m)=>s.boss.meldIdsByIndex?.[`${team.id}:${m}`]===order.meldId) : order.meldIndex;
  if(!team.melds[index])return .1;
  const tier={simple:0,suja:0,limpa:1,real:2,asas:3},before=tier[classifyBossMeldKind(team.melds[index])];
  for(const c of p.hand) {
    const next=simulateBossMove(s,i,{meldIndex:index,cardIds:[c.id]});
    if(next && (order.type!=='evolve_specific_meld'||tier[classifyBossMeldKind(next.teams[p.teamId].melds[index])]>before))return .9;
  }
  // Bridges and tier changes may need two known cards together.
  let checks=0;
  for(let a=0;a<p.hand.length-1&&checks<120;a++)for(let b=a+1;b<p.hand.length&&checks<120;b++) {
    checks++;
    const next=simulateBossMove(s,i,{meldIndex:index,cardIds:[p.hand[a].id,p.hand[b].id]});
    if(next && (order.type!=='evolve_specific_meld'||tier[classifyBossMeldKind(next.teams[p.teamId].melds[index])]>before))return .8;
  }
  return .1;
}
export function canFinishBossAfterMeld(state,botIndex,pendingMeld) {
  const s=bossObservableState(state,botIndex),p=s.players[botIndex],team=s.teams[p.teamId];
  const ids=new Set((pendingMeld || []).map(c=>c.id));
  const index=team.melds.findIndex(m=>m.length && m.every(c=>ids.has(c.id)));
  const move={meldIndex:index<0?null:index,cardIds:p.hand.filter(c=>ids.has(c.id)).map(c=>c.id)};
  return canFinishBossAfterMove(s,botIndex,move);
}
export function canFinishBossAfterMove(s,botIndex,move) {
  const next=simulateBossMove(s,botIndex,move);if(!next)return false;
  if(next.boss.defeated||next.boss.result)return next.boss.result?.victory ?? !!next.boss.defeated;
  applyBossFinalStrike(next,0,s.players[botIndex].id);
  return next.boss.result?.victory===true;
}
export function canBossBotEmptyHandAfterMove(state, botIndex, move) {
  const visible = bossObservableState(state, botIndex);
  const player = visible.players[botIndex];
  const next = simulateBossMove(visible, botIndex, move);
  if (!next || next.boss.result?.victory === false) return false;
  if (next.boss.defeated || next.boss.result?.victory) return true;
  return !!prepareCooperativeReinforcement(next, player.id, 'direct') || quoteBossFinalStrike(next, player.id)?.victory === true;
}

export function chooseBossBotFinish(state, playerId) {
  const index = state.players.findIndex(player => player.id === playerId);
  const visible = bossObservableState(state, index);
  const forecast = quoteBossFinalStrike(visible, playerId);
  if (forecast?.victory || !getCooperativeReinforcementStatus(visible, playerId).available) return 'final';
  const pending = visible.boss.reinforcement?.pending;
  if (forecast?.reborn && pending) {
    resolveCooperativeReinforcement(visible, { playerId, id:pending.id, choice:'reinforcement' });
    if (visible.boss.result?.victory === false) return 'final';
  }
  return 'reinforcement';
}
export function teamFutureValue(melds) {
  return (melds || []).reduce((sum, m) => {
    const kind = classifyBossMeldKind(m);
    return sum + ({simple:0, suja:12, limpa:75, real:160, asas:220}[kind] || 0)
      + (m.some(c => wild(c, m)) ? m.length : m.length * 4 + cleanRunPotential(m.length));
  }, 0);
}
// Opportunity weights, NOT damage: increasingly protect natural constructions
// near Real/Ás-a-Ás without making a wildcard an absolute prohibition.
function cleanRunPotential(length) {
  if(length>=14)return 200;
  if(length===13)return 150;
  if(length>=7)return (length-7)**2*3;
  return length===6?6:0;
}
function canReachDead(s,botIndex) {
  const team=s.players[botIndex].teamId;
  return (s.deadChunksTaken?.[team] || 0)<(s.deadChunksMax?.[team] ?? 1)
    && (s.deadPiles || []).some(p=>p.length);
}
function hasCleanFinish(s,botIndex) {
  return s.teams[s.players[botIndex].teamId].melds.some(m=>['limpa','real','asas'].includes(classifyMeldForUi(m).kind));
}
// Only observable clones enter here. Unknown Morto cards stay unknown and are
// never searched. Canonical Dead reactions still apply (e.g. Lady's curse).
export function projectBossTurnExit(state,botIndex) {
  return projectVisibleTurnExit(bossObservableState(state,botIndex),botIndex);
}
function projectVisibleTurnExit(state,botIndex,kind='direct') {
  const s=copy(state),p=s.players[botIndex];let deadCards=0, reinforcementCards=0;
  if(!p.hand.length && !s.boss.result && !s.boss.defeated) {
    if(canReachDead(s,botIndex)) {
      const pile=s.deadPiles.find(a=>a.length);
      deadCards=Math.min(11,pile.length);p.hand.push(...pile.splice(0,deadCards));
      s.deadChunksTaken ||= [];s.deadChunksTaken[p.teamId]=(s.deadChunksTaken[p.teamId] || 0)+1;
      applyBossDeadTaken(s);
    } else if(hasCleanFinish(s,botIndex)) {
      const pending = prepareCooperativeReinforcement(s,p.id,kind);
      if (pending) {
        const choice = chooseBossBotFinish(s,p.id);
        const outcome = resolveCooperativeReinforcement(s,{playerId:p.id,id:pending.id,choice});
        if (choice === 'reinforcement') reinforcementCards = outcome?.event.count || 0;
      } else applyBossFinalStrike(s,0,p.id);
    }
    else return {state:s,legal:false,deadCards:0};
  }
  return {state:s,legal:true,deadCards,reinforcementCards};
}
function health(s) {
  return Number(s.boss?.hp || 0) + Number(s.boss?.bloodLinkProtection || 0)
    + (s.boss?.combatEntities || []).filter(e=>['alive','persistent'].includes(e.status))
      .reduce((n, e) => n + Number(e.hp || 0) * .5, 0);
}
export function dangerCost(s) {
  if (s.boss?.result?.victory === false) return 100000;
  if (s.boss?.id === 'dominadora') {
    // Public fractional bars: four legacy chains = 50 points per cooperador.
    // Penalties/overflow are applied by the engine, never estimated here.
    const ratios = s.players.map(p => Math.max(0, Math.min(1,
      (Number(s.boss.chainsByPlayer?.[p.id]) || 0) / 4)));
    const team = ratios.reduce((sum, r) => sum + r, 0) / Math.max(1, ratios.length);
    return 300 * team + 800 * team ** 4
      + 100 * ratios.reduce((sum, r) => sum + r ** 4, 0) / Math.max(1, ratios.length);
  }
  const value = Number(s.boss?.id==='matriarca_esmeralda' ? s.boss.bloom : s.boss?.danger || 0);
  const max = Number(s.boss?.maxDanger || 100);
  return 300 * (value / max) + 800 * (value / max) ** 4;
}
function reserveWeight(s, stockSize = s.stock.length) {
  // Continuous scarcity, not a last-minute panic toggle; Mortos add runway.
  const dead = (s.deadPiles || []).reduce((n, p) => n + p.length, 0);
  return .25 + .75 * Math.min(1, (stockSize + dead * .5) / 30);
}
function reinforcementOpportunity(state, botIndex, count, kind) {
  if (!count) return 0;
  const partner = state.players.find((_, index) => index !== botIndex);
  // The hand projection already values the actual cards taken from the Lixo.
  const partnerNow = getCooperativeReinforcementStatus(state, partner?.id).count;
  const discard = state.discard.slice();
  discard.splice(discard.length - count - Number(kind === 'indirect'), count);
  const partnerAfter = getCooperativeReinforcementStatus({...state, discard}, partner?.id).count;
  return -(partnerNow - partnerAfter) * 5;
}
export function strategyValue(s, botIndex) {
  if (s.boss?.result?.victory === true || (s.boss?.defeated&&!s.boss?.result)) return 100000;
  const p = s.players[botIndex], melds = s.teams[p.teamId].melds;
  const dead=new Set((s.boss.effects || []).filter(e=>e.id==='nehelenia_fish_dead_card'&&e.playerId===p.id).map(e=>e.cardId));
  const mirrorClaws = s.boss.id === 'nehelenia'
    ? (s.boss.effects || []).filter(effect => effect.id === 'nehelenia_tiger_claw').length : 0;
  // Each unresolved Garra cancels at least one ordinary card's contribution
  // to direct damage. Use the same scale as the HP term.
  return -health(s) * .65 - mirrorClaws * 6.5 - dangerCost(s) + teamFutureValue(melds)
    + cooperativeHandValue(p.hand.filter(c=>!dead.has(c.id)), melds) * reserveWeight(s);
}
export function simulateBossMove(state, botIndex, move, {creditEligibleCardIds=null,cardOriginsById=null}={}) {
  const s = copy(state), p = s.players[botIndex], team = s.teams[p.teamId];
  const cards = move.cardIds.map(id => p.hand.find(c => c.id === id));
  if (cards.some(c => !c) || new Set(move.cardIds).size !== cards.length) return null;
  if (!validateBossMeldPlay(s,p.id,cards).allowed) return null;
  if (cards.some(c => isBossCardBlocked(s,p.id,c.id,'play'))) return null;
  if (move.meldIndex == null ? !canBossCreateMeld(s,p.id) :
    isBossMeldLocked(s,team.id,move.meldIndex) || !canBossUseMeld(s,p.id,move.meldIndex)) return null;
  const index = move.meldIndex ?? team.melds.length, before = team.melds[index] || [];
  const oldKind=classifyMeldForUi(before).kind;
  const next = [...before,...cards];
  normalizePlayedMeld(next);
  if (!isValidBossSequence(next)) return null;
  const newKind=classifyMeldForUi(next).kind;
  p.hand = p.hand.filter(c => !move.cardIds.includes(c.id));
  if (p.hand.length && !p.hand.some(c => c.id !== s.pickedDiscardCardId
    && !isBossCardBlocked(s,p.id,c.id,'discard'))) return null;
  team.melds[index] = next;
  if(p.hand.length<=1 && !canReachDead(s,botIndex) && !hasCleanFinish(s,botIndex))return null;
  const interdict=s._pendingBossEvent;
  const suppressDominatrixResistance=interdict?.type==='interdictDecision'&&interdict.decision==='disobey'
    && interdict.allowEvolution===true&&interdict.resistanceSuppressionConsumed!==true;
  applyBossMeldTransition(s,{teamId:team.id,playerId:p.id,meldIndex:index,
    oldKind,newKind,cardsAdded:cards,isNewMeld:move.meldIndex==null,suppressDominatrixResistance,
    creditEligibleCardIds,cardOriginsById});
  if(p.hand.length<=1 && !canReachDead(s,botIndex)) {
    if(s.boss.result?.victory===false)return null;
    if(!s.boss.defeated && !s.boss.result) {
      const offer = p.hand.length ? copy(s) : s;
      if (p.hand.length) {
        notifyBossCardDiscarded(offer,p.id,p.hand[0]);
        offer.discard.push(p.hand[0]);
      }
      const reinforcement = getCooperativeReinforcementStatus(offer,p.id,p.hand.length ? 'indirect' : 'direct');
      // An atomic closed-discard pickup has no legal discard before its meld.
      const isPickup = move.cardIds.some(id => cardOriginsById?.[id] === 'discard');
      const risksForcedFinish = p.hand.length === 0 && reinforcement.count === 1 && !isPickup;
      if ((!reinforcement.available || risksForcedFinish) && !quoteBossFinalStrike(s,p.id)?.victory
        && (!reinforcement.available || (canEndTurnByDiscarding(state,botIndex)
          && !projectOneCardReinforcementWin(projectVisibleTurnExit(s,botIndex).state,botIndex)))) return null;
    }
  }
  return s;
}
function discardOpportunity(s, botIndex, card) {
  if(s.boss.effects?.some(e=>e.id==='nehelenia_fish_dead_card'&&e.playerId===s.players[botIndex].id&&e.cardId===card.id))return 0;
  const intent=s.boss.currentIntent;
  if(s.boss.id==='nehelenia'&&intent?.abilityId==='fish_marked_card'&&intent.payload?.targetPlayerId===s.players[botIndex].id&&intent.payload.cardId===card.id)return 0;
  let opportunity = card.joker || String(card.rank) === '2' ? 50 * reserveWeight(s) : 0;
  for (const meld of s.teams[s.players[botIndex].teamId].melds) {
    const after = [...meld, card];
    if (isValidBossSequence(after)) opportunity = Math.max(opportunity,
      15 + Math.max(0, teamFutureValue([after]) - teamFutureValue([meld])));
  }
  return opportunity;
}

function projectDiscard(s, botIndex, card) {
  if(s.players[botIndex].hand.length===1 && !canReachDead(s,botIndex) && !hasCleanFinish(s,botIndex))return null;
  const next = copy(s), player = next.players[botIndex];
  const events=notifyBossCardDiscarded(next, player.id, card);
  const intent=next.boss.currentIntent;
  const keptLixoOpen=intent?.abilityId==='hawk_suit' && intent.payload?.targetPlayerId===player.id
    && intent.payload.discardedCardId===card.id && intent.payload.discardedCorrectSuit===true;
  player.hand = player.hand.filter(c => c.id !== card.id);
  next.discard.push(card);
  const orderPoints=events.filter(e=>e.type==='dominatrixOrder'&&e.orderType==='discard_suit')
    .reduce((sum,e)=>sum+e.dominationApplied,0);
  const projected=deadlineProjection(next,botIndex,{planDiscard:false,exitKind:'indirect'});
  const opportunity=discardOpportunity(s,botIndex,card);
  // Price the points actually charged by an order against the value of keeping
  // the card. The generic team risk greatly discounts an early personal order.
  const guarded=projected.state.boss.effects?.some(effect =>
    effect.id==='nehelenia_hawk_guarded_discard' && effect.cardId===card.id);
  const stockRunway=s.stock.length+(s.deadPiles || []).reduce((n,pile)=>n+pile.length,0);
  // This is a lost shared option for the next turn. Evaluate only the public
  // pile, capped because its top may not fit the unseen hand.
  const lixoBlockCost=guarded && !projected.state.boss.result
    ? Math.min(48, 4+cooperativeHandValue(next.discard,next.teams[player.teamId].melds)/4
      +Math.max(0,12-stockRunway)) : 0;
  const value=projected.value-opportunity-visibleDiscardAdjustment(s,botIndex,card)-12*orderPoints-lixoBlockCost;
  return {...projected,discardCardId:card.id,opportunity,orderPoints,keptLixoOpen,lixoBlockCost,value};
}

function canEndTurnByDiscarding(state, botIndex) {
  if (!state.hasDrawnThisTurn || state.partialDraw) return false;
  const player = state.players[botIndex];
  return player.hand.some(card => {
    if (card.id === state.pickedDiscardCardId || isBossCardBlocked(state,player.id,card.id,'discard')) return false;
    // Discarding can keep a reserve or take an indirect grant. Check real
    // penalties too, since ending the turn can itself lose the battle.
    const projected = projectDiscard(state,botIndex,card);
    return projected && projected.state.boss.result?.victory !== false;
  });
}

function projectOneCardReinforcementWin(state, botIndex) {
  if (state.boss.result?.victory || (state.boss.defeated && !state.boss.result)) return state;
  const player = state.players[botIndex];
  if (state.boss.result || player.hand.length !== 1) return null;
  const cardIds = [player.hand[0].id];
  for (const [meldIndex] of state.teams[player.teamId].melds.entries()) {
    const next = simulateBossMove(state,botIndex,{ meldIndex,cardIds });
    if (!next) continue;
    if (!next.boss.defeated && !next.boss.result) applyBossFinalStrike(next,0,player.id);
    if (next.boss.result?.victory || (next.boss.defeated && !next.boss.result)) return next;
  }
  return null;
}

function isTentacleTarget(s, botIndex) {
  const intent = s.boss.currentIntent;
  return s.boss.id === 'nemesis' && intent?.abilityId === 'infectious_tentacle'
    && intent.payload?.objectiveVersion === 2 && !intent.payload.resolved
    && intent.payload.targetPlayerId === s.players[botIndex].id;
}

function deadlineProjection(s, botIndex, { planDiscard = true, exitKind = 'direct' } = {}) {
  // app.js ends immediately on this canonical flag. Do not invent a later
  // punishment/heal after a contribution has already won the match.
  if(s.boss?.defeated&&!s.boss?.result)return {value:strategyValue(s,botIndex),state:s};
  if (s.boss?.result) return {value:strategyValue(s,botIndex),state:s};
  if (planDiscard && (s.boss?.id === 'dominadora' || s.players[botIndex].hand.length===1
    || isTentacleTarget(s, botIndex)
    || s.boss?.id==='nehelenia'&&['hawk_suit','fish_marked_card'].includes(s.boss.currentIntent?.abilityId))) {
    const p = s.players[botIndex];
    const alternatives = p.hand.filter(c => c.id !== s.pickedDiscardCardId
      && !isBossCardBlocked(s,p.id,c.id,'discard')).map(card=>projectDiscard(s,botIndex,card))
      .filter(Boolean).sort((a,b) => b.value-a.value || Number(b.keptLixoOpen)-Number(a.keptLixoOpen)
        || deadHandCount(a.state,botIndex)-deadHandCount(b.state,botIndex) || a.discardCardId.localeCompare(b.discardCardId));
    if (alternatives.length) return alternatives[0];
  }
  const exit=projectVisibleTurnExit(s,botIndex,exitKind),probe=exit.state;
  if(!exit.legal)return {value:-100000,state:probe,deferredPartnerIds:[]};
  if(probe.boss.result || probe.boss.defeated)return {value:strategyValue(probe,botIndex),state:probe,deferredPartnerIds:[]};
  if (exitKind === 'direct' && exit.reinforcementCards === 1) {
    const victory = projectOneCardReinforcementWin(probe,botIndex);
    if (victory) return {value:strategyValue(victory,botIndex),state:victory,deferredPartnerIds:[]};
  }
  const round=probe.boss.roundNumber;
  completeBossPlayerTurn(probe,probe.players[botIndex].id,{deferNextBossTurn:true});
  // A remaining teammate turn is UNKNOWN, not a guaranteed pass/failure or a
  // guaranteed rescue. Evaluate our actual deadlines; leave shared work open.
  const deferredPartnerIds=probe.boss.roundNumber===round ? probe.players.filter(p=>p.id!==probe.players[botIndex].id
    && !(probe.boss.playersActedThisRound || []).includes(p.id)).map(p=>p.id) : [];
  const nature=probe.boss.id==='matriarca_esmeralda' ? matriarchDeferredRisk(probe,deferredPartnerIds) : null;
  const mirror=neheleniaDeferredRisk(probe,botIndex,deferredPartnerIds);
  const deferredRisk=(nature?.cost || 0)+(mirror?.cost || 0);
  return {value:strategyValue(probe,botIndex)+exit.deadCards*9*reserveWeight(s)
    +reinforcementOpportunity(s,botIndex,exit.reinforcementCards,exitKind)-deferredRisk,state:probe,
    deadCards:exit.deadCards,deferredPartnerIds,deferredRisk,nature,mirror};
}

const outlookDanger = (boss, bloom = boss.bloom) => dangerCost({boss:{...boss,bloom,result:null}});

function matriarchDeferredRisk(state, partners) {
  const before=state.boss;
  if(before.result) return null;
  const after=(partners.length && forecastMatriarchCollectiveRound(state)) || before;
  const pending=after.pendingRootPropagation || (after.natureThreats || []).find(threat =>
    threat.type==='root' && threat.propagated && threat.status==='active' && threat.createdRound===after.roundNumber);
  // Price one future threat, with a discount for an ordinary root that gets
  // another chance to be fed. A strengthened root requires both players.
  const rootRisk=pending ? (pending.strengthened?1:.5)
    *(outlookDanger(after,Math.min(after.maxDanger,after.bloom+1))-outlookDanger(after)) : 0;
  return {flowers:after.bloom,healing:after.hp-before.hp,propagation:pending?.strengthened ? 'strengthened' : pending ? 'root' : null,
    cost:outlookDanger(after)-outlookDanger(before)+(after.hp-before.hp)*.65+rootRisk};
}
// These obligations belong to our turn even when the engine resolves them at
// round end. Price a public no-rescue scenario without declaring the teammate
// failed, inventing their cards, advancing the live state or triggering defeat.
function neheleniaDeferredRisk(s,botIndex,partners) {
  if(s.boss.id!=='nehelenia'||!partners.length||s.boss.result)return null;
  const intent=s.boss.currentIntent,p=intent?.payload || {},id=s.players[botIndex].id;
  const own=(intent?.abilityId==='mirrored_meld'&&p.targetPlayerId===id)
    || (intent?.abilityId==='mirror_prison'&&p.rescuerPlayerId===id)
    || intent?.abilityId==='tiger_link';
  if(!own)return null;
  const closed=copy(s);
  for(const partner of partners)completeBossPlayerTurn(closed,partner,{deferNextBossTurn:true});
  // Discard the terminal flag only in this risk measurement. The canonical
  // projection above still records actual terminal outcomes with full priority.
  const cost=state=>outlookDanger(state.boss)
    + (state.boss.effects || []).filter(effect=>effect.id==='nehelenia_tiger_claw').length*6.5;
  return {danger:closed.boss.danger,cost:Math.max(0,cost(closed)-cost(s))};
}
const deadlineValue=(s,i)=>deadlineProjection(s,i,{planDiscard:false}).value;
function objectiveDiagnostic(before,after,abilityId) {
  const resource=s=>s.boss.id==='dominadora'
    ? s.players.reduce((sum,p)=>sum+(Number(s.boss.chainsByPlayer?.[p.id])||0)*12.5,0)
    : Number(s.boss.id==='matriarca_esmeralda'?s.boss.bloom:s.boss.danger)||0;
  const progress=s=>{
    const p=s.boss.currentIntent?.payload || {},counters={};
    for(const key of ['progress','required','fed','used','entrySuccess','firstPlayedCount','secondPlayedCount','patternCount'])
      if(typeof p[key]==='number'||typeof p[key]==='boolean')counters[key]=p[key];
    if(Array.isArray(p.devourerCardIds))counters.devourerCards=p.devourerCardIds.length;
    return {abilityId:s.boss.currentIntent?.abilityId || null,counters,
      orders:(s.boss.activeOrders || []).map(o=>({type:o.type,status:o.status})),
      threats:(s.boss.natureThreats || []).map(t=>({type:t.type,status:t.status,fed:!!t.fed,fedGames:t.fedMeldIds?.length || 0}))};
  };
  return {abilityId:abilityId||null,progressWithoutAction:progress(before),progressAfterAction:progress(after),resourceWithoutAction:resource(before),
    resourceAfterAction:resource(after),lossWithoutAction:before.boss.result?.victory===false,
    lossAfterAction:after.boss.result?.victory===false,weightedEnemyHealthDelta:health(before)-health(after),
    ...(before.boss.id==='dominadora' ? {barsWithoutAction:{...before.boss.chainsByPlayer},
      barsAfterAction:{...after.boss.chainsByPlayer}} : {})};
}

function wildcardCost(s,botIndex,move,cards,after,playedMeld=after) {
  const base=s.teams[s.players[botIndex].teamId].melds[move.meldIndex] || [];
  const spent=playedMeld.filter(card=>cards.some(c=>c.id===card.id) && wild(card,playedMeld));
  const wildSpent=spent.length;
  const convertedTwos=playedMeld.filter(card=>String(card.rank)==='2' && wild(card,playedMeld)
    && base.some(old=>old.id===card.id && !wild(old,base)));
  const dirtying=base.length && playedMeld.some(c=>wild(c,playedMeld)) && !base.some(c=>wild(c,base));
  // A completed clean canastra is a strategic asset, not simply a seven-card
  // meld: dirtying it forfeits future Real/Ace-to-Ace upgrades. The engine
  // already accounts for damage applied; this is *future opportunity cost*.
  // Preserve a lethal/urgent exception: a canonical deadline rescue can still
  // outweigh this penalty in the ranked comparison.
  const completedClean=dirtying && base.length>=7;
  const tier=completedClean ? classifyBossMeldKind(base) : null;
  const cleanCapital=completedClean ? ({limpa:650,real:900,asas:1300}[tier] ?? 650)+cleanRunPotential(base.length) : 0;
  let sacrifice=cleanCapital;
  if (dirtying && !completedClean && (base.length>=4 || wildSpent)) {
    const noClean=!hasCleanFinish(s,botIndex);
    // With a long Monte there is time to develop even a three-card natural
    // run. Ease the cost continuously near 25–30, leaving the canonical
    // turn and deadline projections to value Mortos and emergency plays.
    const runway=.35+.65*Math.max(0,Math.min(1,(s.stock.length-15)/15));
    sacrifice=(base.length===3 ? (noClean?150:120)*runway : noClean?180:100)*reserveWeight(s);
  }
  // A 2 already on the table can become the wildcard without a wildcard
  // leaving the hand. Use the existing wildcard reserve value if no run
  // sacrifice was charged for the same conversion.
  const conversion=!sacrifice&&convertedTwos.length ? cooperativeHandValue(convertedTwos)*reserveWeight(s) : 0;
  // Shared cost for hand plays and picking the Lixo; not an absolute ban.
  const reserve=move.meldIndex==null&&playedMeld.length<7
    ? wildSpent*100*Math.max(.65,reserveWeight(s)) : 0;
  const cleanOpportunity=cleanReplacementOpportunity(s,botIndex,base,playedMeld,wildSpent);
  return {total:sacrifice+reserve+cleanOpportunity+conversion,wildSpent,sacrifice,
    shortSacrifice:base.length===3?sacrifice:0,reserve,cleanOpportunity,conversion};
}

function cleanReplacementOpportunity(s,botIndex,base,after,wildSpent) {
  if (wildSpent!==1 || after.length>=7 || base.some(c=>wild(c,base))) return 0;
  const index=after.findIndex(c=>wild(c,after)), suit=after.find(c=>!wild(c,after))?.suit;
  if (!suit) return 0;
  const known=[...s.players[botIndex].hand,...s.discard,...s.teams.flatMap(t=>t.melds.flat())];
  const dead=(s.deadPiles || []).reduce((n,p)=>n+p.length,0);
  const unseen=s.stock.length+dead+s.players.filter((_,i)=>i!==botIndex).reduce((n,p)=>n+p.hand.length,0);
  const window=Math.min(6,s.stock.length+dead*.5);
  let opportunity=0;
  for(const rank of ['A','2','3','4','5','6','7','8','9','10','J','Q','K']) {
    const replacement={id:'strategy:replacement',rank,suit,forceNatural:true};
    const clean=after.map((c,i)=>i===index?replacement:{...c});
    if (!isValidBossSequence(clean) || clean.some(c=>wild(c,clean))) continue;
    const copies=Math.max(0,2-known.filter(c=>!c.joker&&c.suit===suit&&String(c.rank)===rank).length);
    // Public unseen-pool estimate, not a peek at Monte/Morto/partner identities.
    const chance=unseen?1-(1-Math.min(1,copies/unseen))**window:0;
    opportunity+=Math.max(0,teamFutureValue([clean])-teamFutureValue([after]))*chance;
  }
  return opportunity*reserveWeight(s);
}

function contributionTerms(s,botIndex,move,projected) {
  const p=s.players[botIndex],base=s.teams[p.teamId].melds[move.meldIndex] || [];
  const cards=move.cardIds.map(id=>p.hand.find(c=>c.id===id)).filter(Boolean),after=[...base,...cards];
  const playedMeld=projected.teams[p.teamId].melds[move.meldIndex ?? s.teams[p.teamId].melds.length];
  const placed=playedMeld || after;
  return {wildcard:wildcardCost(s,botIndex,move,cards,after,placed),
    naturalBonus:placed.filter(c=>move.cardIds.includes(c.id) && !wild(c,placed)).length*12};
}

export const BOSS_LOOKAHEAD_BUDGET=Object.freeze({depth:3,roots:6,branches:4,maxNodes:24,maxChecks:120});
const moveKey=move=>`${move.meldIndex ?? 'new'}:${move.cardIds.slice().sort().join(',')}`;

export function hasPendingBossMirrorChoice(s,i) {
  const intent=s.boss?.currentIntent;
  return s.boss?.id==='nehelenia'&&intent?.abilityId==='mirrored_meld'
    &&intent.payload?.targetPlayerId===s.players[i]?.id&&!intent.payload.resolved&&!intent.payload.realChosen;
}
// The live executor uses this public deterministic pick too. Never inspect the
// hidden slot: price BOTH hypotheses through the canonical resolver on clones.
export function planBossMirrorChoice(state,i) {
  if(!hasPendingBossMirrorChoice(state,i))return null;
  const s=bossObservableState(state,i),p=s.players[i],payload=s.boss.currentIntent.payload;
  delete payload.realSlot;
  const rows=[],baseline=deadlineProjection(s,i).value;
  if(s.hasDrawnThisTurn&&!s.partialDraw&&!s.finished&&!s.boss.result&&!s.boss.pendingChoices?.length){
    for(const card of p.hand){
      const slot=((Number(s.turnNumber)||0)+(Number(s.boss.actionSequence)||0)+String(card.id).length)%2?'right':'left';
      const move={meldIndex:payload.meldIndex,cardIds:[card.id],mirrorChoice:slot,objective:true};
      const outcomes=[];
      for(const real of [true,false]){
        const branch=copy(s);branch.boss.currentIntent.payload.realSlot=real?slot:slot==='left'?'right':'left';
        const choice=resolveNeheleniaMirroredMeldChoice(branch,p.id,slot,card.id);
        if(!choice.allowed)break;
        const next=real?simulateBossMove(branch,i,move):branch;
        if(!next)break;
        const terms=real?contributionTerms(s,i,move,next):null,projection=deadlineProjection(next,i);
        outcomes.push({real,value:projection.value+(terms?.naturalBonus||0)-(terms?.wildcard.total||0),
          lostCard:!real,disoriented:next.boss.effects.some(e=>e.id==='nehelenia_disoriented'&&e.playerId===p.id),
          danger:projection.state.boss.danger,loss:projection.state.boss.result?.victory===false});
      }
      if(outcomes.length!==2)continue;
      const score=(outcomes[0].value+outcomes[1].value)/2-baseline;
      rows.push({move,plan:[move],score,diagnostics:{reason:'canonical-mirror-choice-before-contribution',mirrorChoice:slot,
        outcomeWeights:[.5,.5],outcomes,hiddenSlotUsed:false}});
    }
  }
  rows.sort((a,b)=>b.score-a.score||a.move.cardIds[0].localeCompare(b.move.cardIds[0]));
  return {best:rows[0]||null,alternatives:rows.map(({plan,score,diagnostics})=>({plan,score,diagnostics})),
    planning:{nodes:rows.length*2,maxNodes:p.hand.length*2,depth:1,elapsedMs:0,mirrorChoice:true},
    reason:rows.length?'pending-mirror-choice':'no-legal-mirror-card'};
}

// Own known cards only. No draw tree, partner hand, or search inside a Morto.
// This is a bounded candidate generator; every resulting transition still
// passes simulateBossMove and every live action passes the real app engine.
export function bossContinuationMoves(state,botIndex,{maxChecks=120,limit=8}={}) {
  const p=state.players[botIndex],board=state.teams[p.teamId].melds,rows=new Map();let checks=0;
  const add=(meldIndex,ids)=>{
    if(++checks>maxChecks)return false;
    const cards=ids.map(id=>p.hand.find(c=>c.id===id)),base=board[meldIndex] || [];
    if(cards.some(c=>!c || isBossCardBlocked(state,p.id,c.id,'play')))return false;
    const after=[...base,...cards];if(!isValidBossSequence(after))return false;
    const move={meldIndex,cardIds:ids};
    rows.set(moveKey(move),{move,rough:teamFutureValue([after])-teamFutureValue([base])+cards.length*8
      -wildcardCost(state,botIndex,move,cards,after).total});return true;
  };
  for(let m=0;m<board.length && checks<maxChecks;m++)for(const c of p.hand) {
    if(checks>=maxChecks)break;add(m,[c.id]);
  }
  // New games are scanned deterministically with a hard operation cap.
  if(canBossCreateMeld(state,p.id)) for(let a=0;a<p.hand.length-2&&checks<maxChecks;a++)
    for(let b=a+1;b<p.hand.length-1&&checks<maxChecks;b++)for(let c=b+1;c<p.hand.length&&checks<maxChecks;c++)
      add(null,[p.hand[a].id,p.hand[b].id,p.hand[c].id]);
  return [...rows.values()].sort((a,b)=>b.rough-a.rough||moveKey(a.move).localeCompare(moveKey(b.move)))
    .slice(0,limit).map(r=>r.move);
}

function projectedMovePath(state,botIndex,path) {
  let next=state,wildcardPenalty=0,naturalBonus=0,sacrifice=0,shortSacrifice=0,wildSpent=0,conversion=0;
  let firstTerms;
  const applied=[];
  for(const move of path) {
    const step=simulateBossMove(next,botIndex,move);
    if(!step)return null;
    const terms=contributionTerms(next,botIndex,move,step);
    firstTerms ??= terms;
    wildcardPenalty+=terms.wildcard.total;naturalBonus+=terms.naturalBonus;next=step;applied.push(move);
    sacrifice+=terms.wildcard.sacrifice;shortSacrifice+=terms.wildcard.shortSacrifice;wildSpent+=terms.wildcard.wildSpent;
    conversion+=terms.wildcard.conversion;
    // The very next real action draws an unknown Morto or finishes. Nothing
    // after this boundary may be planned with the old/hidden hand.
    if(!next.players[botIndex].hand.length || next.boss.defeated || next.boss.result)break;
  }
  return {next,wildcardPenalty,naturalBonus,sacrifice,shortSacrifice,wildSpent,conversion,firstTerms,path:applied};
}

function usesBankerShortRunValuation(s) {
  return s.boss.id==='banker';
}

function shortRunPayoff(s, baseline, projected, played, cost) {
  if(!cost||!usesBankerShortRunValuation(s)||baseline.state.boss.result||projected.state.boss.result) return 0;
  const pressureBefore=dangerCost(baseline.state), pressureAfter=dangerCost(projected.state);
  const relief=Math.max(0,pressureBefore-pressureAfter);
  const damage=Math.max(0,baseline.state.boss.hp-projected.state.boss.hp);
  const eventIds=new Set((s.boss.eventLog||[]).map(event=>event.actionId));
  const bonuses=(played.boss.eventLog||[]).reduce((total,event)=>total+
    (event.type==='bossDamage'&&!eventIds.has(event.actionId) ? Number(event.canastraDamage)||0 : 0),0);
  const runway=s.stock.length+(s.deadPiles||[]).reduce((total,pile)=>total+pile.length,0);
  const urgency=Math.max(0,1-runway/30)*(1-s.boss.hp/s.boss.maxHp);
  // Short-run insurance is negotiable against a confirmed objective, applied
  // canastra damage or time-sensitive damage. A larger hand or Morto alone
  // never earns this credit, and costs of longer runs remain intact.
  return Math.min(cost,relief+.65*Math.min(damage,bonuses+damage*urgency));
}

const losesToBloom = projection => projection.state.boss.result?.reason==='max_bloom';

function markedWildcardReserveCredit(s, botIndex, terms, baseline, projected) {
  if (terms.path.length !== 1 || terms.wildSpent !== 1
    || projected.state.boss.result || baseline.state.boss.result) return 0;
  const [move] = terms.path;
  const base = s.teams[s.players[botIndex].teamId].melds[move.meldIndex];
  const shortSacrifice = base?.length === 3 && terms.sacrifice > 0;
  if (!shortSacrifice && (terms.sacrifice || !terms.next.players[botIndex].hand.some(card => card.joker))) return 0;
  const playerId = s.players[botIndex].id;
  const seed = s.boss.id === 'matriarca_esmeralda' && move.cardIds.length === 1
    && (s.boss.natureThreats || []).find(threat =>
    threat.type === 'seed' && threat.status === 'active' && threat.targetPlayerId === playerId
    && move.cardIds.includes(threat.cardId));
  const preventedSeed = seed && baseline.state.boss.bloom > projected.state.boss.bloom
    && baseline.state.boss.natureThreats.find(threat => threat.id === seed.id)?.status === 'failed'
    && ['success', 'cancelled'].includes(projected.state.boss.natureThreats.find(threat => threat.id === seed.id)?.status);
  const preventedTentacle = isTentacleTarget(s, botIndex)
    && baseline.state.boss.danger > projected.state.boss.danger
    && !s.boss.currentIntent.payload.playedMarkedCardIds?.length
    && terms.next.boss.currentIntent?.payload?.playedMarkedCardIds?.some(id => move.cardIds.includes(id));
  const intent=s.boss.currentIntent,payload=intent?.payload;
  const outcome=terms.next.boss.currentIntent?.payload;
  const preventedHunt=shortSacrifice && s.boss.id==='nemesis' && ['stars_hunt','stars_extermination'].includes(intent?.abilityId)
    && payload?.objectiveVersion===2 && payload.targetPlayerId===playerId && payload.directDamage<payload.requiredDamage
    && outcome?.directDamage>=payload.requiredDamage && projected.state.boss.danger<baseline.state.boss.danger;
  const helpedNature=shortSacrifice && s.boss.id==='matriarca_esmeralda'
    && ((projected.nature?.flowers ?? projected.state.boss.bloom)<(baseline.nature?.flowers ?? baseline.state.boss.bloom)
      || (baseline.nature?.propagation && !projected.nature?.propagation));
  const preventedMirror=shortSacrifice && s.boss.id==='nehelenia'
    && ['mirror_prison','tiger_link'].includes(intent?.abilityId)
    && (projected.mirror?.danger ?? projected.state.boss.danger)<(baseline.mirror?.danger ?? baseline.state.boss.danger);
  if (!preventedSeed && !preventedTentacle && !preventedHunt && !helpedNature && !preventedMirror) return 0;
  if (knownNaturalDevelopment(terms.next, botIndex) < knownNaturalDevelopment(s, botIndex)) return 0;
  // The hand score still charges for the card. An expiring mark cannot be
  // saved for later, so lift the speculative premium only for the proven
  // response on a short run or the established case with a spare Joker.
  const { wildcard } = terms.firstTerms;
  // Preserve the old reserve and missing-rank cost for the new exceptions.
  // Otherwise a short run would be cheaper to sacrifice than it was before
  // protection, even though the same deadline was already being valued.
  return wildcard.sacrifice+(preventedSeed||preventedTentacle ? wildcard.reserve+wildcard.cleanOpportunity : 0);
}

function bankerVaultRunwayCredit(s, botIndex, terms, baseline, projected) {
  if (s.boss.id !== 'banker' || terms.wildSpent !== 1 || !terms.sacrifice
    || s.deadPiles?.some(pile => pile.length) || baseline.state.boss.result || projected.state.boss.result
    || projected.state.boss.danger > baseline.state.boss.danger
    || projected.state.boss.hp >= baseline.state.boss.hp) return 0;
  const { id, teamId } = s.players[botIndex];
  const quote = getBossVaultQuote(baseline.state, id);
  if (!quote?.forced || baseline.state.boss.danger + quote.totalDebt < s.boss.maxDanger) return 0;

  const original = s.teams[teamId].melds;
  const next = terms.next.teams[teamId].melds;
  const closesDirty = terms.path.some(({meldIndex,cardIds}) => {
    const base = original[meldIndex];
    return base && classifyMeldForUi(base).kind === 'simple'
      && !base.some(card => wild(card,base)) && classifyMeldForUi(next[meldIndex]).kind === 'suja'
      && next[meldIndex].some(card => cardIds.includes(card.id) && wild(card,next[meldIndex]));
  });
  if (!closesDirty || knownNaturalDevelopment(terms.next,botIndex,{minimumLength:6})
    < knownNaturalDevelopment(s,botIndex,{minimumLength:6})) return 0;
  // No ordinary buy before the forced reclaim. Price this unfinished run
  // with the existing short-horizon weight. The partner may still rescue us,
  // so retain the minimum opportunity cost as well as the cost of the card.
  return terms.sacrifice * (1 - reserveWeight(s,0) / reserveWeight(s));
}

function pendingTigerLink(s) {
  const { boss } = s;
  const intent = boss.currentIntent;
  if (boss.id !== 'nehelenia' || intent?.abilityId !== 'tiger_link') return [];
  const { targets, fedMeldIds = [] } = intent.payload || {};
  return (targets || []).filter(target => !fedMeldIds.includes(target.meldId));
}

function tigerLinkPaths(s, botIndex, moves, targets, maxDepth) {
  if (targets.length !== 2 || maxDepth < 2) return [];
  const p = s.players[botIndex], board = s.teams[p.teamId].melds;
  const options = targets.map(target => moves.filter(move => {
    if (move.meldIndex !== target.meldIndex || move.cardIds.length !== 1) return false;
    const card = p.hand.find(c => c.id === move.cardIds[0]);
    return card && !isBossCardBlocked(s, p.id, card.id, 'play')
      && isValidBossSequence([...board[move.meldIndex], card]);
  }).slice(0, 3));
  return options[0].flatMap(first => options[1].filter(second => first.cardIds[0] !== second.cardIds[0])
    .map(second => [first, second])).slice(0, 4);
}

export async function planBossTurn(state,botIndex,moves,{maxNodes=24,depth=3,onYield=null,extendedSearch=false}={}) {
  const started=typeof performance!=='undefined'?performance.now():Date.now();
  const mirror=planBossMirrorChoice(state,botIndex);
  if(mirror){await onYield?.();mirror.planning.elapsedMs=performance.now()-started;return mirror;}
  const s=bossObservableState(state,botIndex),baseline=deadlineProjection(s,botIndex);
  const maxDepth=Math.max(1,Math.min(3,Math.floor(depth)));
  const tigerTargets=pendingTigerLink(s);
  // Searching both sides early finds cooperation without treating the
  // partner's still-open turn as a last chance. The unconditional priority
  // only applies after the partner has already acted.
  const tigerOnDeadline=tigerTargets.length>0 && s.players.every((player,index)=>
    index===botIndex || s.boss.playersActedThisRound?.includes(player.id));
  const tigerPaths=tigerLinkPaths(s,botIndex,moves,tigerTargets,maxDepth);
  const ranked=rankVisibleBossMoves(s,botIndex,moves,{includeProjection:true,baseline,maxDepth,limit:20-tigerPaths.length});
  const urgent=s.boss.id==='dominadora'?Object.values(s.boss.chainsByPlayer || {}).some(n=>n>=3):s.boss.danger>=s.boss.maxDanger*.7;
  const adaptive=urgent?24:s.players[botIndex].hand.length<=5?12:s.players[botIndex].hand.length>=20?16:24;
  const budget=Math.max(0,Math.min(adaptive,Math.floor(maxNodes)));
  const paths=[],knownEvents=new Set((s.boss.eventLog || []).map(e=>e.actionId));let nodes=0;
  const scorePath=(path,terms,cachedProjection=null)=>{
    path=terms.path;
    const projected=cachedProjection || deadlineProjection(terms.next,botIndex),deadlineDelta=projected.value-baseline.value;
    const dedicatedCredit = bankerVaultRunwayCredit(s, botIndex, terms, baseline, projected);
    const reserveCredit = markedWildcardReserveCredit(s, botIndex, terms, baseline, projected)
      + Math.max(dedicatedCredit,shortRunPayoff(s,baseline,projected,terms.next,terms.shortSacrifice));
    const immediateDamage=(terms.next.boss.eventLog || []).filter(e=>e.type==='bossDamage'&&!knownEvents.has(e.actionId))
      .reduce((n,e)=>n+(Number(e.appliedDamage)||0),0);
    const tigerCompleted=tigerTargets.length>0 && projected.state.boss.result?.victory!==false
      && tigerTargets.some(t=>t.meldIndex===path[0].meldIndex)
      && tigerTargets.every(t=>terms.next.boss.currentIntent?.payload?.fedMeldIds?.includes(t.meldId))
      && !path.some(({meldIndex})=>{
        const {teamId}=s.players[botIndex];
        const before=classifyMeldForUi(s.teams[teamId].melds[meldIndex]).kind;
        return ['limpa','real','asas'].includes(before)
          && classifyMeldForUi(terms.next.teams[teamId].melds[meldIndex]).kind==='suja';
      });
    const reason=projected.state.boss.defeated||projected.state.boss.result?.victory===true?'canonical-victory'
      : baseline.state.boss.result?.victory===false&&projected.state.boss.result?.victory!==false?'canonical-deadline-rescue'
      : tigerCompleted?'canonical-tiger-link-completion'
      : projected.deadCards?'legal-dead-access':path.length>1?'bounded-plan-value':'positive-contribution';
    return {move:path[0],plan:path,next:terms.next,score:deadlineDelta+terms.naturalBonus-terms.wildcardPenalty+reserveCredit,
      diagnostics:{deadlineDelta,naturalBonus:terms.naturalBonus,wildcardPenalty:terms.wildcardPenalty,reserveCredit,conversion:terms.conversion,
        sacrifice:terms.sacrifice,shortSacrifice:terms.shortSacrifice,wildSpent:terms.wildSpent,immediateDamage,reason,
        deadCards:projected.deadCards || 0,deferredPartnerIds:projected.deferredPartnerIds || [],
        immediateVictory:path.length===1&&(terms.next.boss.defeated||terms.next.boss.result?.victory===true),
        bloomRescue:losesToBloom(baseline)&&projected.state.boss.result?.victory!==false,
        tigerCompleted,
        deferredRisk:projected.deferredRisk || 0,
        collectiveNature:projected.nature,
        deferredMirror:projected.mirror,
        plannedDiscardCardId:projected.discardCardId || null,
        cleanPotentialDelta:teamFutureValue(terms.next.teams[s.players[botIndex].teamId].melds)-teamFutureValue(s.teams[s.players[botIndex].teamId].melds),
        objective:objectiveDiagnostic(baseline.state,projected.state,s.boss.currentIntent?.abilityId)}};
  };
  // Reserve a few of the existing root checks for both sides of the Laço. The
  // second play must be legal after the first with the cards already in hand.
  for(const path of tigerPaths){
    const terms=projectedMovePath(s,botIndex,path);
    if(terms)paths.push(scorePath(path,terms));
  }
  // Preserve existing objective followups and each single-action comparison.
  for(const row of ranked) {
    const path=[row.move,...(row.move.followups || [])].slice(0,maxDepth);
    if(row.terms) {
      paths.push(scorePath(path,row.terms,row.projection));
      continue;
    }
    const terms=projectedMovePath(s,botIndex,path);if(!terms)continue;
    paths.push(scorePath(path,terms));
  }
  const sort=(a,b)=>Number(!!b.diagnostics.immediateVictory)-Number(!!a.diagnostics.immediateVictory)
    ||(tigerTargets.length ? Number(b.diagnostics.reason==='canonical-victory')-Number(a.diagnostics.reason==='canonical-victory') : 0)
    ||Number(b.diagnostics.bloomRescue)-Number(a.diagnostics.bloomRescue)
    ||(tigerOnDeadline ? Number(b.diagnostics.tigerCompleted)-Number(a.diagnostics.tigerCompleted) : 0)
    ||(a.diagnostics.immediateVictory&&b.diagnostics.immediateVictory
      ?a.diagnostics.wildSpent-b.diagnostics.wildSpent||a.move.cardIds.length-b.move.cardIds.length:0)
    ||b.score-a.score||a.plan.length-b.plan.length||moveKey(a.move).localeCompare(moveKey(b.move));
  let frontier=paths.slice().sort(sort).slice(0,BOSS_LOOKAHEAD_BUDGET.roots);
  for(let d=1;d<maxDepth&&nodes<budget;d++) {
    const children=[];
    for(const node of frontier) {
      if(node.plan.length>=maxDepth || !node.next.players[botIndex].hand.length || node.next.boss.defeated || node.next.boss.result)continue;
      const continuations=bossContinuationMoves(node.next,botIndex,{limit:BOSS_LOOKAHEAD_BUDGET.branches});
      for(const move of continuations) {
        if(nodes>=budget)break;nodes++;
        if(nodes%4===0)await onYield?.();
        const step=projectedMovePath(node.next,botIndex,[move]);if(!step)continue;
        const terms={...step,path:[...node.plan,...step.path],
          wildcardPenalty:node.diagnostics.wildcardPenalty+step.wildcardPenalty,
          conversion:node.diagnostics.conversion+step.conversion,
          naturalBonus:node.diagnostics.naturalBonus+step.naturalBonus,
          sacrifice:node.diagnostics.sacrifice+step.sacrifice,shortSacrifice:node.diagnostics.shortSacrifice+step.shortSacrifice,
          wildSpent:node.diagnostics.wildSpent+step.wildSpent};
        const row=scorePath([...node.plan,move],terms);children.push(row);paths.push(row);
      }
    }
    frontier=children.sort(sort).slice(0,BOSS_LOOKAHEAD_BUDGET.branches);
  }
  // Use only vacant root slots (hard total: 20). Cheap, high-tier single-card
  // extensions must not disappear behind many long openings. Admit a missing
  // candidate ONLY after the canonical transition proves it wins immediately;
  // this is not a higher heuristic score or an extra continuation search.
  let victoryChecks=0;
  if(!paths.some(p=>p.diagnostics.immediateVictory)){
    const checked=new Set(ranked.map(r=>moveKey(r.move))),p=s.players[botIndex],board=s.teams[p.teamId].melds;
    const probes=[...new Map(moves.filter(m=>m.meldIndex!=null&&m.cardIds.length===1&&!checked.has(moveKey(m)))
      .map(m=>[moveKey(m),m])).values()];
    const bonus=m=>{
      const base=board[m.meldIndex],cards=m.cardIds.map(id=>p.hand.find(c=>c.id===id)).filter(Boolean);
      return (BOSS_DAMAGE_BY_KIND[classifyBossMeldKind([...base,...cards])]||0)-(BOSS_DAMAGE_BY_KIND[classifyBossMeldKind(base)]||0);
    };
    probes.sort((a,b)=>bonus(b)-bonus(a)||moveKey(a).localeCompare(moveKey(b)));
    for(const move of probes.slice(0,Math.min(8,Math.max(0,20-ranked.length-tigerPaths.length)))){
      victoryChecks++;const terms=projectedMovePath(s,botIndex,[move]);
      if(terms&&(terms.next.boss.defeated||terms.next.boss.result?.victory===true))paths.push(scorePath([move],terms));
    }
  }
  paths.sort(sort);
  // Extra search never replaces the incumbent shortlist or consumes its
  // budget. Compare extensions with precisely the same canonical score.
  // A separate limit makes the added cost explicit in diagnostics.
  // Disabled in live policy: paired complete battles found regressions despite
  // higher heuristic scores. The offline auditor may inspect this hypothesis.
  const extensionDepth=depth>=3?6:maxDepth,extensionBudget=extendedSearch&&maxNodes>=24?12:0;
  let extensionNodes=0;
  let extra=paths.slice(0,2);
  if(extensionBudget&&!paths.some(p=>p.score>0)){
    for(const move of bossSupplementalMoves(s,botIndex,{limit:4})){
      extensionNodes++;const terms=projectedMovePath(s,botIndex,[move]);
      if(terms){const row=scorePath([move],terms);paths.push(row);extra.push(row);}
    }
  }
  while(extra.length&&extensionNodes<extensionBudget){
    const children=[];
    for(const node of extra.slice(0,2)){
      if(node.plan.length>=extensionDepth||!node.next.players[botIndex].hand.length||node.next.boss.defeated||node.next.boss.result)continue;
      const candidates=[...bossContinuationMoves(node.next,botIndex,{limit:2}),
        ...bossSupplementalMoves(node.next,botIndex,{limit:2})];
      const unique=[...new Map(candidates.map(m=>[moveKey(m),m])).values()].slice(0,2);
      for(const move of unique){
        if(extensionNodes>=extensionBudget)break;extensionNodes++;
        if(extensionNodes%4===0)await onYield?.();
        const step=projectedMovePath(node.next,botIndex,[move]);if(!step)continue;
        const terms={...step,path:[...node.plan,...step.path],
          wildcardPenalty:node.diagnostics.wildcardPenalty+step.wildcardPenalty,
          conversion:node.diagnostics.conversion+step.conversion,
          naturalBonus:node.diagnostics.naturalBonus+step.naturalBonus,
          sacrifice:node.diagnostics.sacrifice+step.sacrifice,shortSacrifice:node.diagnostics.shortSacrifice+step.shortSacrifice,
          wildSpent:node.diagnostics.wildSpent+step.wildSpent};
        const row=scorePath(terms.path,terms);paths.push(row);children.push(row);
      }
    }
    extra=children.sort(sort).slice(0,2);
  }
  paths.sort(sort);
  const now=typeof performance!=='undefined'?performance.now():Date.now();
  return {best:paths.find(p=>p.diagnostics.immediateVictory||p.diagnostics.bloomRescue
    ||(tigerOnDeadline&&p.diagnostics.tigerCompleted)||p.score>0)||null,alternatives:paths.slice(0,12).map(({plan,score,diagnostics})=>({plan,score,diagnostics})),
    planning:{nodes,maxNodes:budget,depth:maxDepth,victoryChecks,rootChecks:ranked.length+tigerPaths.length+victoryChecks,extensionNodes,extensionBudget,extensionDepth,
      totalNodes:nodes+extensionNodes,elapsedMs:now-started}};
}

// Rank a bounded shortlist by actual engine outcomes. Checking deadline cost on
// clones replaces stale hand-written punishment tables, including partials.
export function rankBossMoves(state, botIndex, moves, {limit=20,includeProjection=false}={}) {
  return rankVisibleBossMoves(bossObservableState(state,botIndex),botIndex,moves,{limit,includeProjection});
}
function rankVisibleBossMoves(publicState,botIndex,moves,{limit=20,includeProjection=false,maxDepth=3,baseline=deadlineProjection(publicState,botIndex)}={}) {
  const rough = moves.map(move => {
    const p = publicState.players[botIndex], base = publicState.teams[p.teamId].melds[move.meldIndex] || [];
    const cards = p.hand.filter(c => move.cardIds.includes(c.id));
    return {move, rough: teamFutureValue([[...base,...cards]]) - teamFutureValue([base]) + cards.length * 4};
  }).sort((a,b) => b.rough-a.rough
    || a.move.cardIds.join().localeCompare(b.move.cardIds.join()));
  const ordinaryBudget=Math.ceil(limit*.6), objectiveBudget=Math.floor(limit*.4);
  const discardOrder=publicState.boss.id==='dominadora' && (publicState.boss.activeOrders || [])
    .find(o=>o.status==='active' && o.targetPlayerId===publicState.players[botIndex].id && o.type==='discard_suit');
  // Reserve shortlist space, not a forced policy: expensive compliance still
  // competes with disobedience. Long runs cannot crowd out every safe option.
  const safeBudget=discardOrder ? Math.floor(ordinaryBudget/2) : 0;
  const preserving=discardOrder ? rough.filter(({move})=>{
    const spent=new Set([...move.cardIds,...(move.followups || []).flatMap(f=>f.cardIds)]);
    return publicState.players[botIndex].hand.some(c=>!spent.has(c.id) && !c.joker
      && c.suit===discardOrder.suit && c.id!==publicState.pickedDiscardCardId
      && !isBossCardBlocked(publicState,publicState.players[botIndex].id,c.id,'discard'));
  }).slice(0,safeBudget) : [];
  const player=publicState.players[botIndex],reflection=publicState.boss.currentIntent;
  const pattern=reflection?.abilityId==='follow_reflection' && reflection.payload?.secondPlayerId===player.id
    && reflection.payload.patternLocked ? Number(reflection.payload.patternCount)-Number(reflection.payload.secondPlayedCount || 0) : null;
  const matching=pattern>0 ? rough.filter(({move})=>move.cardIds.length+(move.followups || []).reduce((n,m)=>n+m.cardIds.length,0)===pattern).slice(0,4):[];
  const rescueProbes=[];
  if(losesToBloom(baseline)){
    const nature=getBossNaturePriorities(publicState,player.id);
    const targets=new Set(nature?.meldIndexes),marked=new Set(nature?.markedCardIds);
    const candidates=rough.filter(({move})=>{
      if(!targets.has(move.meldIndex)&&!move.cardIds.some(id=>marked.has(id)))return false;
      const base=publicState.teams[player.teamId].melds[move.meldIndex] || [];
      const cards=move.cardIds.map(id=>player.hand.find(card=>card.id===id));
      if(cards.some(card=>!card))return false;
      const meld=[...base,...cards].map(card=>({...card}));
      normalizePlayedMeld(meld);
      return isValidBossSequence(meld);
    });
    // Give each threatened meld and marked card a probe before testing more
    // variants. A wildcard rescue must reach the engine even if its rough
    // value is below the value of ordinary natural runs.
    for(const index of targets){
      const candidate=candidates.find(({move})=>move.meldIndex===index&&move.cardIds.length===1)
        || candidates.find(({move})=>move.meldIndex===index);
      if(candidate)rescueProbes.push(candidate);
    }
    for(const id of marked){
      const candidate=candidates.find(({move})=>move.cardIds.includes(id));
      if(candidate)rescueProbes.push(candidate);
    }
    rescueProbes.push(...candidates);
  }
  // Longer triples/Joker variants must not crowd out every cheap extension or
  // an exact public objective. These are slots for comparison, not forced moves.
  const rescue=[...new Map(rescueProbes.map(p=>[moveKey(p.move),p])).values()].slice(0,objectiveBudget);
  const ordinary=[...new Map([...preserving,...matching,...rough].map(p=>[moveKey(p.move),p])).values()].slice(0,ordinaryBudget);
  const shortlist=[...rescue,...ordinary,...rough.filter(p=>p.move.objective).slice(0,objectiveBudget)];
  const unique=[...new Map(shortlist.map(p=>[String(p.move.meldIndex)+p.move.cardIds.join(),p])).values()];
  return unique.slice(0,limit).map(({move}) => {
    const path=projectedMovePath(publicState,botIndex,[move,...(move.followups || [])].slice(0,maxDepth));
    if(!path)return {move,score:-Infinity};
    const terms=path.firstTerms;
    const next=path.next,wildcardPenalty=path.wildcardPenalty;
    const projected=deadlineProjection(next,botIndex),deadlineDelta=projected.value-baseline.value;
    const economicCredit=shortRunPayoff(publicState,baseline,projected,next,path.shortSacrifice);
    const score = deadlineDelta+path.naturalBonus-wildcardPenalty+economicCredit;
    return {move,score,next,...(includeProjection?{projection:projected,terms:path}:{}),diagnostics:{deadlineDelta,plannedDiscardCardId:projected.discardCardId || null,naturalBonus:path.naturalBonus,wildcardPenalty,
      ...terms.wildcard,economicCredit,objective:objectiveDiagnostic(baseline.state,projected.state,publicState.boss.currentIntent?.abilityId),
      followupWildcardPenalty:wildcardPenalty-terms.wildcard.total,
      cleanPotentialDelta:teamFutureValue(next.teams[publicState.players[botIndex].teamId].melds)
        -teamFutureValue(publicState.teams[publicState.players[botIndex].teamId].melds)}};
  }).sort((a,b)=>b.score-a.score || a.move.cardIds.join().localeCompare(b.move.cardIds.join()));
}

// Same candidate/transition machinery as the turn planner, but allow a known
// natural contribution to contain its entire connected run. Two single cards
// cannot represent the value of receiving a public pile that completes A–A.
function knownPickupContinuations(s,i,focusIndex=null){
  const p=s.players[i],board=s.teams[p.teamId].melds,rows=[];
  const seeds=[...board.map((_,meldIndex)=>({meldIndex,cardIds:[]})),
    ...bossSupplementalMoves(s,i,{limit:8}).filter(m=>m.meldIndex==null)];
  for(const seed of seeds){
    let ids=seed.cardIds.slice(),after=[...(board[seed.meldIndex]||[]),...p.hand.filter(c=>ids.includes(c.id))];
    const focused=seed.meldIndex===focusIndex&&focusIndex!=null;
    if(ids.some(id=>hasUnspentCastleItem(s,id))||(!focused&&after.some(c=>wild(c,after))))continue;
    for(let pass=0;pass<14;pass++){
      const extra=p.hand.find(c=>!ids.includes(c.id)&&!hasUnspentCastleItem(s,c.id)&&!isBossCardBlocked(s,p.id,c.id,'play')
        &&isValidBossSequence([...after,c])&&!wild(c,[...after,c]));
      if(!extra)break;ids.push(extra.id);after=[...after,extra];
      // Keep prefixes too: an objective may allow a smaller bundle only.
      if(focused||ids.length>=2)rows.push({meldIndex:seed.meldIndex,cardIds:ids.slice()});
    }
  }
  const candidates=[...bossContinuationMoves(s,i,{limit:4}),...rows];
  const rough=m=>{const base=board[m.meldIndex]||[],after=[...base,...p.hand.filter(c=>m.cardIds.includes(c.id))];
    return teamFutureValue([after])-teamFutureValue([base])+m.cardIds.length*8;};
  return [...new Map(candidates.map(m=>[moveKey(m),m])).values()].sort((a,b)=>
    (focusIndex==null?0:Number(b.meldIndex===focusIndex)-Number(a.meldIndex===focusIndex))
    ||rough(b)-rough(a)||moveKey(a).localeCompare(moveKey(b))).slice(0,2);
}

const PICKUP_RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const pickupWild = card => card.joker || String(card.rank)==='2';

// Generate bridges by filling rank windows, not by taking every subset of a
// large hand. Each window can use one wildcard, including the top or a card
// already on the table. The engine still quotes and validates every result.
function pickupBridges(base, top, hand, minCards) {
  const fixed = [...base, top];
  if (fixed.length + minCards > PICKUP_RANKS.length) return [];
  const maxCards = Math.min(PICKUP_RANKS.length, fixed.length+hand.length);
  const anchors = fixed.filter(card => !pickupWild(card));
  const suits = anchors.length ? [anchors[0].suit] : ['♠','♦','♣','♥'];
  const bridges = new Map();
  for (const suit of suits) {
    if (anchors.some(card => card.suit !== suit)) continue;
    const natural = hand.filter(card => !card.joker && card.suit===suit);
    const wilds = hand.filter(pickupWild);
    for (const wildcard of [null, ...fixed.filter(pickupWild)]) {
      const reserved = fixed.filter(card => card !== wildcard);
      if (reserved.some(card => card.joker || card.suit !== suit)) continue;
      for (let start=0; start<PICKUP_RANKS.length; start++) {
        for (let end=start+fixed.length+minCards; end<=Math.min(PICKUP_RANKS.length,start+maxCards); end++) {
          const slots = PICKUP_RANKS.slice(start,end);
          if (!reserved.every(card => {
            const index=slots.indexOf(String(card.rank));
            if(index<0)return false;
            slots.splice(index,1);
            return true;
          })) continue;
          const needed = slots.slice();
          if (wildcard) {
            const missing = slots.findIndex(rank => !natural.some(card => String(card.rank)===rank));
            // Try each position if the existing wildcard could move.
            const positions = missing<0 ? slots.keys() : [missing];
            for (const slot of positions) {
              const ids=fillPickupRanks(needed.filter((_,index)=>index!==slot),natural,[]);
              if(ids)bridges.set(ids.slice().sort().join(','),ids);
            }
          } else {
            const ids=fillPickupRanks(needed,natural,wilds);
            if(ids)bridges.set(ids.slice().sort().join(','),ids);
          }
        }
      }
    }
  }
  return [...bridges.values()];
}

function fillPickupRanks(ranks, natural, wilds) {
  const ids = [];
  let unfilled = 0;
  for (const rank of ranks) {
    const card = natural.find(card => String(card.rank)===rank && !ids.includes(card.id));
    if (card) ids.push(card.id);
    else if (++unfilled > 1) return null;
  }
  if (!unfilled) return ids;
  const wildcard = wilds.find(card => !ids.includes(card.id));
  return wildcard ? [...ids,wildcard.id] : null;
}

const cleanCanastra = kind => ['limpa','real','asas'].includes(kind);

function repelledEntryReserveCredit(initial, before, after, base, sacrifice) {
  const intent = initial.boss.currentIntent;
  if (base?.length !== 3 || !sacrifice || intent?.abilityId !== 'horde_invasion') return 0;
  const status = (state) => state.boss.combatEntities?.find(entity => entity.id === intent.payload.entityId)?.status;
  return ['entering','persistent'].includes(status(before)) && status(after) === 'repelled' ? sacrifice : 0;
}

function preferPickupDestinations(results, initial, botIndex, pickupStates) {
  if(results.length<2)return results;
  const teamId = initial.players[botIndex].teamId;
  const original = initial.teams[teamId].melds.map((base,index)=>({
    index, kind:classifyMeldForUi(base).kind, natural:!base.some(card=>wild(card,base))
  }));
  const minimum = bossStockOpportunityValue(initial,botIndex);
  const outcomes = results.map(result=>{
    const {next, projected} = pickupStates.get(result);
    const melds = next.teams[teamId].melds;
    let sacrificed=0;
    const dirtied=new Set();
    for(const {index,kind,natural} of original) {
      const after=melds[index];
      if(cleanCanastra(kind)&&!cleanCanastra(classifyMeldForUi(after).kind))sacrificed+=BOSS_DAMAGE_BY_KIND[kind];
      if(natural&&after?.some(c=>wild(c,after)))dirtied.add(index);
    }
    const entities=next.boss.combatEntities || [];
    const killed=new Set(entities.filter(e=>e.hp===0&&!isCombatEntityAlive(e)).map(e=>e.id));
    const active=entities.filter(isCombatEntityAlive);
    const hand = new Set(next.players[botIndex].hand.map(card=>card.id));
    return {result,state:projected.state,sacrificed,dirtied,killed,active,hand,health:health(projected.state),danger:dangerCost(projected.state)};
  });
  // Give the better destination at least the same place in the ranking. Keep
  // the other quotes available in case a live prerequisite rejects it.
  for (const a of outcomes) {
    a.priority=a.result.score;
    if(a.result.score<minimum||a.state.boss.result?.victory===false)continue;
    for (const b of outcomes) {
      if(a.health>=b.health||a.result.quote.count!==b.result.quote.count||a.sacrificed>b.sacrificed
        || a.hand.size<b.hand.size || b.state.boss.result?.victory===true || b.state.boss.defeated
        || a.state.deadChunksTaken?.[teamId]<b.state.deadChunksTaken?.[teamId]
        || a.danger>b.danger || a.state.boss.hp>b.state.boss.hp
        || (a.state.boss.bloodLinkProtection||0)>(b.state.boss.bloodLinkProtection||0)
        || ![...b.hand].every(id=>a.hand.has(id)))continue;
      // Extra damage alone doesn't justify dirtying another natural run.
      // A confirmed auxiliary kill can still win the comparison, subject to
      // the same checks for completed canastras, remaining cards and danger.
      if([...a.dirtied].some(index=>!b.dirtied.has(index))
        && !a.state.boss.defeated && !b.active.some(e=>a.killed.has(e.id)))continue;
      a.priority=Math.max(a.priority,b.result.score);
    }
  }
  return outcomes.sort((a,b)=>b.priority-a.priority
    || Number(b.priority>b.result.score)-Number(a.priority>a.result.score)
    || b.result.score-a.result.score).map(row=>row.result);
}

export function rankBossDiscardPickups(state,botIndex,{maxCandidates=64}={}) {
  const s = bossObservableState(state,botIndex), p=s.players[botIndex], team=s.teams[p.teamId], top=s.discard.at(-1);
  if (!top) return [];
  const destinations = [];
  // Existing destinations include real bridges; never borrow legality from a
  // different game. The quote decides top-only versus full pickup.
  for (let m=0;m<team.melds.length;m++) {
    destinations.push({meldIndex:m,handCardIds:[]});
    for (const c of p.hand) destinations.push({meldIndex:m,handCardIds:[c.id]});
  }
  for (const [a,b] of planPairIndexesWithTop(p.hand,top)) destinations.push({meldIndex:null,handCardIds:[p.hand[a].id,p.hand[b].id]});
  const available=p.hand.filter(c=>!isBossCardBlocked(s,p.id,c.id,'play'));
  for (const [meldIndex,base] of team.melds.entries()) {
    if(!canBossUseMeld(s,p.id,meldIndex)||isBossMeldLocked(s,p.teamId,meldIndex))continue;
    for(const handCardIds of pickupBridges(base,top,available,2))destinations.push({meldIndex,handCardIds});
  }
  if(canBossCreateMeld(s,p.id)){
    for(const handCardIds of pickupBridges([],top,available,3))destinations.push({meldIndex:null,handCardIds});
  }
  // Purchase is still mandatory. Discarding the old last card before buying
  // invents a failed final strike and falsely prices every pickup as a rescue.
  // Stock identities stay unknown; keep our real deadlines, not that exit.
  const baseline = deadlineProjection(s,botIndex,{planDiscard:false});
  const results = [], candidates=[], pickupStates=new WeakMap();
  for (const destination of destinations) {
    const quote = quoteBossDiscardPickup(s,p.id,destination);
    if (!quote.allowed) continue;
    const cards=[...destination.handCardIds.map(id=>p.hand.find(c=>c.id===id)),top];
    const base=team.melds[destination.meldIndex] || [],after=[...base,...cards];
    const held=[...p.hand.filter(c=>!destination.handCardIds.includes(c.id)),...s.discard.slice(-quote.count,-1)];
    const rough=teamFutureValue([after])-teamFutureValue([base])+cooperativeHandValue(held,[...team.melds,after])
      - wildcardCost(s,botIndex,{meldIndex:destination.meldIndex},cards,after).total;
    candidates.push({destination,quote,rough,key:JSON.stringify(destination),group:`${quote.protected?'top':'full'}:${destination.meldIndex==null?'new':'extend'}`});
  }
  const budget=Math.max(0,Math.floor(maxCandidates));
  // Keep the old 32 incumbents as a conservative control; otherwise a cheap
  // rough score can crowd out an objective whose deadline only the engine sees.
  const selected=new Set(candidates.slice(0,Math.floor(budget/2)));
  candidates.sort((a,b)=>b.rough-a.rough||a.group.localeCompare(b.group)
    || a.key.localeCompare(b.key));
  // Separate opportunity budgets for new/existing and full/protected pickups.
  // Quality ranks each group; generation order cannot consume the whole budget.
  const groups=[...new Set(candidates.map(c=>c.group))];
  const reserved=Math.floor((budget-selected.size)/Math.max(1,groups.length));
  for(const group of groups) for(const c of candidates.filter(c=>c.group===group).slice(0,reserved)) selected.add(c);
  for(const c of candidates) {if(selected.size>=budget)break;selected.add(c);}
  for (const {destination,quote} of selected) {
    const next=copy(s), held=next.players[botIndex];
    const taken=next.discard.splice(next.discard.length-quote.count,quote.count);
    held.hand.push(...taken); next.hasDrawnThisTurn=true;
    notifyBossDiscardTaken(next,p.id,taken);
    const move={meldIndex:destination.meldIndex,cardIds:[...destination.handCardIds,top.id]};
    const cardOriginsById=Object.fromEntries(destination.handCardIds.map(id=>[id,'hand']));
    cardOriginsById[top.id]='discard';
    const played=simulateBossMove(next,botIndex,move,{creditEligibleCardIds:destination.handCardIds,cardOriginsById});
    if (!played) continue;
    notifyBossPurchaseCompleted(played,p.id);
    const after=played.players[botIndex], board=played.teams[p.teamId].melds;
    const marginals=cooperativeHandMarginals(after.hand,board);
    const useful=after.hand.filter(c=>c.joker || marginals.get(c.id)>0).length;
    const isolated=Math.max(0,after.hand.length-useful);
    const terms=contributionTerms(next,botIndex,move,played),projected=deadlineProjection(played,botIndex);
    const deadlineDelta=projected.value-baseline.value;
    const isolationPenalty=isolated*(s.stock.length<=15?2:1);
    const entryCredit=repelledEntryReserveCredit(s,baseline.state,projected.state,
      team.melds[move.meldIndex],terms.wildcard.sacrifice);
    const economicCredit=shortRunPayoff(s,baseline,projected,played,terms.wildcard.shortSacrifice);
    const score=deadlineDelta-isolationPenalty+terms.naturalBonus-terms.wildcard.total+entryCredit+economicCredit;
    const result={intent:destination.meldIndex==null?{wants:true,action:'new',handIndexes:destination.handCardIds.map(id=>p.hand.findIndex(c=>c.id===id))}
      :{wants:true,action:'extend',meldIndex:destination.meldIndex,handIndexes:destination.handCardIds.map(id=>p.hand.findIndex(c=>c.id===id))},
      quote,score, useful, isolated,diagnostics:{deadlineDelta,plannedDiscardCardId:projected.discardCardId || null,isolationPenalty,naturalBonus:terms.naturalBonus,
        pickupVictory:played.boss.result?.victory===true || (played.boss.defeated===true && !played.boss.result),
        wildcardPenalty:terms.wildcard.total,...terms.wildcard,entryCredit,economicCredit,objective:objectiveDiagnostic(baseline.state,projected.state,s.boss.currentIntent?.abilityId),acquiredCount:quote.count,
        acquiredHandValue:cooperativeHandValue(after.hand,board)-cooperativeHandValue(p.hand.filter(c=>!destination.handCardIds.includes(c.id)),board),
        cleanPotentialDelta:teamFutureValue(board)-teamFutureValue(team.melds)}};
    results.push(result);
    pickupStates.set(result,{next:played,projected,wildcardPenalty:terms.wildcard.total,
      shortSacrifice:terms.wildcard.shortSacrifice,naturalBonus:terms.naturalBonus});
  }
  results.sort((a,b)=>b.score-a.score);
  // At most12 canonical continuation simulations across the leading pickups.
  // Receiving a large pile is not itself useful: compare what can actually be
  // played next, then value the remaining cards. The top quote stays mandatory.
  let remaining=12;
  const promising=usesBankerShortRunValuation(s)&&results[0]?.score<3
    ? results.filter(row=>row.diagnostics.shortSacrifice>0).sort((a,b)=>
      (b.score+b.diagnostics.shortSacrifice)-(a.score+a.diagnostics.shortSacrifice))[0] : null;
  const leads=promising?[promising,...results.filter(row=>row!==promising).slice(0,5)]:results.slice(0,6);
  for(const result of leads) {
    if(!remaining)break;
    const initial=pickupStates.get(result);if(!initial)continue;
    let frontier=[{...initial,path:[]}];
    for(let depth=0;depth<2&&remaining;depth++) {
      const children=[];
      for(const node of frontier) {
        if(!node.next.players[botIndex].hand.length||node.next.boss.defeated||node.next.boss.result)continue;
        const focus=result===promising?promising.intent.meldIndex:null;
        for(const move of knownPickupContinuations(node.next,botIndex,focus)) {
          if(!remaining)break;remaining--;
          const step=projectedMovePath(node.next,botIndex,[move]);if(!step)continue;
          const path=[...node.path,move],penalty=node.wildcardPenalty+step.wildcardPenalty,natural=node.naturalBonus+step.naturalBonus;
          const after=step.next.players[botIndex],board=step.next.teams[p.teamId].melds;
          const marginals=cooperativeHandMarginals(after.hand,board);
          const useful=after.hand.filter(c=>c.joker||marginals.get(c.id)>0).length,isolated=after.hand.length-useful;
          const isolationPenalty=isolated*(s.stock.length<=15?2:1),projected=deadlineProjection(step.next,botIndex);
          const shortSacrifice=node.shortSacrifice+step.shortSacrifice;
          const economicCredit=shortRunPayoff(s,baseline,projected,step.next,shortSacrifice);
          const delta=projected.value-baseline.value,score=delta-isolationPenalty+natural-penalty+economicCredit;
          children.push({next:step.next,path,wildcardPenalty:penalty,shortSacrifice,naturalBonus:natural});
          if(score>result.score){
            pickupStates.set(result,{...initial,next:step.next,projected});
            Object.assign(result,{score,useful,isolated,diagnostics:{...result.diagnostics,
            deadlineDelta:delta,isolationPenalty,naturalBonus:natural,wildcardPenalty:penalty,
            followupWildcardPenalty:penalty-initial.wildcardPenalty,continuations:path,entryCredit:0,economicCredit,
            deadCards:projected.deadCards || 0,deferredPartnerIds:projected.deferredPartnerIds || [],
            resourceRunway:{stockPreserved:s.stock.length,deadCardsRemaining:(s.deadPiles||[]).reduce((n,p)=>n+p.length,0),
              knownHandAfterPlan:after.hand.length,stockDrawWouldExhaust:s.stock.length===1&&!(s.deadPiles||[]).some(p=>p.length)},
            objective:objectiveDiagnostic(baseline.state,projected.state,s.boss.currentIntent?.abilityId)}});
          }
        }
      }
      frontier=children.slice(0,2);
    }
  }
  results.sort((a,b)=>b.score-a.score);
  return preferPickupDestinations(results,s,botIndex,pickupStates);
}

export function bossFinalNaturalMoves(state,botIndex) {
  const s=bossObservableState(state,botIndex),p=s.players[botIndex];
  const moves=bossContinuationMoves(s,botIndex,{limit:24}).filter(move=>{
    if(move.meldIndex==null || move.cardIds.some(id=>hasUnspentCastleItem(s,id)))return false;
    const base=s.teams[p.teamId].melds[move.meldIndex],ids=new Set(move.cardIds);
    const after=[...base,...p.hand.filter(c=>ids.has(c.id))].map(card=>({...card}));
    normalizePlayedMeld(after);
    // The fallback cannot spend a wildcard or silently convert a natural 2
    // already on the table. Such moves need the full turn comparison.
    return after.every(card=>!wild(card,after) || (!ids.has(card.id)
      && base.some(old=>old.id===card.id && wild(old,base))));
  });
  // This safety net runs after the main planner. For already dirty games,
  // rescue the last natural we would otherwise discard; do not drain held
  // cards into a dirty game merely because a single addition scores well.
  // Extra plays can feed Devorador or change another public obligation. The
  // general case remains an audit finding until full-turn valuation improves.
  const dirty=move=>s.teams[p.teamId].melds[move.meldIndex].some(c=>wild(c,s.teams[p.teamId].melds[move.meldIndex]));
  const discard=moves.some(dirty)?rankBossDiscards(s,botIndex)[0]?.cardId:null;
  return moves.filter(move=>!dirty(move)||p.hand.length===1&&move.cardIds.includes(discard));
}

// Read-only console/DevTools diagnostic. Only own hand and public information;
// no logs, persistent state, hidden card identities or normal UI additions.
export function inspectBossBotDecision(state,botIndex,moves=[]) {
  const s=bossObservableState(state,botIndex);
  const stockScore=bossStockOpportunityValue(s,botIndex);
  const pickups=rankBossDiscardPickups(s,botIndex);
  const ranked=rankBossMoves(s,botIndex,moves);
  return {stockScore,holdScore:0,pickups:pickups.map(({intent,quote,score,diagnostics})=>({intent,quote,score,diagnostics})),
    moves:ranked.map(({move,score,diagnostics})=>({move,score,diagnostics}))};
}

// Conservative cooperation: a visible partner contribution demonstrates suit
// interest, not possession of an unseen rank. Capped benefit never sacrifices a
// connected own sequence/wildcard. No persistent history is stored in saves.
export function cooperativeDiscardAdjustment(state,botIndex,card) {
  return visibleDiscardAdjustment(bossObservableState(state,botIndex),botIndex,card);
}
function visibleDiscardAdjustment(s,botIndex,card) {
  const p=s.players[botIndex], melds=s.teams[p.teamId].melds;
  const own=cooperativeHandValue(p.hand,melds)-cooperativeHandValue(p.hand.filter(c=>c.id!==card.id),melds);
  if (card.joker || String(card.rank)==='2' || own>=7) return 0;
  const actions=[...(s.publicActions || []),s.lastAction].filter(Boolean);
  const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'];
  const interested=actions.some(a=>['meldNew','meldExtend'].includes(a.type) && a.playerId!==p.id
    && s.players.some(o=>o.id===a.playerId && o.teamId===p.teamId)
    && (a.cards || []).some(c=>c.suit===card.suit && !c.joker
      && Math.abs(ranks.indexOf(String(c.rank))-ranks.indexOf(String(card.rank)))<=2));
  const bonus=interested && s.discard.length>=8 ? 6 : 0;
  return bonus ? -bonus : 0;
}

export function rankBossDiscards(state,botIndex) {
  const s=bossObservableState(state,botIndex),p=s.players[botIndex],base=deadlineValue(s,botIndex);
  return p.hand.filter(c=>c.id!==s.pickedDiscardCardId && !isBossCardBlocked(s,p.id,c.id,'discard')).map(card=>{
    const projected=projectDiscard(s,botIndex,card);if(!projected)return null;
    return {cardId:card.id,score:projected.value-base,
        diagnostics:{opportunity:projected.opportunity,orderPoints:projected.orderPoints,keptLixoOpen:projected.keptLixoOpen,lixoBlockCost:projected.lixoBlockCost,
        deadCardsAfter:deadHandCount(projected.state,botIndex),objective:objectiveDiagnostic(s,projected.state,s.boss.currentIntent?.abilityId)}};
  }).filter(Boolean).sort((a,b)=>{
    if(s.boss.id==='dimitrescu') {
      // Items are retained even while temporarily unusable. The sole exception
      // is a canonical terminal loss avoided by the competing discard.
      const lossA=!!a.diagnostics.objective.lossAfterAction,lossB=!!b.diagnostics.objective.lossAfterAction;
      if(lossA!==lossB)return Number(lossA)-Number(lossB);
      const itemA=hasUnspentCastleItem(s,a.cardId),itemB=hasUnspentCastleItem(s,b.cardId);
      if(itemA!==itemB)return Number(itemA)-Number(itemB);
    }
    return b.score-a.score || Number(b.diagnostics.keptLixoOpen)-Number(a.diagnostics.keptLixoOpen)
      || a.diagnostics.deadCardsAfter-b.diagnostics.deadCardsAfter || a.cardId.localeCompare(b.cardId);
  });
}

// Shared recovery path for all six bosses. The normal ranked discard strategy
// must remain the first choice even after a timeout/error; hand index zero is
// NOT a meaningful measure of expendability.
export function selectBossRecoveryDiscardIndex(state,botIndex,blocked=null) {
  const p=state?.players?.[botIndex];if(!p)return -1;
  const legal=c=>c?.id && c.id!==state.pickedDiscardCardId
    && !(blocked ? blocked(p.id,c.id,'discard') : isBossCardBlocked(state,p.id,c.id,'discard'));
  try {
    for(const choice of rankBossDiscards(state,botIndex)) {
      const index=p.hand.findIndex(c=>c.id===choice.cardId&&legal(c));
      if(index>=0)return index;
    }
  } catch {} // A failed planner must not prevent a legal recovery.

  // Minimal independent fallback if the full engine simulation fails too.
  // Use only this player's hand and public team melds, never hidden cards.
  const board=state?.teams?.[p.teamId]?.melds || [];
  const choices=p.hand.map((card,index)=>({card,index})).filter(({card})=>legal(card));
  if(!choices.length)return -1;
  const scored=choices.map(({card,index})=>{
    let cost=hasUnspentCastleItem(state,card.id)?600:0;
    if(card.joker||card.forceWild)cost+=300;
    else if(String(card.rank)==='2')cost+=180;
    try {
      const remaining=p.hand.filter(c=>c.id!==card.id);
      cost+=Math.max(0,cooperativeHandValue(p.hand,board)-cooperativeHandValue(remaining,board));
      if(board.some(m=>isValidBossSequence([...m,card])))cost+=80;
    } catch {} // Preserve a deterministic last resort for damaged saves.
    return {index,cost,id:String(card.id)};
  }).sort((a,b)=>a.cost-b.cost||a.id.localeCompare(b.id));
  return scored[0].index;
}
