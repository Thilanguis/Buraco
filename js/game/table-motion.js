// Presentation only. Retain IDs from the public table, never hands or a game snapshot.
import { cardFrontHTML, suitClass, deckFaceClass } from './card-face.js';
import { normalizePlayedMeld, classifyMeldForUi } from './played-meld.js';

const ranks = ['simple', 'suja', 'limpa', 'real', 'asas'];
const colors = { suja:'#ff7087', limpa:'#61ffc7', real:'#ffda76', asas:'#dbabff' };
const active = new Set();
const byId = id => document.getElementById(id);
const rowFor = key => document.querySelector('.meld-line[data-meld-key="' + key + '"] .meld-line-cards');
const enabled = () => !document.hidden && !document.body.classList.contains('game-performance-lite') &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches && !!Element.prototype.animate;
const center = r => [r.left + r.width/2, r.top + r.height/2];
const px = n => n+'px';
const move = (x,y) => px(x)+' '+px(y);
const ease = 'cubic-bezier(.2,.75,.25,1)';

function animate(node, frames, duration, delay=0, remove=false, easing=ease) {
  if (!node) return;
  const animation = node.animate(frames,{duration, delay, easing, fill:'backwards'});
  active.add(animation);
  const dispose = () => {
    active.delete(animation);
    if (remove) node.remove();
  };
  animation.finished.then(dispose,dispose);
  return animation;
}

// Fixed overlays avoid layout shifts, clipping inside scrollers and changes to
// the meld's last-child selectors. Never duplicate IDs or event handlers.
function layer(name, rect, text) {
  const node = document.createElement('div');
  node.className = 'table-fx '+name;
  node.setAttribute('aria-hidden','true');
  if (rect) Object.assign(node.style, {
    left:px(rect.left), top:px(rect.top), width:px(rect.width), height:px(rect.height)
  });
  if (text) node.textContent = text;
  document.body.append(node);
  return node;
}

function face(card, rect) {
  const node = layer('fx-card carta mini '+suitClass(card)+' '+deckFaceClass(card),rect);
  node.innerHTML = cardFrontHTML(card);
  return node;
}

function flash(rect, color, delay=0, duration=590) {
  if (!rect?.width || !rect.height) return;
  const frame = layer('fx-flash',rect);
  frame.style.color = color;
  animate(frame,[{opacity:0,scale:'.98'},{opacity:1,scale:'1',offset:.28},{opacity:0,scale:'1.025'}],duration,delay,true);
}

function shade(duration) {
  animate(layer('fx-shade'),[{opacity:0},{opacity:1,offset:.25},{opacity:.9,offset:.64},{opacity:0}],duration,0,true);
}

function wave(rect, color, delay) {
  const sweep = layer('fx-wave',rect);
  const band = document.createElement('i');
  sweep.append(band);
  sweep.style.color = color;
  animate(band,[{translate:'-100%'},{translate:'300%'}],700,delay);
  animate(sweep,[{opacity:0},{opacity:1,offset:.18},{opacity:0}],700,delay,true);
}

function trace(rect,delay) {
  const border = layer('fx-trace',rect);
  for (let i=0;i<4;i++) {
    const line = document.createElement('i');
    border.append(line);
    animate(line,[{scale:i%2?'1 0':'0 1'},{scale:'1 1'}],250,delay+(i%2)*220);
  }
  animate(border,[{opacity:1},{opacity:1,offset:.68},{opacity:0}],940,delay,true);
}

// Keep the destination reserved even if a snapshot rebuilds the meld.
const folds = new Map();
export const isFolding = key => folds.has(key);
function maskStack(key) {
  rowFor(key)?.closest('.compact-asas')?.classList.add('fx-folding');
}
function revealStack(key, glide=false) {
  folds.delete(key);
  const stack = rowFor(key)?.closest('.compact-asas');
  if (!stack) return;
  // Measure both layouts once. Only translate neighbors that actually moved.
  const peers = glide && enabled()
    ? [...stack.parentElement.children].filter(node=>node!==stack && node.matches('.meld-line:not(.fx-folding)'))
    : [];
  const before = peers.map(node=>node.getBoundingClientRect());
  stack.classList.remove('fx-folding');
  const after = peers.map(node=>node.getBoundingClientRect());
  peers.forEach((node,i)=>{
    const dx = before[i].left-after[i].left, dy = before[i].top-after[i].top;
    if (Math.abs(dx)+Math.abs(dy)<1) return;
    animate(node,[{translate:move(dx,dy)},{translate:'0 0'}],560,0,false,'cubic-bezier(.32,0,.22,1)');
  });
}

