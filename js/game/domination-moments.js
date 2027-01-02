import {cardFrontHTML, deckFaceClass, suitClass} from './card-face.js';
import { el, kinds, meldKind, teamName, recordTableMelds, appendTableRecap } from './table-recap.js';

export const levels = ['Equilibrado', 'Pressão', 'Controle', 'Dominação', 'Controle Absoluto', 'Humilhação Total', 'Falência'];
// Vantagem na mesa, antes do acerto. Compartilhada pelo brasão e pelos avisos.
const normalThresholds = [300, 800, 1500, 2500, 3200, 4000];
const friendThresholds = [600, 1600, 3000, 4500, 6000, 8000];

// A escala depende da configuração da mesa. A chamada e a saída das amigas
// não mudam o nível de uma vantagem já conquistada.
function controlScale(game) {
  const withFriends = game?.mode === '1x1_dominacao' && game.dominationOptions?.friend !== false
    && Number(game.dominationOptions?.friendCapacity ?? 1) > 0;
  return withFriends ? friendThresholds : normalThresholds;
}

// Centavos. A vantagem é da mesa, sem multas ou bônus de batida.
export function bankruptcyLimit(game) {
  return controlScale(game).at(-1);
}

export function bankruptcyCents(game, lead) {
  const surplus = lead - bankruptcyLimit(game);
  return game?.isBetting && !game.boss?.id && surplus >= 0 ? 500 + surplus : 0;
}

export function controlProgress(lead, game) {
  const thresholds = controlScale(game);
  const level = controlLevel(lead, game);
  const floor = thresholds[level-1] ?? 0;
  const next = thresholds[level];
  return { level, next, fraction: next ? (Math.abs(lead)-floor)/(next-floor) : 1 };
}

export function controlLevel(lead, game) {
  const thresholds = controlScale(game);
  let level = 0;
  while (level < thresholds.length && Math.abs(lead) >= thresholds[level]) level++;
  return level;
}

export function controlChange(before, after, game) {
  const level = controlLevel(after, game);
  const previous = controlLevel(before, game);
  if (before > 0 && previous && (after <= 0 || level < previous))
    return { broken:true, level:previous, side:0, points:before-after };
  if (level && (level > previous || Math.sign(before) !== Math.sign(after)))
    return { broken:false, level, side:after > 0 ? 1 : 0, points:Math.abs(after) };
  return null;
}

function piles(state) {
  if (!state.stock || !state.discard) return null;
  return {stock:state.stock.length, discard:state.discard.length,
    top:state.discard.length ? encodeCard(state.discard.at(-1)) : '',
    dead:state.deadChunksTaken?.slice() || []};
}

// Only public melds are copied. The old board is transient, never written to the room.
export function publicBoard(state, immutableSource = false) {
  return { battle:state.boss && {
      hp:state.boss.hp, round:state.boss.roundNumber, phase:state.boss.phase,
      events:new Set((state.boss.eventLog || []).map(e=>e.actionId))
    }, piles:piles(state), turn:state.turnNumber, actor:state.currentPlayer, action:state.lastAction?.id,
    teams:state.teams.map(t => immutableSource ? t.melds.slice() : t.melds.map(m => m.map(c => ({...c})))) };
}

const labels = { friendCall:'Entrada das amigas', dominationDecree:'Lixo bloqueado', stealCard:'Roubo', asas:'Ás-a-Ás' };
const face = c => c.joker ? '★' : c.rank + c.suit;
export const encodeCard = c => face(c) + (c.back==='blue'?'b':'') +
  (!c.domStolen ? '' : c.domStealSource==='vision' ? '!v' : ['friend','bonus'].includes(c.domStealSource) ? '!c' : '!');
function replayCard(parent,code,extra='') {
  const match = /^(★|(?:[2-9]|10|[JQKA])[♥♦♣♠])(b?)(![vc]?)?$/.exec(code);
  if (!match) return el(parent,'div','', '—');
  const [,value,blue,stolen] = match;
  const card = {joker:value==='★',rank:value.slice(0,-1),suit:value.at(-1),back:blue?'blue':'red',domStolen:!!stolen};
  card.domStealSource = stolen==='!v' ? 'vision' : stolen==='!c' ? 'bonus' : undefined;
  const node = el(parent,'div','carta mini '+deckFaceClass(card)+' '+suitClass(card)+' '+extra);
  node.innerHTML = cardFrontHTML(card);
  return node;
}
// A single play can hit a subordinate and transfer part of the damage to the boss.
// Exclude the final strike, which is resolved separately even in the same commit.
function meldDamage(events) {
  let damage = 0, auxiliary = 0;
  for (const e of events) {
    if (e.type === 'daggerTransfer') damage += e.amount;
    if (e.type !== 'bossDamage') continue;
    if (e.targetId && e.targetId !== 'boss') auxiliary += e.appliedDamage;
    else damage += e.appliedDamage;
  }
  return {damage,auxiliary};
}
function damageText({damage,auxiliary}) {
  return damage+' de dano ao chefe'+(auxiliary ? ' · '+auxiliary+' em auxiliares' : '');
}

