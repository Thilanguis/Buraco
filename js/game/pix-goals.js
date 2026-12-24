import { bankruptcyCents } from './domination-moments.js';

export function calculatePix(classifyMeldForUi, myScore, opScore, myMelds, oppMelds, myTookMorto, oppTookMorto, myProjected, oppProjected, game, boardLead) {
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

  if (myScore > opScore) {
    b.bankruptcy = bankruptcyCents(game, boardLead) / 100;
    total += b.bankruptcy;
    total += 15.0;
    b.base = 15.0;
    total += diff * 0.01;
    b.diff = diff * 0.01;

    // 🛑 PROJEÇÃO REAL: Oponente negativo paga R$ 0,05 por cada ponto abaixo de zero
    if (oppProjected < 0) {
      const negativePoints = Math.abs(oppProjected);
      const negativePenalty = negativePoints * 0.05;
      total += negativePenalty;
      b.negative = negativePenalty;
    }

    if (oppCanastras === 0) {
      b.hasHumilhacao = true;
      b.humilhacaoSuprema = 10.0;
      total += b.humilhacaoSuprema;
    }

    if (!oppTookMorto) {
      b.virgemDeMorto = true;
      b.valorVirgem = 8.0;
      total += b.valorVirgem;
    }
  }

  const asasRewards = [0, 3, 7, 12, 27];
  b.asas = asasRewards[Math.min(asasCount, 4)] || 0;
  total += b.asas;
  total += b.canastraQuantityBonus;
  total += b.soberaniaMortosBonus; // Injeta os 12 reais caso complete a Soberania dos Mortos

  return { total, diff, b };
}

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
      game.deadChunksTaken?.[i] ?? 0, !!game.deadChunksTaken?.[j], s.score, scores[j].score, game, s.total - scores[j].total);
    return { n:b.totalCanastras, a:b.countAsas, m:b.myTookMorto, rain:cents(b.canastraQuantityBonus),
      ace:cents(b.asas), dead:cents(b.soberaniaMortosBonus), negative:cents(b.negative),
      bare:cents(b.humilhacaoSuprema), virgin:cents(b.valorVirgem), base:cents(b.base),
      bankruptcy:cents(b.bankruptcy), amount:leader === i ? cents(total) : 0 };
  });
  return { sides, leader, value:sides[0].amount - sides[1].amount };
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
    if (now.bankruptcy && !old.bankruptcy) add('Falência Absoluta',now.bankruptcy,3,i+'falencia');
    if (old.bankruptcy && !now.bankruptcy) add('Falência desfeita',-old.bankruptcy);
    if (now.ace > old.ace) add(now.a + 'ª Ás-a-Ás',now.ace-old.ace,Math.min(3,Math.max(1,now.a-1)),i+'a'+now.a);
    if (now.rain > old.rain) add('Chuva de Canastras ('+now.n+')',now.rain-old.rain,now.n>=7?2:0,i+'c'+now.n);
    if (now.dead > old.dead) add('Soberania dos Mortos',now.dead,2,i+'m');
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
  game.pixGoals = {frame:next,points,low,peak,recovery,history:history.slice(-96),seen,
    seq:(prev?.seq||0)+1,events,hint};
}