function acePair(key, cards, row, delay, spreadRects) {
  const top = row.querySelector('.asas-top');
  if (!top) return;
  maskStack(key);
  const r = top.getBoundingClientRect();
  const last = cards.length-1;
  // Fold inside our reserved slot, never over the adjoining meld.
  const bounds = row.closest('.compact-asas').getBoundingClientRect();
  const start = r.left;
  const step = Math.max(0,Math.min(r.width*.32,(bounds.right-start-r.width)/last));
  const duration = 1750;
  cards.forEach((card,i)=>{
    const piece = face(card,r);
    piece.classList.add('fx-fold');
    if (i===0 || i===last) piece.classList.add('fx-ace');
    const fan = move(start+i*step-r.left,-8);
    const source = spreadRects?.[i];
    const open = source ? move(source.left-r.left,source.top-r.top) : '0 0';
    // Each physical card slides home in order. The closing ace covers the
    // preceding cards only after their exposed corners have disappeared.
    const arrive = .68 + .26*i/last;
    const flight = animate(piece,[
      {opacity:source?1:0,translate:open},
      {opacity:1,translate:fan,offset:.26},
      {opacity:1,translate:fan,offset:.48+.14*i/last},
      {opacity:1,translate:'0 0',offset:arrive},
      {opacity:i===last?1:0,translate:'0 0'}
    ],duration,delay,true,'cubic-bezier(.35,0,.4,1)');
    if (i===last) {
      folds.set(key,flight);
      const release = () => { if (folds.get(key)===flight) revealStack(key,flight.playState==='finished'); };
      flight.finished.then(release,release);
    }
  });
  flash(r,colors.asas,delay+duration,720);
}

const memoryDuration = 1250;
function memory(card,slot,origin,delay) {
  const r = slot.getBoundingClientRect();
  const [x,y] = center(r);
  const [sx,sy] = center(origin);
  const ray = layer('fx-memory');
  Object.assign(ray.style,{left:px(sx),top:px(sy),width:px(Math.hypot(x-sx,y-sy)),rotate:Math.atan2(y-sy,x-sx)+'rad'});
  animate(ray,[{scale:'0 1',opacity:0},{scale:'1 1',opacity:1,offset:.52},{scale:'1 1',opacity:0}],730,delay,true);
  const tag = layer('fx-memory-tag',null,'Carta roubada ' + (card.joker?'Joker':card.rank+card.suit));
  tag.style.left = px(Math.max(85,Math.min(innerWidth-85,x)));
  tag.style.top = px(r.top>55?r.top-48:r.bottom+5);
  animate(tag,[{opacity:0},{opacity:1,offset:.17},{opacity:1,offset:.84},{opacity:0}],memoryDuration,delay,true,'linear');
  const lifted = face(card,r);
  animate(lifted,[{opacity:0},{opacity:1,translate:'0 -12px',offset:.35},
    {opacity:1,translate:'0 -12px',offset:.72},{opacity:0,translate:'0 0'}],memoryDuration,delay,true,'ease-in-out');
  animate(lifted.querySelector('.dom-kiss'),[{scale:'1'},{scale:'1.85'},{scale:'1'}],820,delay+170);
}