function recordBattle(stats,state,before,events,hit) {
  const boss = state.boss;
  const initial = before.battle;
  const history = stats.timeline ||= [[before.turn,initial.hp,'',initial.round,initial.phase]];
  const tags = [];
  if (events.some(e=>e.type==='bossDamage')) {
    const actor = state.players[before.actor]?.name;
    if (actor) tags.push(actor+' · '+damageText(hit));
  }
  if (events.some(e=>e.reborn)) tags.push('Renascimento');
  if (events.some(e=>e.type==='finalStrike')) tags.push('Ataque final');
  if (state.lastAction.type==='bossReinforcement') tags.push('Reforço');
  if (boss.phase!==initial.phase) tags.push('Fase '+boss.phase);
  if (boss.hp!==initial.hp || boss.roundNumber!==initial.round || tags.length || state.finished) {
    history.push([before.turn,boss.hp,tags.join(' · '),boss.roundNumber,boss.phase]);
  }
}

export function recordMoments(state, before, score) {
  const stats = state.domRecap || state.tableMoments;
  const a = state.lastAction;
  if (!stats || !before || !a?.id || a.type === 'undoMove' || a.id === before.action || a.id === stats.lastMoment) return;
  stats.lastMoment = a.id;
  // The laboratory can play for another seat without passing the turn.
  if (a.type === 'debugMeld' && Number.isInteger(a.playerId)) before = {...before,actor:a.playerId};
  const points = melds => score({melds}).total;
  const start = before.teams.map(points);
  const end = state.teams.map(t => points(t.melds));
  const from = start[1] - start[0];
  const lead = end[1] - end[0];

  const events = state.boss ? (state.boss.eventLog || []).filter(e=>e.actionId && !before.battle.events.has(e.actionId)) : [];
  const hit = state.boss && meldDamage(events);
  const steps = a.friendResult?.steps || [];
  const friend = a.friendResult?.name;
  let marker = labels[a.type] || '';
  if (steps.some(s => s.type === 'friendSteal' || s.cards?.some(c => c._isEndgameSteal)) ||
      stats.thefts?.length > (stats.chartSteals || 0)) marker = 'Roubo';
  stats.chartSteals = stats.thefts?.length || 0;
  // Keep only the previous record and the open turn. A later play can reduce
  // its net score (e.g. a clean canastra becoming dirty).
  const key = friend ? 'friend:' + (a.friendResult.turnId || a.id) : before.turn + ':' + before.actor;
  // A player can reduce the net gain before ending a turn. Only freeze closed turns.
  function closeTurn(run) {
    if (!run) return;
    if (run.gain > (stats.bestTurn?.gain || 0)) stats.bestTurn = run;
    const gains = stats.careerGains ||= [0,0];
    gains[run.side] = Math.max(gains[run.side],run.gain);
    if (state.isBetting && !state.boss) {
      const best = stats.pixBest ||= [0,0];
      best[run.side] = Math.max(best[run.side],run.gain);
    }
  }
  function record(side, changes, type) {
    if (!changes.length) return;
    recordTableMelds(state,before,side,changes);
    let run = stats.openTurn;
    if (run?.key !== key || run.side !== side) {
      closeTurn(run);
      const actor = state.players[before.actor ?? a.playerId];
      run = stats.openTurn = {key, side, turn:before.turn, actor:friend || (actor?.teamId === side ? actor.name : teamName(state,side)),
        scores:start, piles:before.piles, board:before.teams.map(team => team.map(m => m.map(encodeCard))),
        ...(state.boss ? {hp:before.battle.hp,damage:0,auxiliary:0} : {}),
        categories:before.teams.map(team=>team.map(m=>meldKind(state,m))), moves:[], gain:0, cardPoints:0};
    }
    const previous = changes.map(({index}) => before.teams[side][index] || []);
    const prior = score({melds:previous});
    const next = score({melds:changes.map(c=>c.meld)});
    const gain = next.total - prior.total;
    const cardPoints = (next.meldPoints ?? gain) - (prior.meldPoints ?? 0);
    const rows = changes.map(({index,meld},i) => {
      const ids = new Set(previous[i].map(c=>c.id));
      const kind = meldKind(state,meld);
      const oldKind = meldKind(state,previous[i]);
      if (kind === 'asas' && oldKind !== kind)
        marker = marker ? marker + ' · Ás-a-Ás' : 'Ás-a-Ás';
      return {index,kind,award:kind!=='simple' && kind!==oldKind && score({melds:[meld]}).total>score({melds:[previous[i]]}).total,faces:meld.map(encodeCard),added:meld.flatMap((c,k)=>ids.has(c.id)?[]:[k])};
    });
    run.moves.push({rows,gain,cardPoints,type,piles:friend ? before.piles : piles(state)});
    if (state.boss) {
      run.damage += hit.damage;
      run.auxiliary += hit.auxiliary;
      Object.assign(run.moves.at(-1), {...hit,hp:state.boss.hp});
    }
    run.gain += gain;
    run.cardPoints += cardPoints;
  }
  if (friend) {
    for (const step of steps) if (step.meld && ['meldNew','meldExtend'].includes(step.type)) {
      record(1,[{index:step.meldIndex,meld:step.meld}],step.type);
      before.teams[1][step.meldIndex] = step.meld;
    }
  } else {
    state.teams.forEach((team,side)=>{
      const changes = [];
      team.melds.forEach((meld,index)=>{
        const base = before.teams[side][index];
        if (!base || base.length !== meld.length || meld.some((c,k)=>c.id !== base[k].id || face(c)!==face(base[k]) || !!c.forceNatural!==!!base[k].forceNatural || !!c.forceWild!==!!base[k].forceWild))
          changes.push({index,meld});
      });
      record(side,changes,a.type);
    });
  }
  if (state.finished && stats.openTurn) {
    closeTurn(stats.openTurn);
    delete stats.openTurn;
  }
  if (state.boss) {
    recordBattle(stats,state,before,events,hit);
    return;
  }
  // Legacy entries contain just the turn, margin and event.
  const peaks = stats.careerPeaks ||= [0,0];
  peaks[0] = Math.max(peaks[0],-from,-lead);
  peaks[1] = Math.max(peaks[1],from,lead);
  if (state.domRecap && peaks[1]>=bankruptcyLimit(state)) stats.sixCrowns=true;
  const history = stats.timeline ||= [[before.turn,from,'',...start]];
  let tag = '';
  if (state.domRecap && a.type === 'friendCall') {
    const names = (state.dominationFriends || []).filter(f => 'friend_call_' + f.callId === a.id).map(f => f.name);
    marker = names.length ? 'Entrada · ' + names.join(' e ') : labels.friendCall;
    tag = 'arrival';
  } else if (friend && state.domRecap && end[1] > start[1]) {
    tag = 'assist';
    marker = [friend + ' +' + (end[1]-start[1]) + ' pts', marker].filter(Boolean).join(' · ');
  } else if (state.tableMoments && state.players.length > 2 && lead !== from) {
    const actor = state.players[before.actor ?? a.playerId];
    const gain = end[actor?.teamId] - start[actor?.teamId];
    if (gain > 0) marker = [actor.name + ' +' + gain + ' pts', marker].filter(Boolean).join(' · ');
  }
  if (lead !== from || marker || history.at(-1)[0] !== before.turn) history.push([before.turn,lead,marker,...end,tag]);
  if (history.length > 400) history.splice(1,1);
  if (state.domRecap && lead !== from) stats.control = {
    id:a.id, from, lead,
    firstCrown: lead > 0 && controlLevel(lead,state) === 6 && controlLevel(Math.max(0,stats.peak || 0,from),state) < 6
  };
}

