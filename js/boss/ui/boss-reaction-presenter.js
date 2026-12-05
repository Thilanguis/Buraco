import { bossDeathSound, bossReactionCue, canastraHurtReaction, reactionForBossEvent, nemesisTransitionCue, IMMERSION_SPECIAL_DEFEATS } from './boss-immersion-cues.js';

const scopeOf = state => state?.boss && state.matchStartedAt != null ? state.mode+':'+state.matchStartedAt+':'+state.boss.id : null;
const entityKey = (entity, cue, id) => 'entity:'+entity.id+':'+cue+':'+id;
export const isConfirmedBossSnapshot = snapshot => !snapshot.metadata?.hasPendingWrites && !snapshot.metadata?.fromCache;

function pressure(boss) {
  if (boss.id==='dominadora') {
    const dominated=Object.values(boss.chainsByPlayer || {}).some(value=>value>=4);
    return { high:dominated, recovered:!dominated };
  }
  const cap = Number(boss.maxDanger);
  if (!(cap>0)) return { high:false, recovered:false };
  const danger = Number(boss.id==='matriarca_esmeralda' ? boss.bloom : boss.danger);
  return boss.id==='matriarca_esmeralda' ? { high:danger>=cap-1, recovered:danger<=cap-3 }
    : { high:danger/cap>=.8, recovered:danger/cap<=.55 };
}