function celebrate(key,cards,previous,kind,stolen,anchor,delay,spreadRects) {
  const row = rowFor(key);
  const rect = row?.getBoundingClientRect();
  if (!rect?.width || rect.bottom < 0 || rect.top > innerHeight) return;
  const closing = row.querySelector('.canastra-fechada');
  if (stolen && (kind==='real' || kind==='asas')) {
    const slot = kind==='asas' ? row.querySelector('.asas-top') : row.children[cards.indexOf(stolen)];
    const origin = anchor(0);
    if (origin && slot) {
      memory(stolen,slot,origin,delay);
      delay += memoryDuration;
    }
  }
  if (closing && !spreadRects) animate(closing,[{opacity:0,translate:'0 -9px'},{opacity:1,translate:'0 2px',offset:.78},{translate:'0 0'}],300,delay+135);
  if (kind==='asas') acePair(key,cards,row,delay,spreadRects);
  else if (kind==='real') trace(rect,delay);
  else {
    if (previous==='suja') flash(rect,colors.suja,delay,325);
    wave(rect,colors[kind],delay);
    flash(rect,colors[kind],delay+150);
  }
}

// Build the actual final layout with invisible slots. Let flexbox handle
// overlaps, wrapping and the horizontal closing card before measuring it.
const reservations = new Map();
function releaseSlot(key) {
  const slot = reservations.get(key);
  if (!slot) return;
  clearTimeout(slot.timer);
  if (slot.preview.isConnected) slot.preview.replaceWith(slot.row);
  reservations.delete(key);
}

export function friendReceipt(friend, hand, label, stolen, count) {
  if (!friend || document.hidden) return;
  const side = friend.seat === 'right' ? 'right' : 'left';
  document.querySelector('.fx-receipt-'+side)?.remove();
  const node = layer('fx-receipt fx-receipt-'+side, null, friend.name+' +'+count+' · '+label);
  node.classList.toggle('is-stolen',stolen);
  const inset = side === 'left' ? hand.left+hand.width : innerWidth-hand.left;
  node.style[side] = px(Math.max(4,Math.min(innerWidth*.12,inset+6)));
  node.style.top = px(Math.max(6,Math.min(innerHeight-38,hand.top+hand.height/2-15)));
  animate(node,[{opacity:0,translate:enabled()?move(side==='left'?-8:8,0):'0 0'},
    {opacity:1,translate:'0 0',offset:.12},{opacity:1,offset:.82},{opacity:0}],1800,0,true);
}

export function openSlot(key, existing, incoming, duration, freshAction=false) {
  if (!existing?.length || !incoming?.length || !enabled()) return;
  releaseSlot(key);
  const row = rowFor(key);
  if (!row) return;
  // A BOT host may already have the incoming cards in its in-memory meld.
  const added = new Set(incoming.map(c=>c.id));
  const base = existing.filter(c=>c && !added.has(c.id));
  if (!base.length || added.size!==incoming.length) return;
  const ordered = base.concat(incoming).map(c=>({...c}));
  normalizePlayedMeld(ordered);
  const kind = classifyMeldForUi(ordered).kind;
  const closed = kind!=='simple' && kind!=='asas';
  const prior = new Map();
  for (const node of row.querySelectorAll('[data-card-index]')) {
    const id = node.dataset.motionId ?? base[node.dataset.cardIndex]?.id;
    prior.set(String(id),{node,rect:node.getBoundingClientRect()});
  }
  // An accepted extension may already be visible when a BOT or snapshot
  // replays the event. Never replace a complete row with empty flight slots.
  if (freshAction) {
    // A new remote action can arrive after the host refreshed the Pix score.
    // Reserve its destinations even if the cards already reached the DOM.
    for (const card of incoming) prior.delete(String(card.id));
  } else if (incoming.every(c=>prior.has(String(c.id)))) return incoming.map(()=>null);
  const preview = row.cloneNode(false);
  preview.classList.add('fx-reserved');
  const slots = ordered.map((card,i)=>{
    const old = prior.get(String(card.id));
    const slot = old ? old.node.cloneNode(true) : document.createElement('div');
    if (!old) {
      slot.className='carta mini '+suitClass(card)+' '+deckFaceClass(card);
      slot.style.visibility='hidden';
    }
    slot.dataset.cardIndex = i;
    slot.dataset.motionId = card.id;
    slot.classList.toggle('canastra-fechada',closed && i===ordered.length-1);
    preview.append(slot);
    return {card,old,slot};
  });
  row.replaceWith(preview);
  const reservation = {preview,row,timer:setTimeout(()=>releaseSlot(key),duration+4000)};
  reservations.set(key,reservation);
  const rects = slots.map(({slot})=>slot.getBoundingClientRect());
  reservation.rects=rects;
  const targets = new Map();
  const width = rects[0].width, height = rects[0].height;
  if (!width || !height) { releaseSlot(key); return; }
  for (const [i,{card,old,slot}] of slots.entries()) {
    const r=rects[i];
    const [x,y]=center(r);
    const turned = slot.classList.contains('canastra-fechada');
    if (old) {
      const [ox,oy]=center(old.rect);
      const rotation = (Number(old.node.classList.contains('canastra-fechada'))-Number(turned))*90;
      if (ox!==x || oy!==y || rotation) {
        animate(slot,[{translate:move(ox-x,oy-y),rotate:rotation+'deg'},{translate:'0 0',rotate:'0deg'}],
          duration*.52,duration*.12);
      }
    } else {
      targets.set(card.id,{
        // The flying element rotates about its top-left corner.
        left:turned ? r.right : x-width/2,top:turned ? r.top : y-height/2,
        width,height,flightFace:'mini',turned,
        land() {
          if (!slot.isConnected) return;
          slot.innerHTML=cardFrontHTML(card);
          slot.style.visibility='';
        }
      });
    }
  }
  return incoming.map(c=>targets.get(c.id));
}

