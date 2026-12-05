const cues = {
  banker: {
    audit: ['As contas não fecham.', 'audit', 'intent', 40],
    collateral: ['Toda dívida exige uma garantia.', null, 'intent', 46],
    interest: ['Os juros não esperam.', null, 'resource', 40],
    tax: ['Cobrança aplicada', 'tax', 'discard', 40],
    limit: ['Ultrapassaram o limite.', 'tax', 'intent', 40],
    danger: ['Já posso preparar a execução do contrato.', null, 'portrait', 25],
    recovery: ['Uma renegociação? Interessante.', null, 'portrait', 20],
    low: ['Não aceito esse prejuízo!', null, 'portrait', 25],
  },
  dominadora: {
    punish: ['Eu não pedi a sua opinião.', 'metal', 'player', 40],
    collar: ['Agora, obedeçam.', 'metal', 'card', 42],
    possession: ['Isso agora me pertence.', 'metal', 'meld', 43],
    break: ['Eu não autorizei isso.', 'metal', 'meld', 62],
    swap: ['Eu decido o que fica com vocês.', null, 'intent', 38],
    // chainChange já toca o chicote pelo áudio de recurso da Dominadora.
    control: ['Você só joga quando eu permito.', null, 'player', 42],
    danger: ['Um de vocês já aprendeu a obedecer.', null, 'portrait', 25],
    recovery: ['Ainda não terminou.', null, 'portrait', 20],
    low: ['Não confundam resistência com liberdade.', null, 'portrait', 25],
  },
  matriarca_esmeralda: {
    bloom: ['Mais uma vida para o meu jardim.', null, 'resource', 40],
    heal: ['A floresta sempre recupera o que lhe pertence.', null, 'resource', 36],
    pollen: ['Até o que descartam me alimenta.', 'pollen', 'discard', 48],
    cocoon: ['Podem cortar as folhas. As raízes continuam.', 'cocoon', 'resource', 63],
    rebirth: ['A Matriarca renasceu', null, 'portrait', 79],
    crown: ['Minhas raízes ainda os alcançarão.', 'pollen', 'meld', 53],
    danger: ['Só falta uma.', null, 'portrait', 25],
    recovery: ['O jardim ainda respira.', null, 'portrait', 20],
    low: ['Nem toda primavera é eterna.', null, 'portrait', 25],
  },
  dimitrescu: {
    tribute: ['Tributo de Sangue cobrado', null, 'resource', 36],
    punish: ['A cobrança de Sede foi aplicada', 'punish', 'resource', 43],
    heal: ['A Lady recuperou vida', null, 'resource', 34],
    clot: ['Coágulo Carmesim rompido', 'clot', 'resource', 61],
    cursed: ['O Morto profanado foi recolhido', 'punish', 'dead', 50],
    daughter: ['Uma filha caiu', null, 'entity', 78],
    phase: ['Lady Dimitrescu se transformou', null, 'portrait', 76],
    danger: ['Sede de Sangue em nível crítico', null, 'portrait', 25],
    recovery: ['A Sede de Sangue recuou', null, 'portrait', 20],
    low: ['Lady Dimitrescu está enfraquecida', null, 'portrait', 25],
  },
  nehelenia: {
    illusion: ['Você realmente acredita no que viu?', 'prison', 'resource', 40],
    prison: ['Seu reflexo agora me pertence.', 'prison', 'player', 42],
    break: ['O espelho se partiu', 'glass', 'resource', 64],
    prison_release: ['O cooperador foi libertado do espelho', 'glass', 'player', 64],
    release: ['A influência do auxiliar foi desfeita', 'glass', 'entity', 61],
    watch_release: ['A vigilância terminou. O jogo está livre.', 'glass', 'meld', 60],
    danger: ['Logo não saberão o que é real.', null, 'portrait', 25],
    recovery: ['Como ousam?', null, 'portrait', 20],
    low: ['O meu mundo não pode desaparecer.', null, 'portrait', 25],
  },
  nemesis: {
    stars: ['Alvo S.T.A.R.S. marcado', null, 'player', 33],
    punish: ['A falha aumentou a Infecção', 'strike', 'resource', 40],
    grab: ['Cartas agarradas até o fim do turno', 'strike', 'card', 46],
    enter: ['Um zumbi entrou na mesa', 'enter', 'entity', 58],
    repel: ['Zumbi repelido', 'repel-reaction', 'entity', 65],
    killed: ['Zumbi abatido', 'killed-reaction', 'entity', 70],
    revive: ['Zumbi reanimado', 'revive', 'entity', 68],
    buff: ['Zumbi reforçado', null, 'entity', 54],
    omega: ['Surto Ômega ativado', 'omega', 'portrait', 59],
    danger: ['Infecção em nível crítico', 'enter', 'portrait', 25],
    recovery: ['A Infecção recuou', 'repel', 'portrait', 20],
    low: ['Nemesis está enfraquecido', null, 'portrait', 25],
  },
};
export const BOSS_IMMERSION_BOSSES = Object.keys(cues);
const effectPath = (boss, cue) => cue ? 'assets/sfx/boss-effects/' + boss + '/' + cue + '.mp3' : null;
const hurtText = {
  banker: ['O Banqueiro perde a compostura', 'O Banqueiro vacila com o golpe'],
  dominadora: ['A Dominadora reage com raiva', 'A Dominadora perde o controle'],
  matriarca_esmeralda: ['A Matriarca sente o golpe', 'O grito da Matriarca atravessa a mesa'],
  dimitrescu: ['Lady Dimitrescu recua com o golpe', 'Lady Dimitrescu reage com indignação'],
  nehelenia: ['A dor de Nehelenia ecoa', 'O grito de Nehelenia reverbera'],
  nemesis: ['Nemesis rosna de dor', 'Nemesis solta um rugido devastador'],
};
const hurtKinds=['real','asas'];
function hurtCue(bossId,kind) {
  const index=hurtKinds.indexOf(kind);
  if (index<0 || !hurtText[bossId]) return null;
  const id='hurt-'+kind;
  const audio=effectPath(bossId,id);
  return {id,text:hurtText[bossId][index],audio,voice:audio,anchor:'portrait',level:'important',priority:index===0?66:74,afterCanastra:true};
}

