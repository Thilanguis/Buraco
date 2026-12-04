import { CASTLE_BALANCE, ITEM_DEFINITIONS, bloodLinkCapacity, bloodLinkRemaining, furyLevel, ladyTitheBlood, ladyTitheParameters, castleRules, castleItemHpLoss, daughterOriginalHp, hasCastleHemorrhage, castleBleedAmount, castleFrozen, usesGlobalCastleItems } from '../dimitrescu-castle.js';

export function castleItemHelp(type, boss = {castleItemRulesVersion:2}) {
  const rules = castleRules(boss), modern = boss.castleItemRulesVersion === 2;
  const effect = !modern && ['dagger','explosive'].includes(type)
    ? `Causa ${type === 'dagger' ? rules.daggerDamage : rules.explosiveDamage} de dano imediato.`
    : !modern && type === 'cold_flask' ? 'Bloqueia a próxima regeneração.' : type === 'dagger'
      ? `Ao atacar esta filha, ${rules.daggerTransfer * 100}% do dano também atinge a vida da Lady, atravessando suas proteções. Outra Adaga não aumenta essa porcentagem.`
      : type === 'explosive' ? rules.bleedPermanent
        ? `Causa ${rules.explosiveDamage} de dano agora. A filha perde ${castleBleedAmount(boss)} HP antes de regenerar no fim de cada rodada, até morrer. Outro Explosivo causa novo impacto, sem aumentar o sangramento.`
        : `Causa ${rules.explosiveDamage} de dano agora. Nos próximos ${rules.bleedRounds} finais de rodada, ela perde mais ${castleBleedAmount(boss)} HP antes de regenerar. Outro Explosivo renova a duração, sem dobrar o sangramento.` : type === 'anticoagulant'
    ? `Regeneração cai de ${rules.regeneration} para ${rules.anticoagulantRegeneration} HP por rodada, até morrer. Não acumula.` : type === 'relic'
    ? usesGlobalCastleItems(boss)
      ? `Recebe ${Math.round(rules.relicAttackBonus * 100)}% mais dano dos ataques diretos até morrer. Não aumenta Explosivo, hemorragia ou dano indireto. Outra Relíquia não acumula. Com Adaga, primeiro aumenta o ataque e só então transmite 80% do dano efetivo à Lady.`
      : 'Cancela uma passiva da filha: a desta rodada, se ainda pendente, ou a próxima vez que ela agir.'
    : !usesGlobalCastleItems(boss) && modern && type === 'cold_flask'
      ? 'Bloqueia a próxima cura real. Guarda o efeito na vida cheia. Até 2 cargas.' : ITEM_DEFINITIONS[type].special;
  return `${effect}\nPetrifica ${castleItemHpLoss(boss,type)} HP: essa parte da vida não pode ser recuperada. A filha mantém um mínimo de ${rules.daughterHpFloor} HP recuperáveis.`;
}

export function castleItemChip(type, boss) {
  const rules = castleRules(boss);
  if (type === 'explosive') return boss.castleItemRulesVersion === 2 ? `${rules.explosiveDamage} DANO · SANGRA ${castleBleedAmount(boss)}` : `−${rules.explosiveDamage} HP`;
  if (type === 'dagger') return boss.castleItemRulesVersion === 2 ? `VÍNCULO ${Math.round(rules.daggerTransfer * 100)}%` : `−${rules.daggerDamage} HP`;
  if (usesGlobalCastleItems(boss)) return { anticoagulant: `REGEN ${rules.regeneration}→${rules.anticoagulantRegeneration}`,
    cold_flask: 'CONGELA AS 3', relic: `DANO +${Math.round(rules.relicAttackBonus * 100)}%` }[type] || '';
  return { anticoagulant: 'REGEN ↓', cold_flask: 'CURA ×', relic: 'SILENCIA' }[type] || '';
}

export function describeCastleBattleEvent(state, event) {
  if (state.boss?.id !== 'dimitrescu') return null;
  if (!['castleItem', 'daughterBleed', 'daughterDeath'].includes(event.type)) return null;
  const target = state.boss.combatEntities?.find(daughter => daughter.id === event.targetId)?.name || 'A filha';
  if (event.type === 'castleItem') {
    const player = state.players.find(entry => entry.id === event.playerId)?.name || 'Um cooperador';
    const item = ITEM_DEFINITIONS[event.itemType]?.label || 'um item';
    const detail = event.appliedDamage > 0 ? `${target} perdeu ${event.appliedDamage} HP.` : `Aplicado em ${target}.`;
    return { icon: '⚔️', title: `${player} usou ${item}`, detail };
  }
  if (event.type === 'daughterBleed') {
    return { icon: '🩸', title: 'Hemorragia', detail: `${target} perdeu ${event.amount} HP.` };
  }
  return { icon: '💀', title: `${target} foi derrotada`, detail: Number.isFinite(event.fury) ? `A Fúria da Lady subiu para ${event.fury}.` : '' };
}