const lite = () => document.body.classList.contains('game-performance-lite') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Keep the stored markers compatible with games already in progress.
function dominationCaption(turn, lead, names, event) {
  const points = n => Math.abs(n).toLocaleString('pt-BR') + (Math.abs(n) === 1 ? ' ponto' : ' pontos');
  const when = turn ? 'No turno ' + turn : 'Na abertura';
  const score = lead ? names[lead > 0 ? 1 : 0] + ' liderava por ' + points(lead) : 'o placar estava empatado';
  const lines = [when + ', ' + score + '.'];
  if (!event) return lines;
  if (event.startsWith('Entrada · ')) {
    const guests = event.slice('Entrada · '.length);
    lines.push(guests + (guests.includes(' e ') ? ' entraram' : ' entrou') + ' na partida.');
    return lines;
  }
  const descriptions = new Map([
    ['Entrada das amigas','As amigas entraram na partida.'],
    ['Roubo','Houve roubo de cartas.'],
    ['Lixo bloqueado','O Lixo foi bloqueado.'],
    ['Ás-a-Ás','Uma canastra Ás-a-Ás foi concluída.']
  ]);
  const details = event.split(' · ').map(part => {
    const gain = part.match(/^(.+) \+(\d+) pts$/);
    return gain ? gain[1] + ' somou ' + points(Number(gain[2])) + ' para a equipe.' : descriptions.get(part) || part;
  });
  lines.push(details.join(' '));
  return lines;
}

