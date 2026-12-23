import { classifyBossMeldKind } from '../boss/boss-engine.js';
import { classifyMeldForUi } from './played-meld.js';

const tiers = ['suja','limpa','real','asas'];
export const kinds = {simple:'Jogo', suja:'Suja', limpa:'Limpa', real:'Real', asas:'Ás-a-Ás'};
export const meldKind = (state, meld) => state.boss ? classifyBossMeldKind(meld) : classifyMeldForUi(meld).kind;
export const teamName = (state, side) => state.players.filter(p => p.teamId === side).map(p => p.name).join(' + ')
  || state.teams?.[side]?.name || state.players[side]?.name || 'Equipe';

// Assign only newly public cards. A moved wild keeps its original contributor.
// The key is a physical card, never a rank, suit, name or position in the list.
const anchor = meld => meld.find(c => !c.joker && c.rank !== '2' && c.id != null)?.id;
export function recordTableMelds(state, before, side, changes) {
  const stats = state.tableMoments;
  if (!stats || !changes.length) return;
  const seat = before.actor ?? state.lastAction.playerId;
  const actor = state.players[seat]?.teamId === side ? seat : null;
  const authors = stats.authors ||= {};
  const paths = stats.paths ||= {};
  const old = before.teams[side];
  const visible = new Set(old.flatMap(m => m.map(c => c.id)));
  for (const {meld,index} of changes) {
    const previous = old[index] || [];
    for (const c of meld) {
      if (actor != null && c.id != null && !visible.has(c.id)) authors['c'+c.id] = actor;
    }
    const kind = meldKind(state,meld);
    const key = side + ':' + index;
    let path = paths[key];
    if (path && !meld.some(c=>c.id===path.anchor)) {
      delete paths[key];
      path = null;
    }
    if (kind === 'simple' || kind === meldKind(state,previous)) continue;
    const id = path?.anchor ?? anchor(meld);
    if (id == null) continue;
    if (!path) {
      path = {anchor:id,stages:[]};
      paths[key] = path;
    }
    const partners = [...new Set(meld.map(c=>authors['c'+c.id]).filter(i=>i!=null && i!==actor))];
    const stage = {kind,turn:before.turn,actor,partners};
    // Keep the latest transition even if the sequence was dirtied afterwards.
    path.stages.push(stage);
  }
}

export function finalMelds(state,side) {
  const stats = state.tableMoments;
  const result = [];
  for (const [index,meld] of (state.teams?.[side]?.melds || []).entries()) {
    const kind = meldKind(state,meld);
    if (kind === 'simple') continue;
    const path = stats?.paths?.[side+':'+index];
    const stages = path && meld.some(c=>c.id===path.anchor) && path.stages.at(-1)?.kind===kind ? path.stages : [];
    result.push({kind,index,stages,actor:stages.at(-1)?.actor ?? null,
      suit:meld.find(c=>!c.joker && c.rank!=='2')?.suit || ''});
  }
  return result;
}

export function el(parent, tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}
function section(parent,title,count) {
  const box = el(parent,'details','');
  const head = el(box,'summary','',title);
  if (count != null) el(head,'b','',count);
  return box;
}
function row(parent,label,value) {
  const line = el(parent,'div','recap-line');
  el(line,'span','',label);
  el(line,'b','',value);
  return line;
}

export function categoryGrid(parent,rows) {
  const grid = el(parent,'table','recap-melds');
  grid.setAttribute('aria-label','Canastras por jogador e categoria');
  const headers = el(el(grid,'thead',''),'tr','');
  el(headers,'th','','Jogador').scope = 'col';
  for (const kind of tiers) el(headers,'th','tier-'+kind,kinds[kind]).scope = 'col';
  el(headers,'th','','Total').scope = 'col';
  const body = el(grid,'tbody','');
  for (const {name,items} of rows) {
    const tr = el(body,'tr','');
    el(tr,'th','',name).scope = 'row';
    for (const kind of tiers) {
      const n = items.filter(e=>e.kind===kind).length;
      el(tr,'td',n?'tier-'+kind:'recap-zero',n || '–');
    }
    el(tr,'td','',items.length);
  }
}