// Presentation only. The mechanics keep their once-per-round event guard.
export function danielaDiscardActive(state) {
  return state?.boss?.id === 'dimitrescu' && !castleFrozen(state.boss) && !state.finished && !state.boss.result &&
    state.boss.combatEntities?.some(d => d.id === 'daniela' && d.status === 'alive' && d.hp > 0 &&
      d.passive?.status === 'active' && d.passive.round === state.boss.roundNumber);
}

export function daughterPassiveHelp(d, state) {
  const p = d.passive;
  if (d.status === 'dead') return 'Derrotada. Não regenera nem volta à batalha.';
  const rule = d.id === 'bela'
    ? 'CAÇADA: marca uma carta que o alvo pode jogar legalmente. Use-a em um jogo até o fim do turno desse jogador. Falha: +3 Sede. Sem carta válida, não pune.'
    : d.id === 'cassandra'
      ? 'BANQUETE: escolhe um jogo que pode receber cartas legalmente. Adicione uma contribuição legal a ele até o fim da rodada. Falha: +3 Sede. Sem jogo válido, não pune.'
      : 'LIXO +3: a primeira retirada efetiva do Lixo nesta rodada causa +3 Sede, uma única vez para a equipe. Comprar do Monte não ativa.';
  let context = 'Não foi escolhida nesta rodada.';
  if (castleFrozen(state.boss)) context = 'Congelada: passiva bloqueada. Objetivos pendentes foram cancelados sem punição.';
  else if (p?.status === 'suppressed') context = p.suppressedBy === 'freeze'
    ? 'O congelamento cancelou este objetivo sem punição. Só recebe um novo objetivo na próxima seleção.'
    : usesGlobalCastleItems(state.boss) ? 'Objetivo anterior cancelado sem punição.' : 'Relíquia: passiva suspensa nesta rodada.';
  else if (p?.status === 'success') context = 'Objetivo cumprido nesta rodada: sem punição.';
  else if (p?.status === 'failed' || p?.status === 'triggered') context = '+3 Sede já aplicada nesta rodada.';
  else if (p?.status === 'idle') context = 'Não havia como cumprir a tarefa: sem punição nesta rodada.';
  else if (p?.status === 'active') {
    if (d.id === 'bela') {
      const player = state.players.find(player => player.id === p.targetPlayerId);
      const card = player?.hand.find(card => card.id === p.cardId);
      context = `${player?.name || 'Alvo'}: jogue ${card ? card.rank + card.suit : 'a carta marcada'} até o fim do seu turno.`;
    } else if (d.id === 'cassandra') context = `Alimente o Jogo ${p.meldIndex + 1} até o fim da rodada.`;
    else context = 'Reação preparada para a primeira retirada efetiva do Lixo.';
  }
  return `${context}\n\n${rule}`;
}

export function daughterPassiveChips(d, state) {
  const p = d.passive;
  if (d.status === 'dead') return [];
  if (d.id === 'bela') {
    const player = state.players.find(player => player.id === p?.targetPlayerId);
    const card = p?.status === 'active' && player?.hand.find(card => card.id === p.cardId);
    return [card ? `CAÇADA · ${card.rank}${card.suit}` : 'CAÇADA'];
  }
  if (d.id === 'cassandra') return [p?.status === 'active' ? `BANQUETE · JOGO ${p.meldIndex + 1}` : 'BANQUETE'];
  return ['LIXO +3'];
}

export function daughterRegenerationHelp(d, boss = { castleItemRulesVersion: 2 }) {
  if (d.status === 'dead' || !d.hp) return 'Derrotada: não regenera.';
  const available = Math.max(0, d.maxHp - d.hp);
  const frozen = castleFrozen(boss), effective = frozen || d.cold ? 0 : Math.min(d.regeneration, available);
  const now = frozen ? 'Congelada: não regenera enquanto o congelamento durar.' : d.cold ? 'Frio: a próxima regeneração está bloqueada.'
    : !available ? 'Vida completa: não há cura agora.' : `Neste estado, recupera ${effective} HP.`;
  const rules = castleRules(boss);
  return `${now}\nCada filha viva regenera até ${rules.regeneration} HP no fim da rodada, mesmo sem ser escolhida.\nAnticoagulante reduz para ${rules.anticoagulantRegeneration}; ${usesGlobalCastleItems(boss) ? 'Frasco bloqueia a cura das três durante dois turnos consecutivos dos cooperadores' : 'Frio bloqueia uma vez'}. Itens limitam a recuperação a ${d.maxHp} HP. Filhas mortas não regeneram.`;
}

