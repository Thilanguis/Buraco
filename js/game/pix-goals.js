import { bankruptcyCents, bankruptcyLimit, controlProgress } from './domination-moments.js';

export function calculatePix(classifyMeldForUi, myScore, opScore, myMelds, oppMelds, myTookMorto, oppTookMorto, myProjected, oppProjected, game, boardLead, side) {
  let asasCount = 0;
  let totalCanastras = 0;
  myMelds.forEach((m) => {
    const kind = classifyMeldForUi(m).kind;
    if (kind === 'asas') asasCount++;
    if (kind !== 'simple') totalCanastras++;
  });

  const diff = Math.max(0, myScore - opScore);
  let total = 0;
  const oppCanastras = oppMelds.filter((m) => classifyMeldForUi(m).kind !== 'simple').length;

  let b = {
    base: 0,
    bankruptcy: 0,
    diff: 0,
    asas: 0,
    negative: 0,
    countAsas: asasCount,
    totalCanastras: totalCanastras,
    canastraQuantityBonus: 0,
    hasHumilhacao: false,
    humilhacaoSuprema: 0,
    oppCanastras: oppCanastras,
    virgemDeMorto: false,
    valorVirgem: 0,
    oppProjected: oppProjected,
    myTookMorto: myTookMorto,
    soberaniaMortosBonus: myTookMorto === 2 ? 12.0 : 0,
  };

  b.canastraQuantityBonus = rainBonus(totalCanastras);
  const stats = game?.domRecap || game?.tableMoments;
  const eligible = game?.isBetting && !game.boss?.id && (side===0 || side===1);
  b.lead = Math.max(0,boardLead || 0);
  b.bestGain = eligible ? Math.max(0,stats?.pixBest?.[side] || 0,
    stats?.bestTurn?.side===side ? stats.bestTurn.gain : 0,
    stats?.openTurn?.side===side ? stats.openTurn.gain : 0) : 0;
  b.legendary = b.bestGain>=1500 ? 5 : 0;
  b.perfectCount = eligible && side===1 && game.mode==='1x1_dominacao' ? stats?.perfect || 0 : 0;
  b.perfect = b.perfectCount * 2;
  if (myScore > opScore) total += b.legendary + b.perfect;

  const domination = game?.mode === '1x1_dominacao';
  b.absolute = 0;
  b.crowns = domination && game.isBetting && !game.boss?.id && myScore>opScore
    ? controlProgress(b.lead,game).level : 0;
  b.crownBonus = b.crowns * 0.50;
  if (myScore > opScore) {
    b.bankruptcy = bankruptcyCents(game, boardLead) / 100;
    total += b.bankruptcy;
    total += 15.0;
    b.base = 15.0;
    b.diff = diff / 100;
    total += b.diff + b.crownBonus;

    // 🛑 PROJEÇÃO REAL: Oponente negativo paga R$ 0,05 por cada ponto abaixo de zero
    if (oppProjected < 0) {
      const negativePoints = Math.abs(oppProjected);
      const negativePenalty = (negativePoints * 5) / 100;
      total += negativePenalty;
      b.negative = negativePenalty;
    }

    if (oppCanastras === 0) {
      b.hasHumilhacao = true;
      b.humilhacaoSuprema = domination ? 8 : 10;
      total += b.humilhacaoSuprema;
    }

    if (!oppTookMorto) {
      b.virgemDeMorto = true;
      b.valorVirgem = domination ? 5 : 8;
      total += b.valorVirgem;
    }
    if (domination && b.hasHumilhacao && b.virgemDeMorto && b.negative > 0) {
      b.absolute = 5;
      total += b.absolute;
    }
  }


  b.asas = asasRewards[Math.min(asasCount, 4)] || 0;
  total += b.asas;
  total += b.canastraQuantityBonus;
  total += b.soberaniaMortosBonus; // Injeta os 12 reais caso complete a Soberania dos Mortos

  // Keep earned tiers for the event log, but only the final winner can receive Pix.
  if (game?.finished && myScore <= opScore) total = 0;
  return { total:Math.round(total*100)/100, diff, b };
}

const asasRewards = [0, 3, 7, 12, 27];
function rainBonus(count) {
  if (count < 4) return 0;
  return count >= 7 ? 14 + (count-7)*5 : [2,5,9][count-4];
}

const cents = value => Math.round(100 * value);
const format = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'});
const money = value => format.format(value / 100);
const name = (game, id) => game.teams[id].name || 'Equipe ' + (id + 1);