function showGame(parent,state,game) {
  const {index,suit,kind,stages} = game;
  const name = i => state.players[i]?.name || 'Sem autoria registrada';
  const expandable = stages.length > 1;
  const box = el(parent,expandable?'details':'div','recap-path');
  const head = expandable ? el(box,'summary','') : box;
  const line = row(head,'','');
  const title = line.firstChild;
  el(title,'span','recap-id','Jogo '+(index+1)+' · '+suit);
  const describe = stage => name(stage.actor) + (stage.partners.length ? ' com '+stage.partners.map(name).join(' e ') : '');
  const final = stages.at(-1);
  el(title,'span','tier-'+kind,kinds[kind]+(final ? (final.turn===0?' · Abertura':' · T'+final.turn) : ''));
  el(title,'small','',final ? describe(final) : 'Sem autoria registrada');
  if (!expandable) return;
  el(title,'span','recap-stages',stages.map(s=>kinds[s.kind]).join(' → '));
  const steps = el(box,'div','recap-steps');
  for (const stage of stages) {
    const item = row(steps,(stage.turn===0?'Abertura':'T'+stage.turn)+' · '+kinds[stage.kind],'');
    item.firstChild.className='tier-'+stage.kind;
    el(item.firstChild,'small','',describe(stage));
  }
}

export function appendTableRecap(parent,state,appendMoments) {
  const stats = state.tableMoments;
  const battle = state.boss;
  const sides = battle ? [0] : [0,1];
  const table = section(parent,battle ? 'Desempenho da equipe' : 'Desempenho da mesa');
  if (battle) {
    const special = battle.cooperativeSpecial;
    if (special) row(table,'Especial cooperativo',special.activations+'× · '+special.cardsReceived+' cartas');
    for (const [i,player] of state.players.entries()) {
      const use = battle.reinforcement?.used?.[player.id ?? i];
      if (use) row(table,'Reforço de '+player.name,(use.kind==='direct'?'Direto':'Indireto')+' · '+use.count+(use.count===1?' carta':' cartas'));
    }
    if (battle.stats?.finalStrike) {
      const final = battle.eventLog?.findLast(e=>e.type==='finalStrike');
      if (final?.appliedDamage != null) {
        const target = battle.combatEntities?.find(e=>e.id===final.targetId);
        row(table,'Ataque final · '+(target?.name || 'Chefe'),final.appliedDamage+' de dano');
      }
    }
  } else if (stats?.timeline?.length) {
    el(table,'small','','Pontos na mesa antes do acerto final');
    for (const side of sides) {
      const peak = Math.max(0,...stats.timeline.map(p=>side ? p[1] : -p[1]));
      row(table,'Maior vantagem de '+teamName(state,side),peak+' pts');
    }
  }
  for (const side of sides) {
    const taken = state.deadChunksTaken?.[side];
    if (taken != null) row(table,battle?'Mortos da equipe':'Mortos · '+teamName(state,side),
      taken+' / '+(state.deadChunksMax?.[side] ?? (battle || (state.mode==='1x1_duploMorto' && side===1) ? 2 : 1)));
  }
  if (stats?.authors && (battle || state.players.length>2)) {
    const counts = new Map();
    for (const team of state.teams) for (const meld of team.melds) for (const card of meld) {
      const seat = stats.authors['c'+card.id];
      if (seat != null) counts.set(seat,(counts.get(seat)||0)+1);
    }
    if (counts.size) {
      const group = section(table,'Cartas na mesa por jogador');
      for (const [seat,p] of state.players.entries()) row(group,p.name,counts.get(seat) || 0);
    }
  }
  appendMoments(table,state);
  if (!table.querySelector('.recap-line,.dom-best,.dom-evolution')) el(table,'small','','Sem histórico de jogadas nesta partida.');
  const bySide = sides.map(side=>finalMelds(state,side));
  const all = bySide.flat();
  const games = section(parent,'Canastras realizadas',all.length);
  if (!all.length) {
    el(games,'small','','Nenhuma canastra na mesa final.');
    return;
  }
  el(games,'small','','Cada canastra conta uma vez para quem fechou a categoria final. As etapas mostram quem ajudou.');
  for (const side of sides) {
    const items = bySide[side];
    const members = state.players.flatMap((p,i)=>p.teamId===side ? [{name:p.name,items:items.filter(g=>g.actor===i)}] : []);
    const unknown = items.filter(g=>g.actor==null);
    if (unknown.length) members.push({name:'Sem registro',items:unknown});
    if (!battle) {
      const role = state.mode==='1x1_duploMorto' ? (side?'Dominador':'Escravo') : state.teams?.[side]?.name;
      row(games,[role,teamName(state,side)].filter(Boolean).join(' · '),items.length);
    }
    categoryGrid(games,members);
    if (!items.length) continue;
    const details = section(games,battle?'Jogos da equipe':'Jogos de '+teamName(state,side),items.length);
    const joint = items.filter(g=>g.stages.some(s=>s.partners.length)).length;
    if (joint) el(details,'div','recap-note',joint===1?'Uma canastra teve participação conjunta.':joint+' canastras tiveram participação conjunta.');
    for (const game of items) showGame(details,state,game);
  }
}