let previous, finale, pending, counting;
const travelled = new Set();

export function resetTableMotion() {
  for (const key of folds.keys()) revealStack(key);
  for (const key of reservations.keys()) releaseSlot(key);
  previous = finale = null;
  pending?.cancel();
  counting?.();
  travelled.clear();
  for (const a of active) a.cancel();
  active.clear();
}

export function markFlight(card,fly,last=false) {
  if (!card?.id || !enabled()) return;
  travelled.add(card.id);
  if (last) {
    shade(1190);
    animate(fly,[{boxShadow:'0 0 0 transparent'},{boxShadow:'0 0 22px #ffdc7a',offset:.42},{boxShadow:'0 0 6px #ffdc7a'}],900);
  }
}

function lastFlight(card,target,origin) {
  const destination = target.getBoundingClientRect();
  if (!card || !destination || !origin || !destination.width || !origin.width || travelled.has(card.id)) return 0;
  const [sx,sy] = center(origin), [x,y] = center(destination);
  const flying = face(card,destination);
  if (target.id==='discardFace') flying.classList.replace('mini','discard-face');
  if (!target.classList.contains('canastra-fechada')) animate(target,[{opacity:0},{opacity:0}],760);
  shade(980);
  animate(flying,[{translate:move(sx-x,sy-y),rotate:'-7deg'},{translate:move((sx-x)*.56,(sy-y)*.56-28),rotate:'3deg',offset:.45},
    {translate:'0 0',rotate:'0deg'}],780,0,true);
  flash(destination,colors.real,630,950);
  return 780;
}