// Store only amounts and milestones, never copies of hands or snapshots.
export function pixFrame(game, scores, classify) {
  const values = scores.map(s => game.finished ? s.score : s.total);
  const leader = values[0] === values[1] ? -1 : Number(values[1] > values[0]);
  const sides = scores.map((s,i) => {
    const j = 1-i;
    const {total,b} = calculatePix(classify, values[i], values[j], s.team.melds, scores[j].team.melds,
      game.deadChunksTaken?.[i] ?? 0, !!game.deadChunksTaken?.[j], s.score, scores[j].score, game, s.total - scores[j].total,i);
    return { lead:b.lead, gain:b.bestGain, n:b.totalCanastras, a:b.countAsas, m:b.myTookMorto, rain:cents(b.canastraQuantityBonus),
      ace:cents(b.asas), dead:cents(b.soberaniaMortosBonus), negative:cents(b.negative),
      crowns:b.crowns, crownBonus:cents(b.crownBonus), absolute:cents(b.absolute), bare:cents(b.humilhacaoSuprema), virgin:cents(b.valorVirgem), base:cents(b.base),
      legendary:cents(b.legendary), perfect:cents(b.perfect),
      bankruptcy:cents(b.bankruptcy), amount:leader === i ? cents(total) : 0 };
  });
  return { sides, leader, value:sides[0].amount - sides[1].amount };
}

const rarities = ['Comum','Rara','Épica','Lendária'];
export function pixTier(kind,count=0) {
  if (kind==='ace') return Math.min(3,Math.max(1,count-1));
  if (kind==='rain') return count>=7 ? 2 : 0;
  if (kind==='crowns') return count>0 ? 1 : 0;
  if (kind==='dead' || kind==='perfect') return 2;
  if (['bank','legend','absolute'].includes(kind)) return 3;
  return 0;
}

export function recordPix(game, before, scores, classify) {
  if (game.finished && before.finished && before.pixGoals) { game.pixGoals = before.pixGoals; return; }
  if (!game.isBetting || game.boss?.id || game.lastAction?.type === 'undoMove') return;
  const next = pixFrame(game, scores(game), classify);
  const turn = before.turnNumber ?? game.turnNumber ?? 0;
  const prev = before.pixGoals;
  const prior = prev?.frame || pixFrame(before, scores(before), classify);
  const events = [];
  const points = prev?.points?.slice() || [[turn,prior.value]];
  const history = prev?.history?.slice() || [];
  const low = prev?.low?.slice() || [Math.min(0,prior.value), Math.min(0,-prior.value)];
  const recovery = prev?.recovery?.slice() || [0,0];
  const peak = prev?.peak?.slice() || [Math.max(0,prior.value), Math.max(0,-prior.value)];
  const seen = {...prev?.seen};
  for (const i of [0,1]) {
    const old = prior.sides[i], now = next.sides[i], rival = next.sides[1-i];
    const value = i ? -next.value : next.value;
    peak[i] = Math.max(peak[i],value);
    low[i] = Math.min(low[i],value);
    recovery[i] = Math.max(recovery[i], Math.min(0,value)-low[i]);
    if (value >= 0) low[i] = 0;
    function add(label, delta, tier=0, key='') {
      const item = {turn,side:i,label,delta,tier};
      history.push(item);
      if (!game.finished && (!key || !seen[key])) events.push(item);
      if (key) seen[key] = true;
    }
    if (now.bankruptcy && !old.bankruptcy) add('Falência Absoluta',now.bankruptcy,pixTier('bank'),i+'falencia');
    if (old.bankruptcy && !now.bankruptcy) add('Falência desfeita',-old.bankruptcy);
    if (now.perfect > (old.perfect || 0)) add('Roubo Perfeito',now.perfect-(old.perfect || 0),pixTier('perfect'),i+'perfect'+now.perfect);
    if (now.legendary && !old.legendary) add('Turno Lendário',now.legendary,pixTier('legend'),i+'legend');
    if (old.legendary && !now.legendary) add('Turno abaixo de 1.500 pts',-old.legendary);
    if (now.ace > old.ace) add(now.a + 'ª Ás-a-Ás',now.ace-old.ace,pixTier('ace',now.a),i+'a'+now.a);
    if (now.rain > old.rain) add('Chuva de Canastras ('+now.n+')',now.rain-old.rain,pixTier('rain',now.n),i+'c'+now.n);
    if (now.dead > old.dead) add('Soberania dos Mortos',now.dead,pixTier('dead'),i+'m');
    if (now.crownBonus !== (old.crownBonus || 0)) {
      const delta = now.crownBonus - (old.crownBonus || 0);
      add(delta>0 ? 'Diferença · '+now.crowns+'/6 coroas' : 'Bônus de coroas reduzido',delta,delta>0?pixTier('crowns',now.crowns):0);
    }
    if (now.absolute && !old.absolute) add('Domínio Absoluto',now.absolute,pixTier('absolute'));
    if (old.absolute && !now.absolute && next.leader===i) add('Domínio desfeito',-old.absolute);
    if (old.bare && rival.n) add('Adversário fechou a primeira canastra',-old.bare);
    if (old.virgin && rival.m) add('Adversário pegou o Morto',-old.virgin);
    if (prior.leader === i && next.leader === i && !!old.negative !== !!now.negative)
      add(now.negative ? 'Adversário ficou no negativo' : 'Adversário saiu do negativo',now.negative-old.negative,0,i+'neg'+turn);
    if (game.finished && i === next.leader) {
      add('Vitória',now.base);
      if (now.bare) add('Humilhação',now.bare);
      if (now.virgin) add('Adversário sem Morto',now.virgin);
    }
  }
  if (points.at(-1)[1] !== next.value || game.finished) points.push([turn,next.value]);
  // Keep the origin and recent detail even in very long games.
  if (points.length > 256) points.splice(1,128,...points.slice(1,129).filter((_,i)=>i%2));
  for (const key of Object.keys(seen)) if (key.includes('neg') && !key.endsWith('neg'+turn)) delete seen[key];
  const count = next.sides[next.leader]?.n ?? 0;
  const hint = count >= 3 && prior.sides[next.leader].n < count
    ? cents(rainBonus(count+1)-rainBonus(count)) : 0;
  // Only the latest notice needs a starting position. Keep it out of history.
  const from = events.length || hint ? prior.sides.map(progressSnapshot) : null;
  game.pixGoals = {from,frame:next,points,low,peak,recovery,history:history.slice(-96),seen,
    seq:(prev?.seq||0)+1,events,hint};
}