// The first snapshot is a baseline. Undo keeps the presentation ledger scoped to the same match.
export function createBossImmersionTracker() {
  let scope, seen, entities, previous, previousHp, terminal, terminalTaken, live, warned, recovered, low, lastIntent, omega;
  function observe(state) {
    const boss=state?.boss, key=scopeOf(state);
    if (!key) { scope=null; return { cues:[],critical:false }; }
    const hp=boss.maxHp>0 ? boss.hp/boss.maxHp : 1;
    const initial=scope!==key;
    if (initial) {
      scope=key; seen=new Set(); entities=new Map(); previous=pressure(boss);
      previousHp=hp;
      terminal=false; terminalTaken=false; live=false; warned=false; recovered=false; low=false; lastIntent=null; omega=null;
    }
    const undo=state.lastAction?.type==='undoMove';
    const candidates=[];
    const push=(cue,key)=>{
      if (!cue || seen.has(key)) return;
      seen.add(key);
      if (!initial && !undo) candidates.push(cue);
    };
    let critical=false;
    for (const event of boss.eventLog || []) {
      if (!event.actionId || seen.has('event:'+event.actionId)) continue;
      seen.add('event:'+event.actionId);
      const rebirth=event.type==='matriarchRebirth' || event.type==='rebirth' || event.reborn;
      if (!initial && !undo && (event.type==='phase' || event.type==='daughterDeath' || rebirth)) critical=true;
      const cue=reactionForBossEvent(boss,event);
      push(cue,'cue:'+event.actionId);
      push(canastraHurtReaction(boss,event),'hurt:'+event.actionId);
      if (rebirth && cue?.id!=='rebirth') push(bossReactionCue(boss.id,'rebirth'),'rebirth:'+event.actionId);
    }
    if (boss.id==='nemesis') {
      for (const entity of boss.combatEntities || []) {
        const before=entities.get(entity.id);
        if (initial) {
          if (entity.diedAt) seen.add(entityKey(entity,'killed',entity.diedAt));
          if (entity.revivals) seen.add(entityKey(entity,'revive',entity.revivals));
          if (entity.status==='entering') seen.add(entityKey(entity,'enter',entity.transitionEventId));
          if (entity.status==='repelled') seen.add(entityKey(entity,'repel',entity.transitionEventId));
        }
        const transition=nemesisTransitionCue(before,entity);
        if (transition && transition!=='buff') {
          const identity=transition==='killed'?entity.diedAt:transition==='revive'?entity.revivals:
            entity.transitionEventId;
          push(bossReactionCue(boss.id,transition,{entityId:entity.id}),entityKey(entity,transition,identity));
        }
        entities.set(entity.id,{...entity});
      }
      const intent=boss.currentIntent;
      if (intent && ['stars_hunt','stars_extermination'].includes(intent.abilityId) && intent.payload?.targetPlayerId!=null && intent.id!==lastIntent) {
        push(bossReactionCue(boss.id,'stars',intent.payload),'stars:'+intent.id);
        lastIntent=intent.id;
      }
      if (boss.omegaBuff?.sourceIntentId && boss.omegaBuff.sourceIntentId!==omega) {
        omega=boss.omegaBuff.sourceIntentId;
        push(bossReactionCue(boss.id,'omega'),'omega:'+omega);
      }
      if (boss.hordeBuff?.sourceIntentId && boss.hordeBuff.entityId) {
        push(bossReactionCue(boss.id,'buff',boss.hordeBuff),'buff:'+boss.hordeBuff.sourceIntentId);
      }
    }
    const intent=boss.currentIntent;
    if (boss.id==='dominadora' && ((intent?.abilityId==='collar' && intent.payload?.cardId) ||
        (intent?.abilityId==='double_collar' && intent.payload?.lockedCards?.length))) {
      const locked=intent.payload.lockedCards || [intent.payload];
      for (const card of locked) {
        push(bossReactionCue(boss.id,'collar',card),'restriction:'+intent.id+':'+card.cardId);
      }
    }
    if (boss.id==='nehelenia' && intent?.abilityId==='mirror_prison' && intent.payload?.trappedPlayerId!=null) {
      push(bossReactionCue(boss.id,'prison',intent.payload),'restriction:'+intent.id);
    }
    const action=state.lastAction;
    if (action?.type==='bossSpecial' && !seen.has('special:'+action.id)) {
      seen.add('special:'+action.id);
      if (!initial && !undo) critical=true;
    }

    terminal=!!(state.finished && boss.result);
    const next=pressure(boss);
    if (!terminal && !undo && !initial) {
      if (!warned && next.high && !previous.high) { warned=true;push(bossReactionCue(boss.id,'danger'),'danger'); }
      if (warned && !recovered && next.recovered && !previous.recovered) { recovered=true;push(bossReactionCue(boss.id,'recovery'),'recovery'); }
      if (!low && previousHp>.1 && hp>0 && hp<=.1 &&
          (boss.id!=='matriarca_esmeralda' || boss.rebirthUsed || !boss.bloom)) {
        low=true;push(bossReactionCue(boss.id,'low'),'low');
      }
    }
    previous=next;
    previousHp=hp;
    if (!terminal) live=true;
    return { cues:undo ? [] : candidates.filter(cue=>!terminal || cue.level==='critical')
      .sort((a,b)=>b.priority-a.priority), critical, terminal, undo };
  }
  return {
    observe,
    reset(){scope=null;},
    ready:state => scope!==scopeOf(state) || !live || terminal,
    takeTerminal(state) {
      if (scope!==scopeOf(state) || !live || !terminal || terminalTaken) return false;
      terminalTaken=true;
      return true;
    },
  };
}

const scenes = {
  banker:{impact:760, victory:'Contrato executado', fragments:9},
  dominadora:{impact:1010, victory:'Dominação completa', fragments:8},
  matriarca_esmeralda:{impact:1110, victory:'Primavera eterna', fragments:9},
  dimitrescu:{impact:1220, victory:'Sede máxima', fragments:10},
  nehelenia:{impact:970, victory:'Mundo do Espelho fechado', fragments:0},
  nemesis:{impact:580, victory:'Infecção total', fragments:5},
};
export const bossSubtitleDuration = text => Math.min(4000, Math.max(2000, 1000+String(text || '').length*46));