export function canastraHurtReaction(boss,event) {
  if (event.type!=='bossDamage' || event.targetId!=='boss' || !(event.appliedDamage>0) || !(event.canastraDamage>0) ||
      event.newKind===event.oldKind || event.reborn || event.hp<=0 || boss.result || boss.defeated) return null;
  return hurtCue(boss.id,event.newKind);
}
const consequential = {
  banker: ['audit','collateral','limit'],
  dominadora: ['punish','collar','possession','break','control'],
  matriarca_esmeralda: ['bloom','pollen','cocoon','crown'],
  dimitrescu: ['punish','clot','cursed'],
  nehelenia: ['illusion','prison','break','prison_release','release','watch_release'],
  nemesis: ['punish','enter','repel','grab','buff','omega'],
};
const critical = {
  matriarca_esmeralda: ['rebirth'], dimitrescu: ['daughter','phase'], nemesis: ['killed','revive'],
};

export function bossReactionCue(bossId, id, event = {}) {
  const cue = cues[bossId]?.[id];
  if (!cue) return null;
  const [text, audio, anchor, priority] = cue;
  const entityId=event.sourceEntityId ?? event.targetEntityId ?? event.entityId ?? event.targetId ?? event.daughter ?? event.attendant;
  const level=critical[bossId]?.includes(id) ? 'critical' : consequential[bossId]?.includes(id) ? 'important' : 'common';
  return { id, text, audio:effectPath(bossId,audio), anchor:bossId==='dimitrescu' && id==='punish' && entityId ? 'entity' : anchor, priority, level,
    playerId:event.targetPlayerId ?? event.playerId ?? event.trappedPlayerId,
    entityId, eventId:event.actionId, phase:event.phase, cardIds:event.cardIds ?? (event.cardId == null ? [] : [event.cardId]),
    meldIndex:event.meldIndex, meldId:event.meldId, deadIndex:event.deadIndex,
    bossRecoil:bossId==='nemesis' && ['repel','killed'].includes(id) };
}

export const bossImmersionPreviews = bossId => [
  ...Object.keys(cues[bossId] || {}).map(id => bossReactionCue(bossId,id)),
  ...hurtKinds.map(kind=>hurtCue(bossId,kind)).filter(Boolean),
];

export const bossDeathSound = boss => cues[boss] ? effectPath(boss,'death') : null;
export const IMMERSION_SPECIAL_DEFEATS = Object.freeze({
  banker:'max_debt', dominadora:'both_players_dominated', matriarca_esmeralda:'max_bloom',
  dimitrescu:'max_blood', nehelenia:'five_dream_mirrors', nemesis:'max_infection',
});
export const bossImmersionVictorySound = boss => boss === 'nemesis' ? effectPath(boss,'win') : null;