function progressSnapshot(s) {
  return {ace:s.a,rain:s.n,dead:s.m,crowns:s.crowns,bank:s.lead,legend:s.gain,
    perfect:Number(s.perfect>0),absolute:[s.bare,s.virgin,s.negative].filter(v=>v>0).length};
}

let notice, timeout, flight, counterFrame;
const typingTimers = new Set();
let lastSeq = 0;
function clearNotice() {
  clearTimeout(timeout);
  for (const timer of typingTimers) clearTimeout(timer);
  typingTimers.clear();
  if (counterFrame != null) cancelAnimationFrame(counterFrame);
  counterFrame = null;
  flight?.cancel();
  notice?.remove();
  notice = flight = null;
}
export function resetPix() {
  lastSeq = 0;
  clearNotice();
}

function el(parent,tag,cls,text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}

export function syncPix(game, sound, initial=false) {
  const data = game.pixGoals;
  if (!game.isBetting || game.finished || game.lastAction?.type === 'undoMove' || initial) {
    resetPix();
    lastSeq = data?.seq || 0;
    return;
  }
  if (!data || data.seq <= lastSeq) return;
  lastSeq = data.seq;
  presentPix(game,sound,data);
}

export function previewPix(game,sound,type) {
  const samples = {
    rain:['Chuva de Canastras (4)',200,0],ace:['1ª Ás-a-Ás',300,1],
    dead:['Soberania dos Mortos',1200,2],four:['4ª Ás-a-Ás',1500,3],
    crowns:['Diferença · 3/6 coroas',50,1],
    absolute:['Domínio Absoluto',500,3],
    bank:['Falência Absoluta',500,3],loss:['Adversário pegou o Morto',game.mode==='1x1_dominacao'?-500:-800,0],
    perfect:['Roubo Perfeito',200,2],legend:['Turno Lendário',500,3],
  };
  const [label,delta,tier] = samples[type];
  const side=type==='perfect' ? 1 : game.players[game.currentPlayer]?.teamId ?? 0;
  const from={ [side]:{legend:1050,bank:bankruptcyLimit(game)*.8,absolute:2} };
  presentPix(game,sound,{from,events:[{side,label,delta,tier}],preview:true});
}