let notice, timeout, flight;
let lastSeq = 0;
function clearNotice() {
  clearTimeout(timeout);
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
    bank:['Falência Absoluta',500,3],loss:['Adversário pegou o Morto',-800,0],
  };
  const [label,delta,tier] = samples[type];
  presentPix(game,sound,{events:[{side:game.currentPlayer != null ? game.players[game.currentPlayer]?.teamId ?? 0 : 0,label,delta,tier}],preview:true});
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
  const box = notice = el(document.body,'div','pix-notice tier-'+tier+(lost?' loss':'')+(lite?' lite':''));
  box.setAttribute('role','status');
  const icon = el(box,'span','pix-gem',lost?'−':tier===3?'♛':'✦');
  const content = el(box,'div','pix-content');
  el(content,'strong','',lost?'Bônus perdido':items.length?['Meta Pix','Meta rara','Meta épica','Meta lendária'][tier]:'Próxima meta');
  for (const item of items) {
    const line = el(content,'div','pix-row');
    el(line,'span','',name(game,item.side)+' — '+item.label);
    el(line,'b','', (item.delta>0?'+':'')+money(item.delta));
  }
  if (hint) el(content,'div','pix-hint', name(game,data.frame.leader)+' ganha mais '+money(data.hint)+' com a próxima canastra.');
  el(content,'small','',data.preview?'Prévia local · sem efeito no acerto':'Projeção sujeita ao resultado final');
  if (items.length && !lost) sound(tier);
  timeout = setTimeout(()=>{
    if (lite || !hud.isConnected || !hud.getClientRects().length || !icon.animate) return clearNotice();
    const a = icon.getBoundingClientRect(), b = hud.getBoundingClientRect();
    box.classList.add('leaving');
    flight = icon.animate([{transform:'translate(0,0)'},{transform:'translate('+
      (b.left+b.width/2-a.left-a.width/2)+'px,'+(b.top+b.height/2-a.top-a.height/2)+'px) scale(.3)',opacity:0}],
      {duration:380,easing:'ease-in',fill:'forwards'});
    timeout = setTimeout(clearNotice,400);
  },items.length>1?3850:2900);
}


export function settlementPix(game, [winner, loser], classify) {
  return calculatePix(classify, winner.score, loser.score, winner.team.melds, loser.team.melds,
    game.deadChunksTaken?.[winner.team.id] ?? 0, (game.deadChunksTaken?.[loser.team.id] ?? 0) > 0,
    winner.score, loser.score, game, winner.total - loser.total);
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
  const rows = [
    ['✅ Vitória', b.base],
    ['🛑 Adversário sem Morto', b.valorVirgem],
    ['📈 Diferença', b.diff, finalPix.diff+' pts × R$ 0,01'],
    ['☠️ Adversário negativo', b.negative, b.oppProjected+' pts · R$ 0,05 por ponto negativo'],
    ['💀 Soberania dos Mortos', b.soberaniaMortosBonus, b.myTookMorto+'/2 Mortos'],
    ['⭐ Bônus Ás-a-Ás', b.asas, Math.min(4,b.countAsas)+' de 4 premiadas', [3,4,5,15]],
    ['🩸 Adversário sem canastra', b.humilhacaoSuprema, b.oppCanastras+' na mesa adversária'],
    ['🃏 Chuva de Canastras', b.canastraQuantityBonus, b.totalCanastras+' na mesa · a partir da 4ª', [2,3,4,5,5]],
    ['♛ Falência Absoluta', b.bankruptcy, '6 coroas'],
  ];
  const count = tied ? 0 : rows.filter(([,amount])=>amount>0).length;
  el(root,'small','',tied ? 'Empate — ninguém paga.' : name(game,side)+' • '+count+' de '+rows.length+' metas');
  const list = el(root,'div','pix-goals');
  for (const [label,value,info,tiers] of rows) {
    const amount = tied ? 0 : value;
    const parent = tiers && !tied ? el(list,'details','pix-tiers') : list;
    const row = el(parent,parent===list?'div':'summary','goal-item '+(amount?'achieved':'pending'));
    const title = el(row,'span','',label);
    if (info && !tied) el(title,'span','pix-info',info);
    const total = el(row,'strong','',(amount?'+':'')+money(cents(amount)));
    total.setAttribute('aria-label',(amount?'Conquistada, ':'Não conquistada, ')+total.textContent);
    if (parent===list) continue;
    const rain = tiers.length===5;
    tiers.forEach((reward,i)=>{
      const tier = i+(rain?4:1);
      const earned = (rain?b.totalCanastras:b.countAsas)>=tier;
      const line = el(parent,'div','pix-step'+(earned?' earned':''));
      el(line,'span','',tier===8?'8ª em diante, por canastra':tier+'ª '+(rain?'canastra':'Ás-a-Ás'));
      el(line,'span','',money(reward*100));
    });
  }
}