export function resolveBossImmersionAnchors(doc,cue,{localPlayerId,getMeld}={}) {
  const byId=(selector,key,id)=>id==null ? null :
    Array.from(doc.querySelectorAll(selector)).find(node=>node.dataset[key]===String(id));
  const local=cue.playerId!=null && String(localPlayerId)===String(cue.playerId);
  const player=()=>local ? doc.getElementById('localPlayerLabel') : byId('.opponent-hand','playerId',cue.playerId);
  if (cue.anchor==='card') {
    const cards=local ? (cue.cardIds || []).map(id=>byId('#handContainer .carta[data-card-id]','cardId',id)).filter(Boolean) : [];
    return cards.length ? cards : [player()].filter(Boolean);
  }
  if (cue.anchor==='player') return [player()].filter(Boolean);
  if (cue.anchor==='entity') return [byId('.boss-combat-entity','entityId',cue.entityId) ||
    byId('.boss-nehelenia-attendant-card','attendant',cue.entityId) ||
    byId('.boss-daughter-card','daughter',cue.entityId)].filter(Boolean);
  if (cue.anchor==='dead') return [doc.getElementById(`mortoSlot${cue.deadIndex ?? 0}`)].filter(Boolean);
  if (cue.anchor==='meld') return [getMeld?.(cue.meldIndex,cue.meldId),
    byId('.boss-nehelenia-attendant-card','attendant',cue.entityId)].filter(Boolean);
  const selector={resource:'#bossDangerMeter', intent:'#bossHud .boss-intent', portrait:'#bossHud .boss-portrait',
    discard:'#drawDiscardBtn'}[cue.anchor];
  return selector ? [doc.querySelector(selector)].filter(Boolean) : [];
}

function element(doc, tag, className, text) {
  const node=doc.createElement(tag);
  node.className=className;
  if (text) node.textContent=text;
  return node;
}

export function createBossImmersionRenderQueue({ requestFrame, cancelFrame, currentMatch, present }) {
  let awaitingPaint=[], ready=[], frame=null;
  return {
    enqueue(item) { awaitingPaint.push(item); },
    painted() {
      if (awaitingPaint.length) {
        ready.push(...awaitingPaint);
        awaitingPaint=[];
      }
      if (frame!==null || !ready.length) return;
      frame=requestFrame(()=>{
        frame=null;
        const painted=ready;
        ready=[];
        const match=currentMatch();
        const latest=painted.findLast(item=>item.match===match);
        if (latest) present({...latest,cues:painted.filter(item=>item.match===match).flatMap(item=>item.cues)});
      });
    },
    cancel() {
      if (frame!==null) cancelFrame(frame);
      frame=null;
      awaitingPaint=[];
      ready=[];
    },
  };
}

export function createBossReactionAudioQueue({playSound,now=()=>performance.now(),limit=4}) {
  let active=null, pending=[];
  const settle=(job,reason)=>job.onSettled?.(reason);
  function complete(job,reason) {
    if (active!==job) return;
    active=null;
    clearTimeout(job.timer);
    clearTimeout(job.startTimer);
    job.controller.abort();
    settle(job,reason);
    drain();
  }
  function drain() {
    if (active) return;
    while (pending.length) {
      const job=pending.shift();
      if (now()>job.deadline || job.signal?.aborted) { settle(job,'expired');continue; }
      active=job;
      job.controller=new AbortController();
      job.signal?.addEventListener('abort',()=>complete(job,'cancelled'),{once:true,signal:job.controller.signal});
      job.timer=setTimeout(()=>complete(job,'timeout'),job.timeout ?? (job.voice?12000:4000));
      job.startTimer=setTimeout(()=>complete(job,'expired'),Math.max(0,job.deadline-now()));
      try {
        playSound(job.path,job.controller.signal,{voice:job.voice,onStart:()=>{
          clearTimeout(job.startTimer);
          job.onStart?.();
        },onFinish:()=>complete(job,'finished')});
      } catch { complete(job,'error'); }
      return;
    }
  }
  function enqueue(options) {
    if (!options.path || options.signal?.aborted) { settle(options,'cancelled');return; }
    if (options.common && (active || pending.length)) return;
    const duplicate=pending.find(job=>job.path===options.path && job.group===options.group);
    if (duplicate) {
      const previous=duplicate.onSettled;
      duplicate.onSettled=reason=>{previous?.(reason);settle(options,reason);};
      const start=duplicate.onStart;
      duplicate.onStart=()=>{start?.();options.onStart?.();};
      return;
    }
    const job={...options,deadline:now()+(options.maxWait ?? 3400)};
    pending.push(job);
    pending.sort((a,b)=>b.priority-a.priority);
    for (const extra of pending.splice(limit)) settle(extra,'grouped');
    drain();
  }
  function cancel({keepPlayingProtected=false,voicesOnly=false}={}) {
    const remove=job=>!voicesOnly || job.voice;
    const removed=pending.filter(remove);
    pending=pending.filter(job=>!remove(job));
    removed.forEach(job=>settle(job,'cancelled'));
    if (active && remove(active) && !(keepPlayingProtected && active.protected)) complete(active,'cancelled');
  }
  return {enqueue,cancel};
}