function progress(parent,label,value,max) {
  const bar = el(parent,'progress','pix-progress');
  bar.max = max;
  bar.value = Math.min(value,max);
  bar.setAttribute('aria-label',label);
  return bar;
}

function runCounters({awards,totals}) {
  let start=performance.now()+420;
  let phase=awards, duration=1900;
  let last=-Infinity;
  function tick(now) {
    const t=Math.min(1,Math.max(0,(now-start)/duration));
    if (t===1 || (t>0 && now-last>=32)) {
      last=now;
      for (const update of phase) update(phase===awards ? t*t*(3-2*t) : t*(2-t));
    }
    if (t===1) {
      if (phase===totals || !totals.length) { counterFrame=null; return; }
      phase=totals;
      start=now+300;
      duration=760;
    }
    counterFrame=requestAnimationFrame(tick);
  }
  for (const update of awards) update(0);
  counterFrame=requestAnimationFrame(tick);
}

function preparePromotion(content,kind,initial,item,preview) {
  // Only start from a rarity already earned on this goal's own scale.
  const first={ace:1,rain:4,dead:1,absolute:1}[kind];
  if (!first || initial<first || !(item.delta>0)) return;
  const oldTier=kind==='dead' || kind==='absolute' ? 0 : pixTier(kind,initial);
  if (oldTier>=item.tier) return;
  const panel=content.closest('.pix-award-panel,.pix-notice');
  const multi=panel!==notice;
  const label=panel.querySelector(multi?'.pix-rank':'.pix-heading strong');
  const prefix=multi ? '' : (preview?'Prévia · ':'')+'Meta ';
  const oldName=multi ? rarities[oldTier] : rarities[oldTier].toLowerCase();
  const newName=label.textContent.slice(prefix.length);
  label.setAttribute('aria-label',label.textContent);
  label.textContent='';
  const text=el(label,'span','pix-typing',prefix+oldName);
  text.setAttribute('aria-hidden','true');
  label.dataset.reserve=prefix+(newName.length>=oldName.length ? newName : oldName);
  label.classList.add('pix-type-label');
  panel.classList.replace('tier-'+item.tier,'tier-'+oldTier);
  panel.classList.add('promoting');
  let started=false;
  function step(index) {
    const deleting=index<=oldName.length;
    const length=deleting ? oldName.length-index : index-oldName.length;
    if (!deleting && length===1) panel.classList.replace('tier-'+oldTier,'tier-'+item.tier);
    text.textContent=prefix+(deleting ? oldName : newName).slice(0,length);
    if (!deleting && length===newName.length) {
      text.classList.remove('typing');
      return;
    }
    const timer=setTimeout(()=>{
      typingTimers.delete(timer);
      step(index+1);
    },deleting ? (length ? 85 : 145) : 105);
    typingTimers.add(timer);
  }
  return t=>{
    if (started || t<.86) return;
    started=true;
    text.classList.add('typing');
    step(1);
  };
}