export function syncTableMotion(game,kinds,anchor) {
  const scope = game.mode+':'+(game.friendGameId || game.matchStartedAt);
  if (previous?.scope!==scope || game.lastAction?.type==='undoMove' || (previous?.finished && !game.finished)) resetTableMotion();
  for (const key of folds.keys()) maskStack(key);
  const old = previous;
  const discard = game.discard?.at(-1);
  const melds = new Map();
  const ids = new Set();
  const changed = [];
  for (const team of game.teams) {
    team.melds?.forEach((cards,i)=>{
      if (!Array.isArray(cards)) return;
      const key = team.id+':'+i;
      const kind = kinds.get(key);
      const before = old?.melds.get(key);
      const added = [];
      for (const c of cards) {
        if (!c) continue;
        ids.add(c.id);
        if (old && !old.ids.has(c.id)) added.push(c);
      }
      melds.set(key,{kind});
      if (added.length || (before && before.kind!==kind)) changed.push({key,cards,added,kind,before});
    });
  }
  previous = {scope,ids,melds,discard:discard?.id,player:game.currentPlayer,finished:!!game.finished};
  if (!old || old.finished || !enabled() || game.surrender?.active) {
    travelled.clear();
    return;
  }
  const ending = game.finished;
  let delay = 0;
  if (ending && game.winnerTeamId!=null && !game.boss) {
    const last = changed.at(-1);
    const dropped = discard && old.discard!==discard.id;
    const card = dropped ? discard : last?.added.at(-1);
    const row = last && rowFor(last.key);
    const target = dropped ? byId('discardFace') : row?.querySelector('.asas-top') || row?.children[last?.cards.indexOf(card)];
    if (card && target) {
      delay = lastFlight(card,target,anchor(old.player));
      if (!delay) flash(target.getBoundingClientRect(),colors.real,0,1020);
    }
  }
  for (const {key,cards,added,kind,before} of changed) {
    if (game.boss && ending) break; // The confirmed boss pipeline owns the terminal scene.
    const reserved = reservations.get(key);
    releaseSlot(key);
    const evolution = ranks.indexOf(kind)>ranks.indexOf(before?.kind || 'simple');
    const row = rowFor(key);
    if (!row) continue;
    if (!reserved && before && added.length && kind!=='asas') {
      for (const card of added.slice(0,4)) {
        const index = cards.indexOf(card);
        const slot = row.children[index];
        if (!slot) continue;
        animate(slot,[{translate:'0 -6px'},{translate:'0 2px',offset:.72},{translate:'0 0'}],255,delay);
      }
    }
    if (evolution) {
      const stolen = game.mode==='1x1_dominacao' && added.find(c=>c.domStolen);
      celebrate(key,cards,before?.kind,kind,stolen,anchor,delay,reserved?.rects);
      if (ending) delay += (kind==='asas'?1820:720)+(stolen?memoryDuration:0);
    }
  }
  if (ending) for (const key of reservations.keys()) releaseSlot(key);
  if (ending && !game.boss) finale = {delay, melds,domination:game.mode==='1x1_dominacao'};
  travelled.clear();
}

export function finalStrikeMotion(target) {
  if (!enabled()) return;
  shade(480);
  flash(target.getBoundingClientRect(),colors.real,40,450);
}