export function daughterRegenerationChip(d, boss) {
  return `PASSIVA +${castleFrozen(boss) || d.cold ? 0 : d.regeneration} HP`;
}

export function castleItemInventory(boss, type) {
  const items = Object.values(boss.castleItems || {}).filter(item => item.type === type);
  return { total: items.length, available: items.filter(item => !item.consumed).length,
    used: items.filter(item => item.consumed).length,
    attached: boss.combatEntities.flatMap(d => d.sacrificedCards).filter(card => card.castleItem.type === type).length };
}

// Cosmetic cardiac monitor. No combat rule reads these fictional values.
const FURY_BPM = [70, 92, 118, 150];
const FURY_RANGES = [[68,72],[88,96],[112,124],[146,152]];
const FURY_NAMES = ['NORMAL', 'FÚRIA I', 'FÚRIA II', 'FÚRIA FINAL'];
const HEART_SAMPLES = 120, HEART_STEP = 25;
const HEART_VARIATION = [0,-2,1,2,-1,-3,0,2,-2,1];

// A short P wave, QRS complex and T wave, with a resting baseline between beats.
function castleHeartWave(phase) {
  const points = [[0,0],[.08,0],[.13,-.12],[.18,0],[.25,0],[.29,.16],
    [.33,-1],[.37,.46],[.41,0],[.49,0],[.57,-.23],[.65,0],[1,0]];
  for (let i=1;i<points.length;i++) {
    const [x,y]=points[i], [px,py]=points[i-1];
    if(phase<=x) return py+(y-py)*(phase-px)/(x-px);
  }
  return 0;
}