function noticeMeter(content,item,data,game,updates,amount) {
  const frame=data.frame?.sides[item.side];
  const prior=data.from?.[item.side];
  const {label,delta,tier}=item;
  const count=Number(label.match(/\d+/)?.[0]);
  let kind='', value=Number(delta>0), max=1;
  if (label.startsWith('Chuva de Canastras')) [kind,value,max]=['rain',count,7];
  else if (label.endsWith('Ás-a-Ás')) [kind,value,max]=['ace',count,4];
  else if (label.includes('coroas')) [kind,value,max]=['crowns',frame?.crowns ?? count,6];
  else if (label==='Soberania dos Mortos') [kind,value,max]=['dead',2,2];
  else if (label==='Domínio Absoluto' || label==='Domínio desfeito')
    [kind,value,max]=['absolute',frame ? progressSnapshot(frame).absolute : 3,3];
  else if (label.startsWith('Turno ')) [kind,value,max]=['legend',frame?.gain ?? 1500,1500];
  else if (label.startsWith('Falência ')) {
    kind='bank';
    max=bankruptcyLimit(game);
    value=frame?.lead ?? max;
  } else if (label==='Roubo Perfeito') kind='perfect';
  const bar=progress(content,label,value,max);
  const meter=renderMeter(content,bar,kind,tier);
  if (updates) {
    const end=bar.value;
    const initial=Math.min(max,prior?.[kind] ?? (delta<0 ? max : Math.max(0,end-1)));
    const promote=preparePromotion(content,kind,initial,item,data.preview);
    const percent=meter.querySelector('.pix-percent');
    const dots=[...meter.querySelectorAll('.pix-dot')];
    const stops=dots.map(dot=>Number(dot.dataset.at));
    const finalText=amount?.textContent;
    updates.awards.push(t=>{
      promote?.(t);
      const current=t===1 ? end : initial+(end-initial)*t;
      bar.value=current;
      percent.textContent=(current===max ? 100 : Math.min(99,Math.round(100*current/max)))+'%';
      let next=true;
      dots.forEach((dot,i)=>{
        const earned=stops[i]<=current;
        dot.classList.toggle('earned',earned);
        dot.classList.toggle('next',!earned && next);
        if (!earned) next=false;
      });
      if (amount) amount.textContent=t===1 ? finalText : (delta>0?'+':'−')+money(Math.floor(Math.abs(delta)*t));
    });
  }
  // Only combine payouts belonging to the same goal. The crown event
  // excludes the variable per-point award from Diferença.
  if (delta>0) {
    const total = {
      ace:frame?.ace ?? cents(asasRewards[Math.min(value,4)] || 0),
      rain:frame?.rain ?? cents(rainBonus(value)),
      crowns:frame?.crownBonus ?? value*50,
      perfect:frame?.perfect
    }[kind];
    if (total>delta) {
      const previous=total-delta;
      const row=el(content,'div','pix-accumulated');
      el(row,'span','',kind==='crowns'?'Total das coroas':'Total da meta');
      el(row,'span','pix-before',money(previous)+' →');
      const sum=el(row,'b','',money(total));
      if (updates) {
        row.classList.add('pending');
        updates.totals.push(t=>{
          if (row.classList.contains('pending')) {
            row.classList.remove('pending');
          }
          sum.textContent=money(previous+Math.round(delta*t));
        });
      }
    }
  }
  if (kind==='rain' && value>=7) el(content,'span','pix-upcoming','Cada nova canastra +R$ 5,00');
  if (label==='Turno Lendário') el(content,'span','pix-upcoming','1.500 pontos em um único turno');
}

function presentPix(game,sound,data) {
  const hud = document.getElementById('goalsHud');
  if (!hud?.getClientRects().length || document.hidden) return;
  const items = data.events;
  const hint = data.hint && hud.classList.contains('collapsed');
  if (!items.length && !hint) return;
  clearNotice();
  const tier = Math.max(0,...items.map(item=>item.tier));
  const lost = items.length && items.every(item => item.delta < 0);
  const lite = matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('game-performance-lite');
  const updates=lite ? null : {awards:[],totals:[]};
  const box = notice = el(document.body,'div','pix-notice tier-'+tier+(lost?' loss':'')+(lite?' lite':''));
  box.setAttribute('role','status');
  const absolute = items.some(i=>i.label==='Domínio Absoluto');
  const legend = items.some(i=>i.label==='Turno Lendário');
  const perfect = items.some(i=>i.label==='Roubo Perfeito');
  const icon = el(box,'span','pix-gem',lost?'−':absolute?'👑':legend?'⚡':perfect && tier===2?'💋':tier===3?'♛':'✦');
  const content = el(box,'div','pix-content');
  const sides = new Set(items.map(item=>item.side));
  if (hint) sides.add(data.frame.leader);
  const showHint = hint && !items.some(i=>i.side===data.frame.leader && i.label.startsWith('Chuva de Canastras'));
  const multi = items.length > 1 || (items.length === 1 && !!showHint);
  box.classList.toggle('multi',multi);
  const heading = multi?'Metas Pix':lost?'Bônus perdido':items.length?'Meta '+rarities[tier].toLowerCase():'Próxima meta';
  for (const side of sides) {
    const group = items.filter(item=>item.side===side);
    const header = el(content,'div','pix-heading');
    el(header,'strong','',data.preview?'Prévia · '+heading:heading);
    el(header,'small','',name(game,side)+(data.preview || lost?'':' se vencer'));
    for (const item of group) {
      const panel = multi ? el(content,'div','pix-award-panel tier-'+item.tier+(item.delta<0?' loss':'')) : content;
      if (multi) el(panel,'strong','pix-rank',item.delta<0?'Bônus perdido':rarities[item.tier]);
      const line = el(panel,'div','pix-row');
      const label = item.label.replace(/^Chuva de Canastras \((\d+)\)$/, '$1ª canastra');
      el(line,'span','',label);
      const amount=el(line,'b',item.delta<0?'debit':'', (item.delta>0?'+':'')+money(item.delta));
      noticeMeter(panel,item,data,game,updates,amount);
      if (item.label==='Domínio Absoluto') {
        const seals = el(panel,'div','pix-seals');
        for (const label of ['Sem Morto','Sem canastra','Negativo']) el(seals,'span','',label);
      }
    }
    if (showHint && side===data.frame.leader) {
      const panel = multi ? el(content,'div','pix-award-panel tier-0') : content;
      if (multi) el(panel,'strong','pix-rank','Próxima meta');
      const n = data.frame.sides[side].n;
      el(panel,'div','pix-row','Chuva de Canastras · '+n+'/7');
      noticeMeter(panel,{side,label:'Chuva de Canastras ('+n+')',tier:pixTier('rain',n)},data,game,updates);
    }
  }
  if (updates?.awards.length) runCounters(updates);
  if (items.length && !lost) sound(tier);
  timeout = setTimeout(()=>{
    if (lite || !hud.isConnected || !hud.getClientRects().length || !icon.animate) return clearNotice();
    const a = icon.getBoundingClientRect(), b = hud.getBoundingClientRect();
    box.classList.add('leaving');
    flight = icon.animate([{transform:'translate(0,0)'},{transform:'translate('+
      (b.left+b.width/2-a.left-a.width/2)+'px,'+(b.top+b.height/2-a.top-a.height/2)+'px) scale(.3)',opacity:0}],
      {duration:380,easing:'ease-in',fill:'forwards'});
    timeout = setTimeout(clearNotice,400);
  },items.length>1?6750:5350);
}