function graph(parent, state) {
  const stats = state.domRecap || state.tableMoments;
  const data = stats?.timeline || [];
  if (!data.length) return el(parent,'p','', 'A evolução aparece após a primeira jogada confirmada.');
  const box = el(parent,'div','dom-chart');
  box.dataset.moment = stats.lastMoment || '';
  const battle = state.boss;
  const domination = !!state.domRecap;
  const names = battle ? [state.teams[1].name,'Vida do chefe'] : [teamName(state,0), teamName(state,1)];
  const top = el(box,'div','dom-axis');
  const colors = {arrival:'#d6a2ff',assist:'#58ebce'};
  const max = Math.max(100,...data.map(p => Math.abs(p[1])));
  const x = i => 6 + i * 308 / Math.max(1,data.length - 1);
  const y = battle ? hp => 108 - hp * 98 / Math.max(max,battle.maxHp || 0) : value => 59 - value * 49 / max;
  const path = data.map((p,i) => (i ? 'L':'M') + x(i) + ' ' + y(p[1])).join('');
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 320 118');
  svg.setAttribute('aria-hidden','true');
  const id = 'lead' + (++chartId);
  svg.innerHTML = `<defs><linearGradient id="${id}" x2="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(1 118)"><stop offset=".5" stop-color="#ffcf77"/><stop offset=".5" stop-color="#ff778c"/></linearGradient></defs>
    ${battle ? '' : '<path d="M6 59H314" stroke="#927f8a" stroke-dasharray="3 4"/>'}
    <path d="${path}" fill="none" stroke="${battle ? '#ffcf77' : `url(#${id})`}" stroke-width="2.3" stroke-linejoin="round"/>
    ${data.map((p,i) => p[2] && (battle ? /Renascimento|Ataque final|Reforço|Fase /.test(p[2]) : !state.tableMoments || p[2].includes('Ás-a-Ás')) ? `<circle cx="${x(i)}" cy="${y(p[1])}" r="${p[5]?3.6:2.8}" fill="${colors[p[5]] || '#fff'}" stroke="#211525"/>` : '').join('')}
    <line y1="4" y2="114" stroke="#fff" opacity=".4"/><circle r="4.5" fill="#231320" stroke="white" stroke-width="2"/>`;
  box.append(svg);
  const bottom = el(box,'div','dom-axis lower');
  const scores = [bottom,top].map((axis,side) => {
    el(axis,'span','',(battle ? '' : side ? '↑ ' : '↓ ') + names[side]);
    return el(axis,'strong','');
  });
  const legend = el(box,'div','dom-time',battle?'Vida restante ao longo da batalha':'Pontos na mesa');
  for (const [tag,title] of [['arrival','Entrada'],['assist','Ajuda']]) {
    const indices = data.flatMap((p,i) => p[5] === tag ? [i] : []);
    if (!indices.length) continue;
    const btn = el(legend,'button','dom-jump','● ' + title);
    btn.style.color = colors[tag];
    btn.type = 'button';
    btn.title = tag === 'arrival' ? 'Ver a próxima entrada de amigas' : 'Ver a próxima pontuação das amigas';
    btn.setAttribute('aria-label',btn.title);
    btn.onclick = () => {
      slider.value = String(indices.find(i => i > Number(slider.value)) ?? indices[0]);
      update();
    };
  }
  const readout = el(box,'output','');
  const slider = el(box,'input','');
  slider.type = 'range';
  slider.setAttribute('aria-label',domination ? 'Percorrer o placar e os acontecimentos da partida' : 'Percorrer jogadas');
  slider.max = slider.value = String(data.length - 1);
  const update = () => {
    const i = Number(slider.value);
    const [turn,lead,event] = data[i];
    const line = svg.querySelector('line');
    line.setAttribute('x1',x(i)); line.setAttribute('x2',x(i));
    svg.lastElementChild.setAttribute('cx',x(i)); svg.lastElementChild.setAttribute('cy',y(lead));
    if (battle) {
      scores[1].textContent = lead + ' / ' + battle.maxHp + ' HP';
      scores[0].textContent = 'Fase ' + data[i][4];
      readout.textContent = 'Rodada '+data[i][3] + (event ? ' · '+event : '');
    } else {
      scores.forEach((node,side) => {
        const value = data[i][3+side];
        node.textContent = Number.isFinite(value) ? value + ' pts' : '';
      });
      top.classList.toggle('ahead', lead > 0);
      bottom.classList.toggle('ahead', lead < 0);
      if (domination) {
        const lines = dominationCaption(turn,lead,names,event);
        readout.replaceChildren(lines[0]);
        if (lines[1]) readout.append(document.createElement('br'),lines[1]);
        slider.setAttribute('aria-valuetext',lines.join(' '));
        return;
      }
      readout.textContent = (turn ? 'Turno ' + turn : 'Jogada ' + (i+1)) + ' · ' + (lead ? names[lead > 0 ? 1 : 0] + ' +' + Math.abs(lead) + ' pts' : 'Empate') + (event ? ' · ' + event : '');
    }
    slider.setAttribute('aria-valuetext', [top.textContent,bottom.textContent,readout.textContent].join(' · '));
  };
  slider.oninput = update;
  svg.onclick = e => {
    const rect = svg.getBoundingClientRect();
    slider.value = String(Math.round(((e.clientX-rect.left)*320/rect.width-6)/308*(data.length-1)));
    update();
  };
  update();
}
let chartId = 0;

export function appendClassicMoments(board,state) {
  if (!board) return;
  board.querySelector('.classic-moments')?.remove();
  const section = el(board,'details','dom-recap classic-moments');
  el(section,'summary','',state.boss ? 'Retrospectiva da batalha' : 'Retrospectiva da partida');
  appendTableRecap(section,state,appendMoments);
}

export function highestTurn(stats) {
  const run = stats?.openTurn;
  return run && run.gain > (stats.bestTurn?.gain || 0) ? run : stats?.bestTurn;
}

let activeReplay, audioSource;
export function setReplayAudio(source) { audioSource = source; }

function replayTable(parent,state,play,kind) {
  activeReplay?.close();
  const table = document.getElementById('gameSection');
  const modal = activeReplay = el(document.body,'dialog','moment-replay');
  if (table) {
    const css = getComputedStyle(table);
    modal.style.backgroundImage = 'linear-gradient(#08081655,#08081688),'+css.backgroundImage;
    modal.style.backgroundSize = 'cover,'+css.backgroundSize;
    modal.style.backgroundPosition = 'center,'+css.backgroundPosition;
  }
  modal.setAttribute('aria-label','Rever turno');
  const head = el(modal,'div','replay-heading');
  el(head,'strong','', 'REPLAY  ·  '+play.actor + (play.turn ? ' · Turno '+play.turn : '')+' · +'+play.gain+' pts');
  const close = el(head,'button','','Sair');
  close.setAttribute('aria-label','Sair do replay');
  close.type = 'button';
  close.onclick = () => modal.close();
  const field = el(modal,'div','moment-board');
  const stacks = el(modal,'div','replay-piles');
  const dock = el(modal,'div','replay-dock');
  const moves = play.moves || [{gain:play.gain,cardPoints:play.cardPoints,rows:[{
    index:play.index,kind:play.kind,faces:play.cards.map(c=>c.face),added:play.cards.flatMap((c,k)=>c.added?[k]:[])
  }]}];
  const signed = n => (n > 0 ? '+' : '') + n;
  const summary = el(dock,'div','moment-caption');
  const detail = el(dock,'div','moment-breakdown');
  const range = el(dock,'input','');
  range.type='range';
  range.min=0;
  range.max=moves.length;
  range.setAttribute('aria-label','Posição no turno');
  range.oninput = () => draw(Number(range.value),false);
  const controls = el(dock,'div','moment-controls');
  let speed=1, sound;
  const button = (text,fn) => {
    const btn = el(controls,'button','',text);
    btn.type = 'button';
    btn.onclick = fn;
    return btn;
  };
  let timer, step = -1, playing = false;
  const prev = button('‹ Anterior',()=>draw(step-1,false));
  const pause = button('Pausar',()=>draw(step === moves.length ? 0 : step,!playing));
  const next = button('Próxima ›',()=>draw(step+1,false,true));
  const rate = button('1×',()=>{
    speed = speed===4 ? .5 : speed*2;
    rate.textContent = String(speed).replace('.',',')+'×';
    if (playing) draw(step,true);
  });
  rate.setAttribute('aria-label','Velocidade de reprodução');
  function draw(i,auto,audible=false) {
    sound?.pause();
    range.value=i;
    range.setAttribute('aria-valuetext',i+' de '+moves.length);
    clearTimeout(timer);
    const sameFrame = step === i;
    step = i;
    playing = auto && i < moves.length;
    prev.disabled = !i;
    next.disabled = i === moves.length;
    pause.textContent = playing ? 'Pausar' : next.disabled ? 'Repetir' : 'Continuar';
    if (playing) timer = setTimeout(() => {
      if (modal.isConnected && modal.open) draw(i+1,true,true);
    }, (i ? 2600 : 1500)/speed);
    if (sameFrame) return;
    const move = moves[i-1];
    const board = play.board.map(team=>team.slice());
    const categories = play.board.map((team,side)=>team.map((_,k)=>play.categories?.[side]?.[k]));
    let total = 0;
    for (let j=0;j<i;j++) {
      for (const row of moves[j].rows) {
        board[play.side][row.index] = row.faces;
        categories[play.side][row.index] = row.kind;
      }
      total += moves[j].gain;
    }
    summary.textContent = 'Antes do turno · Pontos na mesa';
    detail.textContent = 'As cartas que entram aparecem em dourado.';
    if (move) {
      const label = move.type === 'meldMoveWild' ? 'Coringa reposicionado' : move.rows.map(r=>kinds[r.kind]).join(' + ');
      summary.textContent = 'Jogada '+i+' de '+moves.length+' · '+label+' · '+signed(move.gain)+' pts';
      const bonus = move.gain - move.cardPoints;
      detail.textContent = signed(move.cardPoints)+' das cartas'+(bonus ? ' · '+signed(bonus)+' de bônus' : '')+
        ' · Turno '+signed(total)+' pts';
    }
    if (audible && move) {
      const award=move.rows.find(r=>r.award ?? (r.kind!=='simple' && move.gain>move.cardPoints));
      sound = audioSource?.(award?.kind);
      if (sound) sound.play().catch(()=>{});
    }
    stacks.replaceChildren();
    const info = move?.piles || play.piles;
    if (info) {
      const stock = el(stacks,'div','');
      el(stock,'div',info.stock ? 'carta mini back back-red' : 'replay-empty');
      el(stock,'small','','Monte · '+info.stock);
      const discard = el(stacks,'div','');
      if (info.top) replayCard(discard,info.top);
      else el(discard,'div','replay-empty');
      el(discard,'small','','Lixo · '+info.discard);
    }
    modal.querySelector('.floating-score')?.remove();
    field.replaceChildren();
    if (state.boss) {
      const hp = move?.hp ?? play.hp;
      detail.textContent = (move ? damageText(move)+' · ' : '') + 'Chefe · '+hp+' HP';
    }
    for (const side of (state.boss ? [0] : [0,1])) {
      const active = side === play.side;
      const panel = el(field,'div',active?'moment-team active':'moment-team');
      const heading = el(panel,'div','moment-head',teamName(state,side));
      if (info?.dead?.length) el(heading,'small','','Mortos · '+(info.dead[side]||0));
      el(heading,'b','',play.scores[side] + (active ? total : 0));
      if (!board[side].length) el(panel,'small','', 'Sem jogos na mesa');
      board[side].forEach((game,index)=>{
        const changed = active && move?.rows.find(r=>r.index===index);
        showReplayMeld(panel,game,categories[side][index],changed,speed);
      });
    }
    const row = field.querySelector('.changed');
    if (row) {
      row.scrollIntoView({block:'nearest',inline:'nearest'});
      if (move.gain > 0 && !lite()) {
        const rect = row.getBoundingClientRect();
        const score = row.closest('.moment-team').querySelector('.moment-head b');
        const target = score.getBoundingClientRect();
        const x = rect.left+rect.width/2, y = rect.top+rect.height/2;
        const points = el(modal,'div','floating-score','+'+move.gain);
        Object.assign(points.style,{left:x+'px',top:y+'px'});
        const timing = {delay:400/speed,duration:1200/speed,fill:'both'};
        points.animate([
          {transform:'translate(-50%,-20%) scale(.65)',opacity:0},
          {transform:'translate(-50%,-70%) scale(1)',opacity:1,offset:.22},
          {transform:'translate(-50%,-90%)',opacity:1,offset:.5},
          {transform:'translate('+(target.left-x)+'px,'+(target.top-y)+'px) scale(.5)',opacity:0}
        ],timing).finished.then(()=>points.remove(),()=>{});
        score.animate([{color:'#4ade80',transform:'scale(1.2)'},{transform:'scale(1)'}],
          {delay:1440/speed,duration:300/speed});
      }
    }
  }
  modal.onclose = () => {
    clearTimeout(timer);
    sound?.pause();
    modal.remove();
    if (activeReplay===modal) activeReplay=null;
  };
  modal.showModal();
  draw(0,!lite());
}

function showReplayMeld(panel,game,kind,change,speed) {
  const row = el(panel,'div',change?'moment-meld changed':'moment-meld');
  const stack = kind==='asas';
  const closed = kind && kind!=='simple' && !stack;
  const cards = el(row,'div',stack?'replay-cards asas-stack':'replay-cards');
  const animate = change && !lite();
  const last = game.length-1;
  const slots = closed ? last-1 : last;
  row.style.setProperty('--spread',stack ? 1.12 : 1+slots*.36);
  game.forEach((code,k)=>{
    const fresh = change && change.added.includes(k);
    if (stack && k<last) {
      if (k<last-5) return;
      const back = el(cards,'div','carta mini back '+(/b(![vc]?)?$/.test(code)?'back-blue':'back-red'));
      back.style.setProperty('--stack-step',k-last+5);
      return;
    }
    const card = replayCard(cards,code,fresh?'fresh':'');
    if (stack) {
      card.classList.add('asas-top');
      card.style.setProperty('--stack-step',5);
      if (animate) card.animate([{translate:'55% -18%',rotate:'14deg',opacity:0},{translate:'0 0',rotate:'0deg',opacity:1}],
        {duration:460/speed,fill:'backwards',easing:'ease-out'});
    } else if (closed && k===last) {
      card.classList.add('canastra-fechada');
      if (animate) card.animate([{rotate:'-90deg',translate:'20% -35%',opacity:0},{rotate:'4deg',opacity:1,offset:.8},{rotate:'0deg',translate:'0 0'}],
        {delay:200/speed,duration:420/speed,fill:'backwards',easing:'ease-out'});
    } else {
      card.style.left='calc((100% - var(--rw)) * '+(k/Math.max(1,slots))+')';
      if (fresh) card.style.animationDelay = k*20/speed+'ms';
    }
  });
  if (stack) el(cards,'span','asas-stack-count',game.length+' cartas');
  if (closed || stack) el(row,'span','meld-tag '+kind,kinds[kind]);
}

export function appendMoments(table, state) {
  const stats = state.domRecap || state.tableMoments;
  const play = highestTurn(stats) || stats?.bestPlay;
  if (play) {
    const box = el(table,'div','dom-best');
    el(box,'strong','', (play.moves ? (state.boss ? 'Melhor turno em pontos de mesa' : 'Turno de maior pontuação') : 'Jogada anterior') + ' · +' + play.gain + ' pts');
    const kind = play.moves ? play.moves.length + (play.moves.length === 1 ? ' jogada' : ' jogadas') : kinds[play.kind];
    el(box,'div','',play.actor + (play.turn ? ' · Turno ' + play.turn : '') + ' · ' + kind);
    if (play.board) {
      const bonus = play.gain - play.cardPoints;
      const margin = play.scores[play.side] - play.scores[1-play.side];
      if (!state.boss && margin < 0 && margin + play.gain > 0) el(box,'div','moment-swing','Virada · '+(-margin)+' pts atrás → '+(margin+play.gain)+' pts à frente');
      el(box,'small','', '+' + play.cardPoints + ' das cartas' + (bonus ? ' · ' + (bonus>0?'+':'') + bonus + ' de bônus incremental' : ''));
      if (state.boss) el(box,'div','moment-swing', damageText(play));
      const button = el(box,'button','', play.moves ? '↻ Rever turno' : '↻ Rever jogada');
      button.type = 'button';
      button.onclick = () => replayTable(box,state,play,kind);
    } else {
    const strip = el(box,'div','dom-strip');
    const cards = play.cards.map(c => el(strip,'span',(c.added?'added ':'') + (/[♥♦]/.test(c.face)?'red ':'') + (c.stolen?'stolen':''),c.face.replace(/([♥♦♠♣])$/, '\n$1')));
    el(box,'small','', 'Registro anterior · Cartas adicionadas em dourado.');
    const button = el(box,'button','', '↻ Rever jogada');
    button.type = 'button';
    button.onclick = () => {
      let delay = 100;
      cards.forEach((node,i) => {
        node.getAnimations().forEach(a => a.cancel());
        if (!play.cards[i].added) return;
        node.animate(lite() ? [{opacity:.2},{opacity:1}] : [{opacity:0,transform:'translateY(14px) rotate(-6deg)'},{opacity:1,transform:'none'}],
          {duration:lite()?200:320, delay:lite()?0:delay, fill:'backwards',easing:'ease-out'});
        delay += 90;
      });
    };
  }
    }
  if (stats?.timeline?.length) {
    const details = el(table,'details','dom-evolution');
    el(details,'summary','', state.domRecap ? 'Evolução da Dominação' : state.boss ? 'Evolução da batalha' : 'Evolução do placar');
    graph(details,state);
  }
}

const crownArt = '<svg viewBox="0 0 60 48" aria-hidden="true"><path fill="#edaa45" d="M4 9l15 11L30 3l11 17L56 9l-6 27H10zM10 39h40v5H10z"/><path fill="#ffdf92" d="M4 9l15 11 11-17 11 17 15-11-16 23H20z"/><path fill="#882640" d="M30 15l5 8-5 7-5-7z"/></svg>';
let crowned = false;
let session, seen, banner, dialog, chartState, expire, edge;
function clearBanner() {
  clearTimeout(expire);
  banner?.remove();
  edge?.remove();
  banner = null;
}
export function resetMoments() {
  crowned = false;
  clearBanner();
  activeReplay?.close();
  dialog?.remove();
  dialog = chartState = session = seen = null;
}

function coronation(state, sound) {
  clearBanner();
  const anchor = document.querySelector('#teamPanel2 .player-identity-chip') || document.getElementById('teamPanel2');
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  banner = el(document.body,'div','dom-coronation');
  banner.setAttribute('role','status');
  const title = el(banner,'strong','',state.players[1].name);
  el(title,'small','','Seis coroas • Falência absoluta');
  const radius = Math.min(150,innerWidth*.34,innerHeight*.32);
  for (let i=0;i<6;i++) {
    const angle = i*Math.PI/3;
    const token = el(banner,'i','');
    token.innerHTML = crownArt;
    const start = 'translate('+Math.cos(angle)*radius+'px,'+Math.sin(angle)*radius+'px)';
    token.animate([{opacity:0,transform:start+' scale(.5)'},{opacity:1,transform:start,offset:.32},
      {opacity:1,offset:.8},{opacity:0,transform:'scale(.6)'}],{duration:570,fill:'both',easing:'ease-in'});
  }
  const crown = el(banner,'i','dom-royal');
  crown.innerHTML = crownArt;
  const target = 'translate('+(rect.left+rect.width/2-innerWidth/2)+'px,'+(rect.top-innerHeight/2-6)+'px) scale(.24)';
  crown.animate([{opacity:0,transform:'scale(.3)'},{opacity:1,transform:'scale(1.12)',offset:.17},
    {transform:'scale(1)',opacity:1,offset:.28},{transform:'scale(1)',opacity:1,offset:.65},
    {transform:target,opacity:1}],{delay:450,duration:1400,fill:'both',easing:'ease-in-out'});
  title.animate([{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.84},{opacity:0}],{delay:540,duration:990,fill:'both'});
  banner.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.9},{opacity:0}],{duration:2000,fill:'both'});
  expire = setTimeout(clearBanner,2010);
  sound?.(false,6);
}

function presentControl(change, state, sound) {
  clearBanner();
  const reduced = lite();
  const {broken,level,side,points} = change;
  const anchor = document.getElementById('teamPanel' + (side+1));
  if (!anchor) return;
  const panel = anchor.closest('.grow') || anchor;
  // The evolving frame already announces the new level in this space.
  if (!broken && panel.querySelector('.brasao-dominacao')) {
    if (!reduced) sound?.(false,level);
    return;
  }
  banner = el(panel,'div','dom-ceremony' + (broken?' broken':''));
  banner.setAttribute('role','status');
  const crown = el(banner,'div','dom-crown');
  for (const side of ['left','right']) {
    const half = el(crown,'i',side);
    half.innerHTML = crownArt;
  }
  const copy = el(banner,'div','');
  el(copy,'strong','',broken?'Resistência!':levels[level]);
  el(copy,'div','',state.players[side].name + (broken?' reduziu a diferença em ':' · +') + points + ' pts');
  if (!reduced) {
    if (broken) {
      for (const [i,node] of [...crown.children].entries()) {
        const sign = i ? 1 : -1;
        node.animate([{transform:'none'},{transform:'translate('+sign*5+'px,4px) rotate('+sign*21+'deg)'}],{delay:290,duration:380,fill:'forwards',easing:'ease-out'});
      }
      for (let i=0;i<6;i++) {
        const shard = el(crown,'b','');
        shard.animate([{opacity:1},{transform:'translate('+(i-2.5)*9+'px,'+(18+i%3*6)+'px) rotate(150deg)',opacity:0}],{delay:300,duration:430,fill:'both'});
      }
    } else {
      edge = el(panel,'div','dom-edge');
      Object.assign(edge.style,{position:'absolute',top:'0',left:'0',width:'100%'});
      el(edge,'i','').animate([{transform:'translateX(-100%)'},{transform:'translateX(340%)'}],{duration:740,fill:'both'});
      crown.animate([{transform:'scale(.4) translateY(10px)'},{transform:'scale('+(1.08+level*.035)+')',offset:.65},{transform:'none'}],{duration:450});
      el(banner,'i','dom-glint').animate([{transform:'translateX(-100%)'},{transform:'translateX(100%)'}],{duration:650,fill:'both'});
    }
    sound?.(broken,level);
  }
  banner.animate([{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.85},{opacity:0}],{duration:2050,fill:'forwards'});
  expire = setTimeout(clearBanner,2100);
}

export function syncMoments(state, sound) {
  const cluster = document.querySelector('#teamPanel2 .title-score-cluster');
  let button = cluster?.querySelector('.dom-chart-open');
  if (state?.mode !== '1x1_dominacao' || state.finished || window.isClosingGame) {
    button?.remove();
    if (session != null) resetMoments();
    return;
  }
  const key = state.friendGameId || state.matchStartedAt || 'local';
  const control = state.domRecap?.control;
  if (key !== session) {
    resetMoments();
    session = key;
    crowned = controlLevel(Math.max(0,state.domRecap?.peak || 0),state) === 6;
    seen = control?.id;
  }
  if (cluster && !button) {
    button = el(cluster,'button','dom-chart-open');
    button.type = 'button';
    button.title = 'Evolução da Dominação';
    button.setAttribute('aria-label',button.title);
    button.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 3v14h16M5 12l4-5 4 3 5-7" stroke="currentColor" fill="none" stroke-width="1.8"/></svg>';
    button.onclick = e => {
      e.stopPropagation();
      dialog = el(document.body,'dialog','friend-reward-preview');
      const form = el(dialog,'form','');
      form.method = 'dialog';
      el(form,'strong','',button.title);
      el(form,'button','', 'Fechar');
      graph(dialog,chartState);
      dialog.onclose = () => { dialog?.remove(); dialog = null; };
      dialog.showModal();
    };
  }
  if (dialog && (dialog.lastElementChild.dataset.moment || '') !== (state.domRecap?.lastMoment || '')) {
    dialog.lastElementChild.remove();
    graph(dialog,state);
  }
  chartState = state;
  // Wait for DevTools to release its temporary transaction lock before
  // consuming the new control event. An explicit pause still suppresses it.
  if (state.debugPaused && state.debugMutationFreezeId && state.lastAction?.type !== 'undoMove' && !state.pause?.paused) return;
  if (state.lastAction?.type === 'undoMove' || state.debugPaused || state.pause?.paused) {
    seen = control?.id;
    clearBanner();
    return;
  }
  if (!control || control.id === seen) return;
  seen = control.id;
  const change = controlChange(control.from,control.lead,state);
  if (document.visibilityState === 'hidden') return;
  if (control.from * control.lead < 0) clearBanner();
  if (!change) return;
  if (!change.broken && change.side === 1 && change.level === 6 && !crowned && control.firstCrown) {
    crowned = true;
    if (!lite()) return coronation(state,sound);
  }
  presentControl(change,state,sound);
}