export function reactionForBossEvent(boss, e) {
  const cue=id=>bossReactionCue(boss.id,id,e);
  switch (boss.id) {
    case 'banker':
      if (e.abilityId==='suit_audit' && e.success===false && e.appliedDangerDelta>0) return cue('audit');
      if (e.type==='bossChoice' && e.vaultSound==='close') return cue('collateral');
      if (e.abilityId==='compound_interest' && e.appliedDangerDelta>0) return cue('interest');
      if (e.type==='discardSurcharge' && e.amount>0) return cue('tax');
      if (e.type==='bossDamage' && e.creditLimitDebt>0) return cue('limit');
      break;
    case 'dominadora':
      if (e.type==='dominatrixOrder' && ['failed','disobeyed'].includes(e.status) && e.dominationApplied>0) return cue('punish');
      if (e.type==='chainChange' && ['forced_choice','final_order','exposure_failed'].includes(e.reason) && e.dominationDelta>0) {
        return {...cue('punish'),audio:null};
      }
      if (e.type==='possessionReleased') return cue('break');
      if (e.type==='bossAbility' && e.abilityId==='possession' && Number.isInteger(e.meldIndex)) return cue('possession');
      if (e.type==='bossAbility' && e.abilityId==='forced_swap' && e.receivedCards?.length===2) return cue('swap');
      if (e.type==='chainChange' && e.reason==='absolute_control' && e.dominationDelta>0) return cue('control');
      break;
    case 'matriarca_esmeralda':
      if (e.cocoonBroken) return cue('cocoon');
      if (e.type==='natureThreat' && e.status==='failed' && ['pollen','royal_pollen'].includes(e.threatType) && (e.bloomApplied>0 || e.healApplied>0)) return cue('pollen');
      if (e.type==='natureThreat' && e.status==='failed' && e.bloomApplied>0) return cue('bloom');
      if (e.type==='bossHeal' && e.amount>0) return cue('heal');
      if (e.type==='matriarchRebirth' || e.type==='rebirth' || e.reborn) return cue('rebirth');
      if (e.type==='naturePropagation' && e.strengthened) {
        const threat=boss.natureThreats?.find(entry=>entry.id===e.threatId);
        return bossReactionCue(boss.id,'crown',{ ...e, meldIndex:threat?.meldIndex, meldId:threat?.meldId });
      }
      break;
    case 'dimitrescu':
      if (e.type==='daughterDeath') return cue('daughter');
      if (e.type==='phase' && e.phase>1) return cue('phase');
      if (e.bloodClotBroken) return cue('clot');
      if (e.type==='bloodiedDead' && (e.bloodAdded>0 || e.healed>0)) return cue('cursed');
      if (e.abilityId==='red_wine' && e.healAmount>0) return cue('heal');
      if (e.abilityId==='blood_tithe' && e.appliedDangerDelta>0) return cue('tribute');
      if (['crimson_brand','bela_hunt','cassandra_feast'].includes(e.abilityId) && e.appliedDangerDelta>0 && (e.success===false || e.failures>0)) return cue('punish');
      if (e.type==='bloodChange' && e.amount>0 && /^(daughter_(bela|cassandra|daniela)_|daniela_swarm_)/.test(e.actionId)) {
        const daughter=/^daughter_(bela|cassandra|daniela)_/.exec(e.actionId)?.[1];
        return bossReactionCue(boss.id,'punish',{...e,sourceEntityId:e.sourceEntityId || daughter || 'daniela'});
      }
      break;
    case 'nehelenia':
      if (e.mirrorBroken || e.type==='neheleniaAttendantRelease') return cue(e.mirrorBroken?'break':'release');
      if (e.type==='dreamMirror' && e.mirrorProgressDelta>0 && /^(follow_reflection_|mirrored_meld_(?!fake_progress))/.test(e.actionId)) return cue('illusion');
      if (e.type==='bossAbility' && e.abilityId==='mirror_prison' && e.success===true) return cue('prison_release');
      if (e.type==='bossAbility' && e.abilityId==='hawk_watch' && e.attendant==='hawk' && Number.isInteger(e.meldIndex)) return cue('watch_release');
      break;
    case 'nemesis':
      // The engine records a numeric completion grade. Positive infection also
      // covers partial fulfilment; a fully met objective records zero.
      if (e.type==='nemesisObjective' && e.amount>0) return cue('punish');
      if (e.type==='nemesisGrab' && e.cardIds?.length) return cue('grab');
      break;
  }
  return null;
}

export function nemesisTransitionCue(previous, entity) {
  if (!previous) return null;
  if (entity.status==='entering' && entity.transitionEventId && entity.transitionEventId!==previous.transitionEventId) return 'enter';
  if (entity.status==='repelled' && entity.hp===entity.maxHp && entity.transitionEventId && entity.transitionEventId!==previous.transitionEventId) return 'repel';
  if (['corpse','dead'].includes(entity.status) && entity.hp===0 && entity.diedAt && entity.diedAt!==previous.diedAt) return 'killed';
  if (entity.status==='persistent' && entity.revivals>previous.revivals) return 'revive';
  if (entity.status==='persistent' && entity.reinforced && !previous.reinforced) return 'buff';
  return null;
}