export function settlementPix(game, [winner, loser], classify) {
  return calculatePix(classify, winner.score, loser.score, winner.team.melds, loser.team.melds,
    game.deadChunksTaken?.[winner.team.id] ?? 0, (game.deadChunksTaken?.[loser.team.id] ?? 0) > 0,
    winner.score, loser.score, game, winner.total - loser.total,winner.team.id);
}

export function pixMilestones(game,b,side) {
  const pts = n => n.toLocaleString('pt-BR')+' pts';
  const limit = bankruptcyLimit(game);
  const lead = b.lead || 0;
  const excess = Math.max(0,lead-limit);
  const gain = b.bestGain || 0;
  const goals = [{
    tier:pixTier('bank'), label:'♛ Falência Absoluta', amount:b.bankruptcy || 0, value:lead, max:limit,
    hint:lead<limit ? 'Faltam '+pts(limit-lead) : pts(excess)+' acima do limite',
    steps:[
      ['Vantagem na mesa',pts(lead)],['6ª coroa',pts(limit)],
      ['Bônus ao atingir a 6ª coroa',money(500)],
      [pts(excess)+' × R$ 0,01',money(excess)]
    ]
  },{
    tier:pixTier('legend'), label:'⚡ Turno Lendário', amount:b.legendary || 0, value:gain, max:1500,
    hint:gain.toLocaleString('pt-BR')+' de 1.500 pts no melhor turno',
    steps:[['Em um único turno','1.500 pts'],['Uma vez por partida',money(500)]]
  }];
  if (game.mode==='1x1_dominacao' && side!==0) goals.push({
    tier:pixTier('perfect'), label:'💋 Roubo Perfeito',amount:b.perfect || 0,
    hint:b.perfectCount ? b.perfectCount+' × '+money(200) : '1 conquista para ativar · R$ 2 por vez',
    steps:[['Feche ou evolua uma canastra usando uma carta roubada na própria jogada.','']]
  });
  if (game.mode==='1x1_dominacao') {
    const crowns = b.crowns || 0;
    const next = controlProgress(lead,game).next;
    goals.push({
      kind:'crowns', tier:pixTier('crowns',crowns), label:'📈 Diferença', value:crowns, max:6, amount:(b.diff||0)+(b.crownBonus||0),
      hint:crowns+'/6 coroas · '+money(50)+' cada',
      steps:[
        [pts(cents(b.diff||0))+' × R$ 0,01',money(cents(b.diff||0))],
        ['Bônus do brasão',money(cents(b.crownBonus||0)),crowns>0],
        ['Vantagem na mesa',pts(lead)],
        next ? ['Até a próxima coroa',pts(next-lead)] : ['Seis coroas','Máximo']
      ]
    });
    const conditions = [
      ['Adversário sem Morto',b.valorVirgem,5],
      ['Sem canastra',b.humilhacaoSuprema,8],
      [b.negative ? 'Negativo ('+pts(b.oppProjected)+' × R$ 0,05)' : 'Negativo',b.negative,0]
    ];
    const value = conditions.filter(([,v])=>v>0).length;
    goals.push({
      kind:'absolute', tier:pixTier('absolute'), label:'👑 Domínio Absoluto', value, max:3, complete:value===3,
      amount:conditions.reduce((sum,[,v])=>sum+(v||0),b.absolute||0),
      hint:value+'/3'+(value===3?' · bônus incluído':' · +R$ 5 ao completar'),
      steps:[...conditions,['Bônus pelas três',b.absolute,5]].map(([label,v,base])=>[
        (v?'✓ ':'○ ')+label, v?'+'+money(cents(v)):base?money(cents(base)):'R$ 0,05/pt',!!v
      ])
    });
  }
  return goals;
}