function batida(score,delay) {
  const ribbon=layer('fx-batida');
  const name=document.createElement('small');
  name.textContent=score.players.map(p=>p.name).join(' e ') || score.team.name;
  const title=document.createElement('strong');
  title.textContent='BATIDA';
  const bonus=document.createElement('span');
  bonus.textContent='+'+score.bonusBatida+' pts';
  ribbon.append(name,title,bonus);
  const panel=byId('teamPanel'+(score.team.id+1))?.getBoundingClientRect();
  const y = Math.min(innerHeight-68,Math.max(innerHeight*.52,(panel?.bottom || 0)+78));
  ribbon.style.top=px(y);
  animate(ribbon,[{opacity:0,scale:'.76',translate:'0 14px'},
    {opacity:1,scale:'1.05',translate:'0 0',offset:.18},
    {opacity:1,scale:'1',offset:.32},{opacity:1,scale:'1',offset:.78},
    {opacity:0,scale:'1.04',translate:'0 -14px'}],1770,delay,true,'linear');
  animate(bonus,[{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],380,delay+260);
  if (panel) {
    const ring=layer('fx-batida-ring',panel);
    animate(ring,[{opacity:0,scale:'.94'},{opacity:1,scale:'1',offset:.22},
      {opacity:.85,scale:'1',offset:.62},{opacity:0,scale:'1.03'}],1410,delay,true,'ease-out');
  }
}

// Follow the same winner as renderScores. In Pix matches settlement may
// reverse the board lead or finish in a tie.
export function presentLastMoment(scores, betting, winner, scoreMeld, show) {
  if (!finale || !enabled()) return false;
  const {delay,melds,domination} = finale;
  finale = null;
  if (winner==null) { show(true); return true; }
  const [first,second] = [...scores].sort((a,b)=>b.score-a.score);
  const team = betting ? (first.score===second?.score ? null : first.team) : scores.find(s=>s.team.id===winner)?.team;
  const panel = team && byId('teamPanel'+(team.id+1));
  const stages = [];
  if (panel) {
    for (const [i,cards] of (team.melds || []).entries()) {
      const key = team.id+':'+i;
      const kind = melds.get(key)?.kind;
      const rect = colors[kind] && rowFor(key)?.getBoundingClientRect();
      if (rect?.width && rect.bottom>0 && rect.top<innerHeight) stages.push({kind,rect,cards});
    }
  }
  stages.sort((a,b)=>ranks.indexOf(a.kind)-ranks.indexOf(b.kind));
  const landing=Math.min(2900,delay);
  const striker=scores.find(s=>s.team.id===winner && s.bonusBatida);
  if (striker) batida(striker,landing);
  const start=landing+810;
  const interval = Math.min(420,1850/Math.max(1,stages.length));
  if (panel) {
    wave(panel.getBoundingClientRect(),colors.real,start+125);
    for (const [i,{kind,rect,cards}] of stages.entries()) {
      const time = start+120+interval*i;
      flash(rect,colors[kind],time,1170);
      const points = scoreMeld({melds:[cards]}).total;
      const label = layer('fx-points',null,'+'+points.toLocaleString('pt-BR'));
      label.style.left = px(center(rect)[0]);
      label.style.top = px(Math.max(rect.top+12,24));
      label.style.color = colors[kind];
      animate(label,[{opacity:0,scale:'.7'},{opacity:1,scale:'1.08',offset:.12},{scale:'1',offset:.22},
        {opacity:1,offset:.8},{opacity:0,translate:'0 -15px'}],1480,time,true,'linear');
    }
    const badge = (domination && byId('statusDom'+(team.id+1))) || panel.querySelector('.title-score-cluster') || panel;
    flash(badge.getBoundingClientRect(),colors.real,start+620+interval*stages.length,1010);
  }
  const clear = () => {
    clearTimeout(timer);
    document.removeEventListener('click',skip,true);
    pending=null;
  };
  const reveal = () => { clear(); show(true); };
  function skip(event) {
    event.preventDefault();
    event.stopPropagation();
    clear();
    for (const a of active) a.cancel();
    show(false);
  }
  const timer = setTimeout(reveal,start+1700+interval*stages.length);
  pending = {cancel:clear};
  document.addEventListener('click',skip,true);
  return true;
}

// The same increments drive the current line and the running total. Restore
// the original text nodes verbatim on skip, redraw, rematch or completion.
const formatPoints = new Intl.NumberFormat('pt-BR');
const beats = [0, 1010, 2120, 2820, 3630];
const revealAt = 4540;
export function countScores(board,scores,play) {
  const resume = counting?.started;
  counting?.();
  if ((!play && resume==null) || !enabled()) return;
  const section = byId('scoreSection');
  const entries = [...board.querySelectorAll('.score-team')].map((team,i)=>{
    const s = scores[i];
    const total = team.querySelector('.total span:last-child');
    const steps = [s.meldPoints,s.total-s.meldPoints,s.bonusBatida,-s.handPenalty,-s.penaltyMorto];
    const rows = [...team.querySelectorAll('.score-details .score-row')].map((node,index)=>{
      const output=node.querySelector('strong') || node.lastElementChild;
      return {node,output,final:output.textContent,delta:steps[index]};
    });
    return {total,final:total.textContent,rows};
  });
  const reveals = [...section.querySelectorAll('.score-payment,.dom-recap,.dom-verdict,.score-tie')];
  let nextFrame, lastBeat=-1, lastTick=-100;
  const started = resume ?? performance.now();
  function finish() {
    cancelAnimationFrame(nextFrame);
    section.removeEventListener('click',finish,true);
    for (const entry of entries) {
      entry.total.textContent = entry.final;
      entry.total.classList.remove('fx-consolidated');
      for (const {node,output,final} of entry.rows) {
        node.classList.remove('fx-unscored','fx-tally');
        output.textContent=final;
      }
    }
    reveals.forEach(node=>node.classList.remove('fx-unscored'));
    counting=null;
  }
  function tick(now) {
    const elapsed = Math.max(0,now-started);
    if (elapsed>=revealAt || !board.isConnected || document.hidden) return finish();
    nextFrame=requestAnimationFrame(tick);
    if (elapsed-lastTick<32) return;
    lastTick=elapsed;
    const beat = beats.findLastIndex(at=>elapsed>=at);
    const duration = (beats[beat+1] ?? revealAt)-beats[beat]-160;
    const t=Math.min(1,(elapsed-beats[beat])/duration);
    for (const {total,rows} of entries) {
      if (beat!==lastBeat) {
        rows.forEach(({node,output,final},i)=>{
          node.classList.toggle('fx-unscored',i>beat);
          node.classList.toggle('fx-tally',i===beat);
          if (i<beat && output.textContent!==final) output.textContent=final;
        });
      }
      const {delta,output,final}=rows[beat];
      const current=Math.trunc(delta*t);
      const amount=rows.slice(0,beat).reduce((sum,row)=>sum+row.delta,0)+current;
      const label=final.replace(/[\d.]+(?= pts)/,formatPoints.format(Math.abs(current)));
      if (output.textContent!==label) output.textContent=label;
      const text=formatPoints.format(amount)+' pts';
      if (total.textContent!==text) total.textContent=text;
      if (beat===beats.length-1 && t===1) total.classList.add('fx-consolidated');
    }
    lastBeat=beat;
  }
  counting=finish;
  counting.started=started;
  reveals.forEach(node=>node.classList.add('fx-unscored'));
  section.addEventListener('click',finish,true);
  tick(performance.now());
}

// Measure surviving cards only on a change of order. New cards stay in their
// final slots so incoming flights can target them before the next paint.
const handSlides = new WeakMap();
export function prepareHandSlide(existing,desired) {
  if (!existing.size || !enabled() || Math.max(existing.size,desired.length)>18) return;
  const nodes = desired.map(n=>existing.get(n.dataset.cardId)).filter(Boolean);
  const before = nodes.map(n=>n.getBoundingClientRect());
  return () => {
    nodes.forEach(n=>handSlides.get(n)?.cancel());
    const after = nodes.map(n=>n.getBoundingClientRect());
    nodes.forEach((node,i)=>{
      const dx = before[i].left-after[i].left, dy = before[i].top-after[i].top;
      if (!before[i].width || !after[i].width || Math.abs(dx)+Math.abs(dy)<2) return;
      handSlides.set(node,animate(node,[{translate:move(dx,dy)},{translate:'0 0'}],210));
    });
  };
}

export function passTurn(chip,game) {
  const id=game.matchStartedAt+':'+game.currentPlayer;
  const last=chip.dataset.turnSeat;
  chip.dataset.turnSeat=id;
  if (!last || last===id || game.finished || game.lastAction?.type==='undoMove' ||
      !last.startsWith(game.matchStartedAt+':') || !enabled()) return;
  const gleam=document.createElement('i');
  gleam.className='turn-gleam';
  gleam.setAttribute('aria-hidden','true');
  chip.append(gleam);
  animate(gleam,[{translate:'-110% 0'},{translate:'340% 0'}],540,0,true,'ease-in-out');
  chip.classList.remove('turn-refill');
  requestAnimationFrame(()=> {
    if (chip.dataset.turnSeat===id) chip.classList.add('turn-refill');
  });
}

export function awardPoints(panel,score,diff,serial) {
  if (!enabled()) return;
  const pr=panel.getBoundingClientRect(),sr=score.getBoundingClientRect();
  if (!pr.width || !sr.width) return;
  const x=pr.left+pr.width/2, y=pr.top+pr.height/2;
  const target=move(sr.left+sr.width/2-x,sr.top+sr.height/2-y);
  const fly=layer('floating-score',null,'+'+diff);
  Object.assign(fly.style,{left:px(x),top:px(y),transform:'translate(-50%,-50%)'});
  const flight=animate(fly,[
    {opacity:0,translate:'0 6px'}, {opacity:1,translate:'0 0',offset:.14},
    {opacity:1,translate:'0 -9px',offset:.4,easing:'cubic-bezier(.45,0,.68,.5)'},
    {opacity:.85,translate:target,scale:'.52',offset:.95},
    {opacity:0,translate:target,scale:'.5'}
  ],950,0,true,'linear');
  flight.finished.then(()=>{
    if (score.isConnected && score._scoreAnimationId===serial && enabled())
      animate(score,[{textShadow:'0 0 12px #fff4a2, 0 0 6px #ffb338'},{textShadow:'none'}],410);
  },()=>{});
}