export const CANASTRA_AUDIO_WAIT_LIMIT=8000;

export function waitForCanastraAudio(sounds,signal,maxMs=CANASTRA_AUDIO_WAIT_LIMIT) {
  const playing=sounds.filter(audio=>!audio.paused&&!audio.ended);
  if (!playing.length || signal?.aborted) return Promise.resolve(!signal?.aborted);
  return new Promise(resolve=>{
    const listeners=new AbortController();
    const finish=value=>{clearTimeout(timer);listeners.abort();resolve(value);};
    const check=()=>{if (playing.every(audio=>audio.paused||audio.ended||audio.error)) finish(true);};
    const timer=setTimeout(()=>finish(false),maxMs);
    signal?.addEventListener('abort',()=>finish(false),{once:true,signal:listeners.signal});
    for (const audio of playing) {
      for (const event of ['ended','pause','error']) audio.addEventListener(event,check,{signal:listeners.signal});
    }
  });
}

export function createBossReactionPresenter({ document:doc, playSound, cooldownMs=15000, waitForCanastra=()=>Promise.resolve(true),
  now=()=>performance.now(), reducedMotion=()=>false, getAnchors=()=>[],
  getDialogue=()=>doc.getElementById('bossDialogueReactions'), onDialogueShown }) {
  let cinematic=null, lastCueAt=-Infinity, lastRound=-1, lastByCue=new Map(), scope;
  const audio=createBossReactionAudioQueue({playSound,now});
  const notices=new Set();
  let damageSession=new AbortController();
  function clearDamageWait() {
    damageSession.abort();
    damageSession=new AbortController();
  }
  const cancelContext=(options)=>{
    clearDamageWait();
    audio.cancel(options);
    for (const notice of notices) notice.close();
  };
  const cancel=()=>{
    cancelContext();
    cinematic?.close();
  };
  const resetMatch=key=>{
    if (scope===key) return;
    cancel();scope=key;lastCueAt=-Infinity;lastRound=-1;lastByCue=new Map();
  };

  function addNotice(bossId, group, recoil) {
    const [cue]=group;
    const anchors=[...new Set(group.flatMap(getAnchors).filter(Boolean))];
    const node=element(doc,'div','boss-immersion-reaction',cue.text);
    node.dataset.boss=bossId;node.dataset.cue=cue.id;node.dataset.level=cue.level;
    node.dataset.static=String(reducedMotion());
    if (group.length>1) node.textContent=cue.text+' ×'+group.length;
    const hits=[], motions=[];
    const controller=new AbortController();
    const mark=(anchor, kind)=>{
      if (!anchor) return;
      const rect=anchor.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const hit=element(doc,'i','boss-immersion-hit');
      hit.dataset.boss=bossId;hit.dataset.cue=kind;
      if (anchor.dataset.entityId || anchor.dataset.attendant) hit.dataset.entity=anchor.dataset.entityId || anchor.dataset.attendant;
      hit.setAttribute('aria-hidden','true');
      Object.assign(hit.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
      hits.push(hit);doc.body.append(hit);
      if (hit.dataset.entity && kind==='revive') {
        const portrait=anchor.querySelector('.boss-combat-portrait');
        if (portrait?.animate) motions.push(portrait.animate([
          {filter:'grayscale(1) brightness(.58)',transform:'translateY(5%)'},
          {filter:'grayscale(.4) brightness(1.14)',offset:.65},
          {filter:'none',transform:'none'},
        ],{duration:780,easing:'ease-out'}));
      }
      if (kind==='nemesis-repel' || kind==='nemesis-killed') {
        const heavy=kind==='nemesis-killed';
        if (anchor.animate) motions.push(anchor.animate([
          {transform:'none'},{transform:`translateX(${heavy?-5:-2}px) scale(${heavy?1.014:1})`,offset:.22},
          {transform:'translateX(2px)',offset:.55},{transform:'none'},
        ],{duration:heavy?390:300,delay:heavy?480:230,easing:'ease-out'}));
      }
    };
    if (!reducedMotion() && cue.priority>=40) anchors.forEach(anchor=>mark(anchor,cue.id));
    if (!reducedMotion() && recoil) mark(getAnchors({anchor:'portrait'})[0],`nemesis-${cue.id}`);
    const dialogue=getDialogue();
    if (dialogue) {
      dialogue.append(node);
      onDialogueShown?.();
    }
    const notice={close};
    notices.add(notice);
    const timer=setTimeout(close,bossSubtitleDuration(node.textContent));
    function close() {
      controller.abort();clearTimeout(timer);node.remove();hits.forEach(hit=>hit.remove());notices.delete(notice);
      motions.forEach(motion=>motion.cancel());
    }
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)close();},{signal:controller.signal});
    return node;
  }

  function reactions(bossId, cues, { match, round=0, preview=false, mode='both' } = {}) {
    if (!cues.length || cinematic || doc.hidden) return false;
    resetMatch(match);
    if (preview) cancelContext();
    const ordered=[...cues].sort((a,b)=>b.priority-a.priority);
    const consequential=ordered.filter(cue=>cue.level!=='common');
    let selected=consequential;
    if (!selected.length) {
      const [cue]=ordered;
      if (!preview && (now()-lastCueAt<cooldownMs || round===lastRound ||
        round-(lastByCue.get(cue.id) ?? -Infinity)<3)) return false;
      if (!preview) { lastCueAt=now();lastRound=round;lastByCue.set(cue.id,round); }
      selected=[cue];
    }
    const groups=new Map();
    for (const cue of selected) {
      if (!groups.has(cue.id)) groups.set(cue.id,[]);
      groups.get(cue.id).push(cue);
    }
    const recoil=selected.find(cue=>cue.bossRecoil);
    const audible=new Set();
    for (const [id, group] of groups) {
      const [cue]=group;
      if (cue.afterCanastra) {
        const signal=damageSession.signal;
        const present=(soundReady=true)=>{
          if (signal.aborted || doc.hidden || cinematic) return;
          let displayed=false;
          const show=()=>{
            if (displayed || signal.aborted || mode==='sound') return;
            displayed=true;
            addNotice(bossId,group,false);
          };
          if (mode==='visual' || !soundReady) {show();return;}
          audio.enqueue({path:cue.audio,voice:true,priority:cue.priority,group:round,signal,maxWait:1750,
            onStart:show,onSettled:reason=>{if(reason!=='cancelled') show();}});
        };
        if (preview) present();
        else void waitForCanastra(signal).then(present);
        continue;
      }
      const node=mode==='sound'?null:addNotice(bossId,group,id===recoil?.id);
      const path=cue.voice || cue.audio;
      if (mode==='visual' || !path || audible.has(path)) continue;
      audible.add(path);
      audio.enqueue({path,voice:!!cue.voice,priority:cue.priority,common:cue.level==='common',group:round,
        maxWait:node?bossSubtitleDuration(node.textContent)-350:2000});
    }
    return true;
  }

  function showResult(bossId, victory, presentation, { match, onFinish=()=>{}, sound, preview=false, mode='both' } = {}) {
    const scene=scenes[bossId];
    if (!scene || !presentation.portrait || doc.hidden) return false;
    resetMatch(match);
    cancelContext({keepPlayingProtected:true});
    cinematic?.close();
    const isStatic=reducedMotion();
    const stage=element(doc,'aside','boss-immersion-cinematic');
    stage.dataset.boss=bossId;stage.dataset.outcome=victory?'fall':'victory';stage.dataset.static=String(isStatic);
    const ladyFall=victory && bossId==='dimitrescu';
    if (ladyFall) stage.classList.add('boss-immersion-lady-final');
    stage.setAttribute('aria-label',preview?'Prévia da apresentação':presentation.outcome);
    const frame=element(doc,'div','boss-immersion-frame');
    stage.style.setProperty('--scene-impact',scene.impact+'ms');
    const title=element(doc,'strong','boss-immersion-title',victory?presentation.bossName:scene.victory);
    const img=element(doc,'img','boss-immersion-portrait');img.alt='';img.src=presentation.portrait;
    const art=element(doc,'div','boss-immersion-art');art.append(img);
    const effects=element(doc,'div','boss-immersion-motif');effects.setAttribute('aria-hidden','true');
    for (let i=0;i<scene.fragments && !isStatic;i++) {
      const fragment=element(doc,'i','boss-immersion-fragment');
      fragment.style.setProperty('--i',i);effects.append(fragment);
    }
    if (victory && !isStatic) {
      if (ladyFall) {
        for (const part of ['left','right','center']) {
          const layer=img.cloneNode();
          layer.className='boss-immersion-lady-debris';
          layer.dataset.part=part;
          art.append(layer);
        }
        const blood=element(doc,'div','boss-immersion-lady-blood');
        for (let i=0;i<8;i++) {
          const drop=element(doc,'i','boss-immersion-lady-drop');
          drop.style.setProperty('--i',i);
          blood.append(drop);
        }
        effects.append(blood);
      } else if (bossId==='nehelenia') {
        for (let i=0;i<6;i++) {
          const layer=img.cloneNode();
          layer.className='boss-immersion-shard';
          art.append(layer);
        }
      }
      if (bossId==='banker') {
        const contract=element(doc,'div','boss-immersion-contract');
        contract.append(element(doc,'i',''),element(doc,'i',''),element(doc,'b','','FALÊNCIA'));
        effects.append(contract);
      }
      if (bossId==='dominadora') effects.append(element(doc,'i','boss-immersion-chain'),element(doc,'i','boss-immersion-chain'));
    }
    const caption=element(doc,'p','boss-immersion-caption',presentation.speech || presentation.reason);
    const skip=element(doc,'button','boss-immersion-skip','Pular apresentação');skip.type='button';
    art.append(effects);
    frame.append(art,title,caption,skip);stage.append(frame);
    const controller=new AbortController();
    const focused=doc.activeElement;
    const close=()=>{
      controller.abort();clearTimeout(timer);clearTimeout(soundTimer);stage.remove();
      if (cinematic?.close===close) cinematic=null;
      if (doc.activeElement===doc.body && focused?.isConnected && focused!==doc.body) focused.focus({preventScroll:true});
    };
    const finish=()=>{if(controller.signal.aborted)return;close();onFinish();};
    const timer=setTimeout(finish,isStatic?Math.min(3500,bossSubtitleDuration(caption.textContent)):2900);
    const soundTimer=setTimeout(()=>{
      if (mode!=='visual' && (sound || victory)) audio.enqueue({path:sound || bossDeathSound(bossId),
        signal:controller.signal,priority:200,maxWait:350});
    },mode==='sound'||isStatic?0:victory?scene.impact:430);
    cinematic={close,finish};
    skip.addEventListener('click',finish,{signal:controller.signal});
    img.addEventListener('error',()=>stage.classList.add('boss-immersion-no-art'),{once:true,signal:controller.signal});
    doc.addEventListener('keydown',event=>{
      if (event.key==='Escape') {event.preventDefault();finish();}
    },{signal:controller.signal});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)finish();},{signal:controller.signal});
    if (mode!=='sound') {
      doc.body.append(stage);
      skip.focus({preventScroll:true});
    }
    return true;
  }
  return {
    resetMatch, cancel, reactions, showResult,
    clearBattleAudio:()=>{clearDamageWait();audio.cancel({keepPlayingProtected:true});},
    interruptDamage:clearDamageWait,
    disconnect:()=>{cinematic?.finish();cancelContext();},
    cancelAudio:options=>audio.cancel(options),
    legacySound:(path,options)=>audio.enqueue({path,priority:120,protected:true,maxWait:3100,...options}),
    reaction:(bossId,cue,options)=>cue ? reactions(bossId,[cue],options) : false,
    specialDefeat(bossId, reason){return IMMERSION_SPECIAL_DEFEATS[bossId]===reason;},
  };
}