function markRarity(target,tier) {
  const dot = document.createElement('span');
  dot.className = 'pix-dot tier-'+tier;
  dot.title = 'Meta '+rarities[tier].toLowerCase();
  dot.setAttribute('role','img');
  dot.setAttribute('aria-label',dot.title);
  target.prepend(dot);
  return dot;
}

// Stops belong to the reward scale. Only the fill follows the current score.
function markGoalProgress(row,tier,tied,kind=row.dataset.pixKind) {
  const header = row.querySelector('.goal-item-header') || row;
  const title = header.querySelector('span');
  let bar = title.querySelector('progress');
  if (!bar) {
    progress(title,title.textContent.trim(),Number(row.classList.contains('achieved')),1);
    bar = title.querySelector('progress');
  }
  if (tied) bar.value = 0;
  renderMeter(header,bar,kind,tier);
}

function renderMeter(header,bar,kind,tier) {
  const percent = bar.position * 100;
  const meter = el(header,'span','pix-meter');
  const track = el(meter,'span','pix-track');
  track.append(bar);
  const stops = {ace:[1,2,3,4],rain:[4,5,6,7],dead:[1,2],crowns:[1,2,3,4,5,6],absolute:[1,2,3]}[kind] || [bar.max];
  let upcoming;
  for (const at of stops) {
    const rank = kind==='ace' || kind==='rain' || kind==='crowns' ? pixTier(kind,at) : at===bar.max ? tier : 0;
    const dot = markRarity(track,rank);
    const earned = at<=bar.value;
    dot.dataset.at = at;
    dot.style.left = (100*at/bar.max)+'%';
    dot.classList.toggle('earned',earned);
    const reward = kind==='ace' ? asasRewards[at]-asasRewards[at-1] :
      kind==='rain' ? rainBonus(at)-rainBonus(at-1) : 0;
    const text = reward ? at+'ª · +'+money(cents(reward)) : at.toLocaleString('pt-BR')+' de '+bar.max.toLocaleString('pt-BR');
    dot.title = text+' · '+rarities[rank]+(earned?' · alcançada':'');
    dot.setAttribute('aria-label',dot.title);
    if (!earned && !upcoming) {
      dot.classList.add('next');
      upcoming = reward ? text : true;
    }
  }
  const rounded = percent===100 ? 100 : Math.min(99,Math.round(percent));
  el(meter,'span','pix-percent',rounded+'%');
  if (typeof upcoming==='string') el(header,'span','pix-upcoming','Próxima: '+upcoming);
  return meter;
}

export function appendPixMilestones(list,goals,tied,expanded=[],b={}) {
  const legend = el(list,'div','pix-legend');
  rarities.forEach((label,tier)=>markRarity(el(legend,'span','',label),tier));
  list.querySelector('.goal-item')?.before(legend);
  for (const row of list.querySelectorAll('.goal-item')) {
    const kind = row.dataset.pixKind;
    const count = kind==='ace' ? b.countAsas : b.totalCanastras;
    markGoalProgress(row,pixTier(kind,count),tied);
    if (row.classList.contains('expandable')) {
      row.querySelectorAll('.goal-details > div').forEach((step,i)=>
        markRarity(step.firstElementChild,pixTier(kind,i+(kind==='ace'?1:4))));
    }
  }
  for (const goal of goals) {
    const amount = tied ? 0 : goal.amount;
    const parent = el(list,'details','pix-milestone');
    parent.dataset.goal = goal.label;
    parent.open = expanded.includes(goal.label);
    const row = el(parent,'summary','goal-item '+(amount && goal.complete!==false?'achieved':'pending'));
    const title = el(row,'span','',goal.label);
    if (!tied) {
      el(title,'span','pix-info',goal.hint);
      if (goal.max) progress(title,goal.label,goal.value,goal.max);
    }
    el(row,'strong','',(amount?'+':'')+money(cents(amount)));
    markGoalProgress(row,goal.tier,tied,goal.kind);
    for (const [label,value,earned] of goal.steps) {
      const line = el(parent,'div','pix-step'+(earned?' earned':''));
      el(line,'span','',label);
      el(line,'span','',value);
    }
  }
}