function castleHeartReduced(badge) {
  const doc=badge.ownerDocument;
  return doc.body.classList.contains('game-performance-lite') ||
    doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function castleHeartNumber(pulse, bpm) {
  pulse.bpm=bpm;
  const value=String(Math.round(bpm));
  if(pulse.number.textContent!==value) pulse.number.textContent=value;
}

function castleHeartDraw(pulse, sweep=true) {
  const {samples,cursor,path,head}=pulse;
  let d='', pen=false;
  for(let x=0;x<HEART_SAMPLES;x++){
    // Leave a blank gap just ahead of the live sweep; old samples stay stationary.
    if(sweep && (x-cursor+HEART_SAMPLES)%HEART_SAMPLES<5){pen=false;continue;}
    d+=(pen?'L':'M')+x+' '+samples[x].toFixed(1)+' ';
    pen=true;
  }
  path.setAttribute('d',d);
  head.setAttribute('cx',String((cursor+HEART_SAMPLES-1)%HEART_SAMPLES));
  head.setAttribute('cy',String(samples[(cursor+HEART_SAMPLES-1)%HEART_SAMPLES]));
  head.style.display=sweep?'':'none';
  pulse.monitor.dataset.sweep=String(cursor);
}

function castleHeartStatic(pulse) {
  const amplitude=9+(pulse.bpm-68)*.055;
  for(let x=0;x<HEART_SAMPLES;x++) pulse.samples[x]=16+castleHeartWave((x*HEART_STEP*pulse.bpm/60000)%1)*amplitude;
  castleHeartDraw(pulse,false);
}

function stopCastleHeartbeat(badge) {
  const pulse=badge?._furyPulse;
  if(!pulse)return;
  const view=badge.ownerDocument.defaultView;
  if(pulse.frame!=null)view.cancelAnimationFrame(pulse.frame);
  pulse.frame=null; pulse.last=null;
}

function startCastleHeartbeat(badge) {
  const pulse=badge._furyPulse, view=badge.ownerDocument.defaultView;
  if(pulse.frame!=null||pulse.finished||castleHeartReduced(badge))return;
  const tick=now=>{
    pulse.frame=null;
    if(!badge.isConnected||badge._furyPulse!==pulse||!pulse.monitor.isConnected||pulse.finished)return;
    if(castleHeartReduced(badge)){
      pulse.transition=null;castleHeartNumber(pulse,FURY_BPM[pulse.displayed]);castleHeartStatic(pulse);
      pulse.monitor.dataset.running='false';pulse.last=null;return;
    }
    if(pulse.last==null)pulse.last=now;
    const elapsed=Math.min(200,now-pulse.last);pulse.last=now;
    if(pulse.transition){
      const tr=pulse.transition;tr.begin??=now;
      const t=Math.min(1,(now-tr.begin)/1250);
      castleHeartNumber(pulse,tr.start+(tr.target-tr.start)*(1-(1-t)**2));
      if(t===1){pulse.transition=null;pulse.nextVariation=now+2200;}
    }else if(!pulse.pending.size&&now>=pulse.nextVariation){
      const [low,high]=FURY_RANGES[pulse.displayed];
      const next=FURY_BPM[pulse.displayed]+HEART_VARIATION[++pulse.variation%HEART_VARIATION.length];
      castleHeartNumber(pulse,Math.max(low,Math.min(high,next)));
      pulse.nextVariation=now+1900;
    }
    pulse.accumulator+=elapsed;
    let changed=false;
    while(pulse.accumulator>=HEART_STEP){
      pulse.accumulator-=HEART_STEP;
      pulse.phase=(pulse.phase+HEART_STEP*pulse.bpm/60000)%1;
      pulse.samples[pulse.cursor]=16+castleHeartWave(pulse.phase)*(9+(pulse.bpm-68)*.055);
      pulse.cursor=(pulse.cursor+1)%HEART_SAMPLES;changed=true;
    }
    if(changed)castleHeartDraw(pulse);
    pulse.frame=view.requestAnimationFrame(tick);
  };
  pulse.monitor.dataset.running='true';
  pulse.frame=view.requestAnimationFrame(tick);
}

function applyCastleHeartbeat(badge, level, animate=false) {
  const pulse=badge._furyPulse;
  pulse.displayed=level;pulse.monitor.dataset.level=String(level);
  pulse.variation=0;
  const target=FURY_BPM[level];
  pulse.nextVariation=badge.ownerDocument.defaultView.performance.now()+2200;
  if(animate&&!pulse.finished&&!castleHeartReduced(badge)&&pulse.bpm!==target){
    pulse.transition={start:pulse.bpm,target,begin:null};
  }else{
    pulse.transition=null;castleHeartNumber(pulse,target);
    castleHeartStatic(pulse);
  }
  if(pulse.finished||castleHeartReduced(badge)){
    stopCastleHeartbeat(badge);pulse.monitor.dataset.running='false';castleHeartStatic(pulse);
  }else startCastleHeartbeat(badge);
}

export function renderCastleFuryHeartbeat(document, hud, level, { scope='', voiceEvents=[], finished=false }={}) {
  hud?.querySelector('#castleFuryAura')?.remove();
  const badge=hud?.querySelector('#castleFury');
  if(!badge)return;
  let pulse=badge._furyPulse;
  if(!pulse||pulse.scope!==scope){
    stopCastleHeartbeat(badge);
    let stack=badge.closest('#castleFuryStack');
    if(!stack){
      stack=document.createElement('div');stack.id='castleFuryStack';
      badge.before(stack);stack.append(badge);
    }
    stack.querySelector('#castleFuryHeart')?.remove();
    badge.replaceChildren();
    const label=document.createElement('span');label.className='castle-fury-label';badge.append(label);
    const monitor=document.createElement('div');monitor.id='castleFuryHeart';
    monitor.setAttribute('aria-label','Monitor cardíaco fictício');
    const trace=document.createElement('span');trace.className='castle-fury-trace';trace.setAttribute('aria-hidden','true');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 120 32');svg.setAttribute('preserveAspectRatio','none');
    const path=document.createElementNS(ns,'path');path.setAttribute('vector-effect','non-scaling-stroke');
    const head=document.createElementNS(ns,'circle');head.setAttribute('r','1.4');head.setAttribute('class','castle-fury-sweep-head');
    svg.append(path,head);trace.append(svg);
    const bpm=document.createElement('span');bpm.className='castle-fury-bpm';
    const number=document.createElement('span');number.className='castle-fury-bpm-number';
    const unit=document.createElement('span');unit.textContent=' BPM';bpm.append(number,unit);
    monitor.append(trace,bpm);stack.append(monitor);
    pulse=badge._furyPulse={scope,label,number,monitor,path,head,level,displayed:level,pending:new Set(),finished,frame:null,last:null,
      bpm:FURY_BPM[level],samples:new Float32Array(HEART_SAMPLES),cursor:0,phase:0,accumulator:0,transition:null,variation:0,nextVariation:Infinity};
    applyCastleHeartbeat(badge,level);
  }
  const previous=pulse.level;
  pulse.level=level;pulse.finished=finished;
  pulse.label.textContent=FURY_NAMES[level];badge.dataset.level=String(level);
  badge.setAttribute('aria-label','Explicar Fúria da Lady: '+FURY_NAMES[level]);
  if(finished||level<previous){
    pulse.pending.clear();applyCastleHeartbeat(badge,level);
  }else{
    for(const id of voiceEvents)pulse.pending.add(id);
    if(!pulse.pending.size&&pulse.displayed!==level)applyCastleHeartbeat(badge,level,level>previous);
  }
  if(castleHeartReduced(badge)){
    if(!pulse.pending.size){pulse.transition=null;castleHeartNumber(pulse,FURY_BPM[pulse.displayed]);}
    stopCastleHeartbeat(badge);pulse.monitor.dataset.running='false';castleHeartStatic(pulse);
  }else if(!finished)startCastleHeartbeat(badge);
  badge.dataset.voicePending=String(pulse.pending.size>0);
}

export function finishCastleFuryVoice(document,scope,eventId) {
  const badge=document.getElementById('castleFury'),pulse=badge?._furyPulse;
  if(!pulse||pulse.scope!==scope||!pulse.pending.delete(eventId))return;
  badge.dataset.voicePending=String(pulse.pending.size>0);
  if(!pulse.pending.size)applyCastleHeartbeat(badge,pulse.level,true);
}

export function renderCastleHud({ document, hud, state, createHelp, cardFrontHTML, disabled, targetDisabled = disabled, selectTarget, itemSelection = null, applyItem, viewerId = state.players[state.currentPlayer]?.id, furyScope = "", furyVoiceEvents = [] }) {
  const boss = state.boss;
  let panel = document.getElementById('dimitrescuCastlePanel');
  let ribbon = document.getElementById('castleItemRibbon');
  let marker = document.getElementById('castleBloodLink');
  let fury = document.getElementById('castleFury');
  if (boss?.id !== 'dimitrescu') {
    document.getElementById('castleDaggerLink')?.remove();
    stopCastleHeartbeat(fury);
    hud?.querySelector('#castleFuryStack')?.remove();
    panel?.remove(); ribbon?.remove(); marker?.remove(); fury?.remove(); hud?.removeAttribute('data-fury');
    hud?.querySelector("#castleFuryAura")?.remove();
    document.getElementById('bossHpText')?.removeAttribute('aria-label');
    return;
  }
  if (!ribbon) {
    ribbon = document.createElement('div'); ribbon.id = 'castleItemRibbon';
    const title = document.createElement('b'); title.textContent = 'ITENS DO CASTELO'; ribbon.append(title);
    for (const [type, definition] of Object.entries(ITEM_DEFINITIONS)) {
      const button = createHelp(`Explicar ${definition.label}`, definition.label, () => {
        const count = castleItemInventory(ribbon._boss, type);
        return `${castleItemHelp(type,ribbon._boss)}\n\n${count.available}/${count.total} disponíveis · ${count.used} usados · ${count.attached} nas filhas.`;
      }, '');
      const art = document.createElement('img'); art.src = definition.image; art.alt = definition.label; button.append(art); button.dataset.itemType = type;
      const count = document.createElement('span'); count.className = 'castle-item-count'; button.append(count);
      ribbon.append(button);
    }
    ribbon.append(createHelp('Explicar itens do castelo', 'Itens do Castelo', () => `15 cartas têm itens: 3 de cada tipo. Toque no item da sua mão e escolha uma filha.\nCada item tem um efeito próprio e petrifica parte da vida (mínimo recuperável: ${castleRules(ribbon._boss).daughterHpFloor}).\nO contador mostra quantos ainda podem ser usados. Guarde uma carta para descartar.`, 'i'));
    document.getElementById('bossDangerMeter').insertAdjacentElement('afterend', ribbon);
  }
  ribbon._boss = boss;
  for (const button of ribbon.querySelectorAll('[data-item-type]')) {
    const count = castleItemInventory(boss, button.dataset.itemType);
    button.querySelector('.castle-item-count').textContent = `${count.available}/${count.total}`;
    button.title = `${ITEM_DEFINITIONS[button.dataset.itemType].label}: ${count.available} disponíveis, ${count.used} usados, ${count.attached} anexados`;
  }
  if (!marker) {
    marker = document.createElement('div'); marker.id = 'castleBloodLink';
    const fill = document.createElement('span'); fill.className = 'castle-link-fill'; fill.setAttribute('aria-hidden', 'true'); marker.append(fill);
    const label = document.createElement('span'); label.className = 'castle-link-label'; marker.append(label);
    marker.append(createHelp('Explicar Vínculo de Sangue', 'Vínculo de Sangue', () => marker._linkHelp, 'i'));
    document.getElementById('bossHpBar').parentElement.append(marker);
  }
  const protection = bloodLinkRemaining(boss), capacity = bloodLinkCapacity(boss), displayMax = boss.maxHp + capacity;
  const hpBar = document.getElementById('bossHpBar');
  hpBar.style.width = `${boss.hp / displayMax * 100}%`;
  document.getElementById('bossHpText').textContent = `${boss.hp + protection} / ${displayMax}`;
  document.getElementById('bossHpText').setAttribute('aria-label', `${boss.hp} de ${boss.maxHp} HP da Lady, mais ${protection} de proteção`);
  marker.style.width = `${capacity / displayMax * 100}%`; marker.hidden = !capacity;
  marker.querySelector('.castle-link-fill').style.width = `${capacity ? protection / capacity * 100 : 0}%`;
  marker.querySelector('.castle-link-label').textContent = `${protection} PROT.`;
  marker._linkHelp = `Proteção: ${protection}/${capacity}. Seus ataques gastam a proteção antes da vida; o excedente atinge a Lady.\nCada filha viva sustenta até 500 PROT. Ao morrer, retira até 500 restantes. Proteção consumida não volta. O Coágulo absorve primeiro.`;
  marker.setAttribute('aria-label', `${protection} de proteção`);
  const level = furyLevel(boss); hud.dataset.fury = level;
  if (!fury) {
    fury = createHelp('Explicar Fúria da Lady', 'Fúria da Lady', () => fury._furyHelp, '');
    fury.id = 'castleFury'; hud.querySelector('.boss-portrait').append(fury);
  }
  renderCastleFuryHeartbeat(document, hud, level, { scope:furyScope, voiceEvents:furyVoiceEvents, finished:!!(boss.result || state.finished) });
  const titheIntent=boss.currentIntent?.abilityId==='blood_tithe'?boss.currentIntent:null;
  const titheTotal=ladyTitheBlood(boss,2*ladyTitheParameters(boss,titheIntent).heavyTithe,titheIntent);
  fury._furyHelp = `Agora: cura da Lady +${level * 10}% e +${level * CASTLE_BALANCE.furyBloodStep} Sede nas punições gerais dela.\nTributo de Sangue: bônus coletivo +${ladyTitheBlood(boss,1,titheIntent)-1}, cobrado uma única vez. Duas mãos com 11+ cartas pagam +${titheTotal} neste estado.\nMarca Carmesim também aumenta sua base conforme a Fúria, sem ultrapassar o teto anterior. As filhas e Sangue Impuro não recebem esse bônus. Cumprir objetivos continua evitando a punição.`;
  if (!panel) { panel = document.createElement('section'); panel.id = 'dimitrescuCastlePanel'; hud.insertAdjacentElement('afterend', panel); }
  const selected = boss.combatTargetsByPlayer[viewerId];
  const target = boss.combatEntities.some(d => d.id === selected && d.status === 'alive' && d.hp > 0) ? selected : 'boss';
  const mainPortrait = hud.querySelector('.boss-portrait');
  mainPortrait.removeAttribute('aria-hidden');
  mainPortrait.classList.toggle('is-selected', !targetDisabled && target === 'boss');
  let mainTarget = mainPortrait.querySelector('.boss-combat-main-target');
  if (!mainTarget) {
    mainTarget = document.createElement('button'); mainTarget.type = 'button'; mainTarget.className = 'boss-combat-main-target';
    mainPortrait.append(mainTarget);
  }
  mainTarget.setAttribute('aria-label', 'Selecionar Lady Dimitrescu como alvo');
  mainTarget.disabled = targetDisabled; mainTarget.setAttribute('aria-pressed', String(target === 'boss'));
  mainTarget.onclick = () => selectTarget('boss');
  let daggerChip = document.getElementById('castleDaggerLink');
  const linked = boss.combatEntities.filter(d => d.hp > 0 && d.daggerLink);
  if (!linked.length) daggerChip?.remove();
  else {
    if (!daggerChip) {
      daggerChip = createHelp('Explicar Adaga vinculada à Lady', 'Vínculo Sangrento', () => daggerChip._help, '');
      daggerChip.id = 'castleDaggerLink'; daggerChip.classList.add('boss-daughter-state'); mainPortrait.append(daggerChip);
    }
    daggerChip.textContent = `ADAGA · ${castleRules(boss).daggerTransfer * 100}%`;
    daggerChip._help = `${linked.map(d => d.name).join(' e ')}: parte do dano dos ataques também atinge a vida da Lady, ignorando as proteções.\n${castleItemHelp('dagger',boss).split('\n')[0]}`;
  }
  const signature = JSON.stringify([boss.combatEntities, boss.castleFreeze, boss.roundNumber, boss.castlePassiveRound, boss.castleSelectedDaughterIds, disabled, targetDisabled, target, itemSelection, state.players.map(p => p.name)]);
  if (panel.dataset.signature === signature) return;
  panel.dataset.signature = signature; panel.replaceChildren();
  for (const d of boss.combatEntities) {
    const card = document.createElement('article'); card.dataset.entityId = d.id;
    card.className = `boss-daughter-card boss-combat-entity castle-daughter ${d.hp ? '' : 'is-dead'}`;
    card.classList.toggle('is-selected', !targetDisabled && d.id === target);
    const itemStatus = itemSelection?.statuses[d.id];
    card.classList.toggle('is-item-eligible', !!itemStatus?.allowed && !disabled);
    card.classList.toggle('is-item-blocked', !!itemSelection && (!itemStatus?.allowed || disabled));
    const frozen = d.hp > 0 && castleFrozen(boss);
    card.classList.toggle('is-frozen', frozen);
    const portrait = document.createElement('img'); portrait.src = d.portrait; portrait.alt = d.name; portrait.className = 'boss-combat-portrait'; card.append(portrait);
    const name = document.createElement('b'); name.textContent = d.name.toUpperCase(); card.append(name);
    const chips = document.createElement('div'); chips.className = 'boss-combat-chips';
    const debuffs = [
      frozen && ['CONGELADA', `${boss.castleFreeze.remainingTurns} ${boss.castleFreeze.remainingTurns === 1 ? 'turno restante' : 'turnos restantes'}, incluindo o atual.\n${castleItemHelp('cold_flask',boss)}\nHemorragia e ataques continuam funcionando.`],
      d.cold && ['FRIO', boss.castleItemRulesVersion === 2 ? `Impede as próximas ${d.coldCharges || 1} curas da filha. Se a vida estiver completa, guarda o efeito para quando ela se ferir.` : 'Não regenera no próximo fim de rodada. Depois, o efeito acaba.'],
      d.daggerLink && ['VÍNCULO ' + castleRules(boss).daggerTransfer * 100 + '%', castleItemHelp('dagger',boss)],
      hasCastleHemorrhage(d) && [d.hemorrhage.permanent ? `HEMORRAGIA −${d.hemorrhage.amount}` : `HEMORRAGIA · ${d.hemorrhage.remaining}`, d.hemorrhage.permanent
        ? `Perde ${d.hemorrhage.amount} HP antes de regenerar no fim de cada rodada, até morrer. Outro Explosivo não aumenta o sangramento. Esse dano não passa pela Adaga.`
        : `Perde ${d.hemorrhage.amount} HP antes de regenerar, durante mais ${d.hemorrhage.remaining} ${d.hemorrhage.remaining === 1 ? 'rodada' : 'rodadas'}. Esse sangramento não transfere dano pela Adaga.`],
      d.regeneration === castleRules(boss).anticoagulantRegeneration && ['ANTICOAGULANTE', castleItemHelp('anticoagulant',boss)],
      d.relicRound != null && ['RELÍQUIA', d.passive?.status === 'suppressed' ? 'Passiva suspensa nesta rodada. Não bloqueia a regeneração.' : 'Suspende a passiva na próxima oportunidade. Não bloqueia a regeneração.'],
      d.relicAttackBonus && ['DANO +20%', castleItemHelp('relic',boss)],
    ];
    for (const [label, explanation] of debuffs.filter(Boolean)) {
      const chip = createHelp(`Explicar debuff ${label} de ${d.name}`, label, explanation, `↓ ${label}`);
      chip.classList.add('boss-daughter-state', 'castle-debuff'); chips.append(chip);
      if (label === 'CONGELADA') chip.classList.add('castle-freeze-chip');
    }
    card.append(chips);
    const content = document.createElement('div'); content.className = 'boss-combat-content';
    const originalHp = daughterOriginalHp(boss,d);
    const hp = document.createElement('span'); hp.textContent = `${d.hp} / ${originalHp} HP`;
    if (d.maxHp < originalHp) {
      const recoverable = document.createElement('small'); recoverable.className = 'castle-hp-recoverable';
      recoverable.textContent = ` · máx. ${d.maxHp}`; hp.append(recoverable);
    }
    hp.setAttribute('aria-label', `${d.hp} HP atuais, máximo recuperável ${d.maxHp}, original ${originalHp}`);
    const health = document.createElement('div'); health.className = 'castle-daughter-health';
    const meter = document.createElement('meter'); meter.min = 0; meter.max = originalHp; meter.value = d.hp;
    meter.low = d.maxHp * .25; meter.high = d.maxHp * .5; meter.optimum = d.maxHp;
    meter.dataset.health = d.hp > meter.high ? 'normal' : d.hp > meter.low ? 'tension' : 'danger'; meter.setAttribute('aria-label', `HP de ${d.name}`);
    health.append(meter);
    const stone = document.createElement('span'); stone.className = 'castle-hp-petrified';
    stone.hidden = d.maxHp === originalHp; stone.style.width = `${(originalHp - d.maxHp) / originalHp * 100}%`;
    stone.setAttribute('aria-label', `${originalHp - d.maxHp} HP petrificados por itens; máximo recuperável ${d.maxHp}`); health.append(stone);
    if (d.maxHp < originalHp) {
      const reduction = document.createElement('span'); reduction.className = 'castle-max-loss';
      reduction.textContent = `↓ MÁX −${originalHp - d.maxHp}`; chips.append(reduction);
    }
    content.append(hp, health);
    const passive = document.createElement('div'); passive.className = 'castle-passive-chips';
    for (const label of daughterPassiveChips(d, state)) {
      const selectedPassive = boss.castlePassiveRound === boss.roundNumber &&
        !!boss.castleSelectedDaughterIds?.includes(d.id) && !frozen && d.passive?.status !== 'suppressed';
      const chip = createHelp(`Explicar passiva de ${d.name}: ${label}`, `Passiva de ${d.name}`, daughterPassiveHelp(d, state), label);
      chip.classList.add('boss-daughter-state', 'castle-passive-chip');
      // The tint identifies whose round it is, not whether a candidate/punishment is pending.
      chip.classList.toggle('is-highlighted', selectedPassive);
      passive.append(chip);
      const indicator = createHelp(`Explicar regeneração de ${d.name}`, `Regeneração de ${d.name}`,
        daughterRegenerationHelp(d, boss), daughterRegenerationChip(d, boss));
      indicator.classList.add('boss-daughter-state', 'castle-passive-indicator');
      indicator.classList.toggle('is-debuffed', frozen || d.cold || d.regeneration < castleRules(boss).regeneration);
      indicator.classList.toggle('is-highlighted', selectedPassive);
      passive.append(indicator);
    }
    chips.append(passive);
    const stack = document.createElement('div'); stack.className = 'castle-sacrifice-stack';
    for (const saved of d.sacrificedCards) {
      const itemName = ITEM_DEFINITIONS[saved.castleItem.type].label;
      const mini = createHelp(`Explicar ${itemName} sacrificado`, itemName, `${castleItemHelp(saved.castleItem.type,boss)}\n\n${saved.rank}${saved.suit} fica com ${d.name} e volta ao fundo do Lixo quando ela morrer, sem item.`, '');
      mini.className = 'carta castle-sacrifice-card';
      mini.innerHTML = cardFrontHTML({ ...saved, castleItem: { ...saved.castleItem, consumed: false } });
      mini.title = `${saved.rank}${saved.suit} · ${itemName}`;
      mini.style.setProperty('--stack-index', stack.childElementCount); stack.append(mini);
    }
    if (stack.childElementCount) {
      stack.setAttribute('aria-label', `${stack.childElementCount} cartas sacrificadas`); card.append(stack);
      const invested = document.createElement('span'); invested.className = 'castle-sacrifice-label';
      invested.textContent = d.sacrificedCards.map(saved => ITEM_DEFINITIONS[saved.castleItem.type].label).join(' · '); stack.append(invested);
    }
    card.append(content);
    const select = document.createElement('button'); select.type = 'button'; select.className = 'boss-combat-card-target';
    select.disabled = !d.hp || (itemSelection ? disabled || !itemStatus?.allowed : targetDisabled);
    select.setAttribute('aria-label', itemSelection ? `Usar ${itemSelection.label} em ${d.name}` : `Atacar ${d.name}`);
    select.setAttribute('aria-pressed', String(!itemSelection && d.id === target));
    select.title = itemSelection ? (itemStatus?.allowed ? `Aplicar ${itemSelection.label}` : itemStatus?.reason || 'Item indisponível') : '';
    select.onclick = () => itemSelection ? applyItem(d.id) : selectTarget(d.id); card.append(select);
    card.append(createHelp(`Explicar ${d.name}`, d.name, `${daughterPassiveHelp(d, state)}\n\n${daughterRegenerationHelp(d,boss)} Depois de derrotada, não volta.`));
    panel.append(card);
  }
}