export function appendPixRecap(board, game, finalPix, side, tied, preview = false) {
  if (!board || !game.isBetting || (!game.finished && !preview) || !finalPix || game.boss?.id) return;
  const previous = board.querySelector('.pix-recap');
  const root = el(board,'details','dom-recap pix-recap');
  root.open = previous?.open || false;
  previous?.remove();
  const summary = el(root,'summary','','Metas e bônus Pix');
  el(summary,'b','',money(tied ? 0 : cents(finalPix.total)));
  if (preview) el(root,'small','','Simulação do acerto · sem cobrança');
  const b = finalPix.b;
  const combined = game.mode==='1x1_dominacao';
  const rows = [
    ['✅ Vitória', b.base],
    ...(combined ? [] : [['🛑 Adversário sem Morto', b.valorVirgem]]),
    ...(combined ? [] : [['📈 Diferença', b.diff, finalPix.diff+' pts × R$ 0,01']]),
    ...(combined ? [] : [['☠️ Adversário negativo', b.negative, b.oppProjected+' pts · R$ 0,05 por ponto negativo']]),
    ['💀 Soberania dos Mortos', b.soberaniaMortosBonus, b.myTookMorto+'/2 Mortos da equipe',null,'dead'],
    ['⭐ Bônus Ás-a-Ás', b.asas, Math.min(4,b.countAsas)+' de 4 premiadas', [3,4,5,15],'ace'],
    ...(combined ? [] : [['🩸 Adversário sem canastra', b.humilhacaoSuprema, b.oppCanastras+' na mesa adversária']]),
    ['🃏 Chuva de Canastras', b.canastraQuantityBonus, b.totalCanastras+' na mesa · R$ 5 por canastra a partir da 7ª', [2,3,4,5,5],'rain'],
  ];
  const extra = pixMilestones(game,b,tied?null:side);
  const size = rows.length + extra.length;
  const count = tied ? 0 : rows.filter(([,amount])=>amount>0).length + extra.filter(g=>g.amount>0 && g.complete!==false).length;
  el(root,'small','',tied ? 'Empate — ninguém paga.' : name(game,side)+' • '+count+' de '+size+' metas');
  if (!tied) progress(root,'Metas conquistadas',count,size);
  const list = el(root,'div','pix-goals');
  for (const [label,value,info,tiers,kind] of rows) {
    const amount = tied ? 0 : value;
    const parent = tiers && !tied ? el(list,'details','pix-tiers') : list;
    const row = el(parent,parent===list?'div':'summary','goal-item '+(amount?'achieved':'pending'));
    if (kind) row.dataset.pixKind=kind;
    const title = el(row,'span','',label);
    if (info && !tied) el(title,'span','pix-info',info);
    if (!tied && tiers?.length===5) progress(title,'Até a faixa de R$ 5 por canastra',b.totalCanastras,7);
    if (!tied && tiers?.length===4) progress(title,'Ás-a-Ás premiadas',b.countAsas,4);
    if (!tied && label.includes('Soberania')) progress(title,'Mortos',b.myTookMorto,2);
    const total = el(row,'strong','',(amount?'+':'')+money(cents(amount)));
    total.setAttribute('aria-label',(amount?'Conquistada, ':'Não conquistada, ')+total.textContent);
    if (parent===list) continue;
    const rain = tiers.length===5;
    tiers.forEach((reward,i)=>{
      const tier = i+(rain?4:1);
      const earned = (rain?b.totalCanastras:b.countAsas)>=tier;
      const line = el(parent,'div','pix-step'+(earned?' earned':''));
      markRarity(el(line,'span','',tier===8?'8ª em diante, por canastra':tier+'ª '+(rain?'canastra':'Ás-a-Ás')),pixTier(kind,tier));
      el(line,'span','',money(reward*100));
    });
  }
  appendPixMilestones(list,extra,tied,[],b);
}
