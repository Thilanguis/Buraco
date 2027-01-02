import { resultFor } from './match-history.js';

const bosses = {boss_banker:'Banqueiro',boss_dominadora:'Dominadora',boss_matriarca:'Matriarca',boss_dimitrescu:'Dimitrescu',boss_nehelenia:'Nehelenia',boss_nemesis:'Nemesis'};
const goals = [
  ['clean','Perfeccionista','100 canastras limpas',100,'♣','Bronze'],
  ['royal','Realeza','50 canastras reais',50,'♛','Ouro'],
  ['streak','Implacável','10 vitórias seguidas',10,'⚡','Diamante'],
  ['bosses','Colecionador de Almas','Vença os seis chefes',6,'♠','Diamante'],
  ['crowns','Falência Histórica','Alcance seis coroas na Dominação',1,'♚','Ouro'],
  ['steals','Mãos Leves','25 roubos perfeitos',25,'♦','Prata']
];
const records = {score:'Pontuação final',lead:'Maior vantagem na mesa',turn:'Melhor turno da equipe',count:'Canastras em uma partida',fast:'Vitória mais rápida',streak:'Vitórias seguidas'};
const fmt = (k,v)=>v==null?'—':k==='fast'? Math.floor(v/60)+'min '+v%60+'s':v.toLocaleString('pt-BR')+(['score','lead','turn'].includes(k)?' pts':'');
const valid = (m,uid)=>m.category!=='test' && resultFor(m,uid)!=='unknown';
export function career(matches,uid) {
  const values={clean:0,royal:0,streak:0,bosses:0,crowns:0,steals:0};
  const best={}, wins=new Map();
  let streak=0,played=0;
  const high=(key,n)=>{if(Number.isFinite(n)) best[key]=Math.max(best[key]??n,n);};
  for(const m of [...matches].sort((a,b)=>a.finishedAt-b.finishedAt)) {
    if(!valid(m,uid)) continue;
    const side=m.participants.find(p=>p.uid===uid).teamId;
    const team=m.teams.find(t=>t.id===side);
    const win=resultFor(m,uid)==='win';
    played++;
    streak=win?streak+1:0;
    high('streak',streak);
    if(win && m.durationSeconds>0) best.fast=Math.min(best.fast??Infinity,m.durationSeconds);
    if(win && Object.hasOwn(bosses,m.mode)) wins.set(m.mode,(wins.get(m.mode)||0)+1);
    if(m.career?.gains?.[side]>0) high('turn',m.career.gains[side]);
    if(m.mode.startsWith('boss_')) continue;
    high('score',team?.score);
    const c=team?.canastras;
    if(c) {
      values.clean+=c.limpa||0;
      values.royal+=c.real||0;
      high('count',Object.values(c).reduce((a,b)=>a+b,0));
    }
    const lead=m.career?.peaks?.[side];
    high('lead',lead);
    if(m.mode==='1x1_dominacao' && side===1) {
      values.steals+=m.career?.perfect||0;
      if(m.career?.sixCrowns) values.crowns=1;
    }
  }
  values.streak=best.streak||0;
  values.bosses=wins.size;
  const medals=goals.map(([id,title,hint,max,icon,tier])=>({id,title,hint,max,icon,tier,n:values[id],won:values[id]>=max}));
  const favorite=[...wins].sort((a,b)=>b[1]-a[1])[0];
  return {medals,best,played,earned:medals.filter(x=>x.won),favorite:favorite?bosses[favorite[0]]+' × '+favorite[1]:'—'};
}

function add(parent,tag,cls,text) {
  const el=document.createElement(tag);
  el.className=cls;
  if(text!=null) el.textContent=text;
  parent.append(el);
  return el;
}
const key=uid=>'buraco.career.v1.'+uid;
function settings(uid) {
  try {return JSON.parse(localStorage.getItem(key(uid)))||{};} catch {return {};}
}
const frames=['Bronze','Prata','Ouro','Diamante'];
function look(uid,data) {
  const prefs=settings(uid);
  const frame=frames.slice(0,1+Math.floor(data.earned.length/2)).includes(prefs.frame)?prefs.frame:frames[Math.floor(data.earned.length/2)];
  const title=data.earned.find(m=>m.id===prefs.title)?.title || 'Cartomante';
  return {title,frame};
}
function dress(uid,data) {
  const {title,frame}=look(uid,data);
  for(const target of document.querySelectorAll('.account-avatar,.profile-monogram')) target.dataset.frame=frame;
  const label=document.querySelector('.account-welcome');
  if(label && data.earned.length) label.textContent='Meu perfil · '+title;
}
let historyOwner, confirmedRows=[], pendingAwards, announced;
export function syncCareer(uid,rows,confirmed) {
  if(historyOwner!==uid) {
    historyOwner=uid;
    confirmedRows=[];
    announced=null;
  }
  if(!confirmed) return;
  confirmedRows=rows;
  dress(uid,career(rows,uid));
  pendingAwards?.();
}
export const playerLook=(uid,rows)=>look(uid,career(rows,uid));
export function mountCareer(host,account,rows,confirmed) {
  if(host._rows===rows && host._confirmed===confirmed) return;
  host._rows=rows;
  host._confirmed=confirmed;
  const {uid,name}=account;
  const data=career(rows,uid);
  const prefs=settings(uid);
  const earned=data.earned;
  const open=host.open;
  host.replaceChildren();
  const header=add(host,'summary','', '♠  Minha carreira');
  add(header,'span','',earned.length+' / 6 medalhas');
  const body=add(host,'div','career-body');
  if(!confirmed) add(body,'p','career-note','Histórico parcial. Os resultados podem mudar.');
  const card=add(body,'button','career-card');
  card.type='button';
  card.setAttribute('aria-label','Virar carta de jogador');
  card.setAttribute('aria-pressed','false');
  const inner=add(card,'span','career-inner');
  const front=add(inner,'span','career-face');
  add(front,'small','','BURACO   /   NÍVEL '+(1+earned.length));
  const parts=name.trim().split(/\s+/);
  add(front,'b','career-initials',(parts[0][0]+(parts.length>1?parts.at(-1)[0]:'')).toUpperCase());
  add(front,'strong','',name);
  const title=add(front,'span','career-title');
  const pins=add(front,'span','career-pins');
  const back=add(inner,'span','career-face career-back');
  add(back,'strong','','Meu jogo');
  add(back,'span','',data.played+' partidas');
  add(back,'span','',(data.best.streak||0)+' vitórias seguidas');
  add(back,'span','','Recorde de pontos');
  add(back,'strong','',fmt('score',data.best.score));
  add(back,'span','','Chefe mais derrotado');
  add(back,'strong','',data.favorite);
  card.onclick=()=>card.setAttribute('aria-pressed',String(card.getAttribute('aria-pressed')!=='true'));
  card.onpointermove=e=>{
    if(e.pointerType==='touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r=card.getBoundingClientRect();
    card.style.setProperty('--shine',Math.round(100*(e.clientX-r.left)/r.width)+'%');
  };
  add(body,'small','career-note','Toque para virar a carta');
  const controls=add(body,'div','career-controls');
  const favorites=new Set(earned.filter(m=>prefs.pins?.includes(m.id)).map(m=>m.id));
  if(!Array.isArray(prefs.pins)) earned.slice(0,3).forEach(m=>favorites.add(m.id));
  function paint(save=false) {
    if(save) {
      prefs.pins=[...favorites];
      try {localStorage.setItem(key(uid),JSON.stringify(prefs));} catch {note.textContent='Não foi possível salvar neste dispositivo.';}
    }
    const style=look(uid,data);
    card.dataset.frame=style.frame;
    title.textContent=style.title;
    pins.textContent=earned.filter(m=>favorites.has(m.id)).map(m=>m.icon).join('   ')||'♠   ♥   ♦   ♣';
    dress(uid,data);
  }
  function select(label,field,opts,current) {
    const group=add(controls,'label','',label);
    const input=add(group,'select','');
    for(const [value,text,locked] of opts) {
      const opt=add(input,'option','',text);
      opt.value=value;
      opt.disabled=!!locked;
    }
    input.value=current;
    input.disabled=!confirmed;
    input.onchange=()=>{prefs[field]=input.value;paint(true);};
  }
  select('Moldura','frame',frames.map((f,i)=>[f,f+(earned.length<i*2?' · '+i*2+' medalhas':''),earned.length<i*2]),look(uid,data).frame);
  select('Título','title',[['','Cartomante'],...earned.map(m=>[m.id,m.title])],earned.some(m=>m.id===prefs.title)?prefs.title:'');
  const note=add(body,'p','career-note','A cada medalha, um nível. Escolha até três medalhas para sua carta neste dispositivo.');
  const grid=add(body,'div','career-grid');
  for(const m of data.medals) {
    const tile=add(grid,'button','career-medal');
    tile.type='button';
    tile.disabled=!m.won||!confirmed;
    tile.dataset.frame=m.tier;
    tile.setAttribute('aria-pressed',String(favorites.has(m.id)));
    add(tile,'b','',m.icon);
    add(tile,'small','',m.tier);
    add(tile,'strong','',m.title);
    add(tile,'span','',m.hint);
    const meter=add(tile,'progress','');
    meter.max=m.max;meter.value=m.n;
    add(tile,'small','',m.won?'✓ Conquistada':m.n+' / '+m.max);
    tile.onclick=()=>{
      if(favorites.has(m.id)) favorites.delete(m.id);
      else if(favorites.size<3) favorites.add(m.id);
      else {note.textContent='Desmarque uma das três medalhas antes de escolher outra.';return;}
      tile.setAttribute('aria-pressed',String(favorites.has(m.id)));
      note.textContent=favorites.size+' de 3 medalhas em destaque.';
      paint(true);
    };
  }
  add(body,'h3','','Recordes pessoais');
  for(const [id,label] of Object.entries({...records,favorite:'Chefe mais derrotado'})){
    const line=add(body,'div','career-line',label);
    add(line,'strong','',id==='favorite'?data.favorite:fmt(id,data.best[id]));
  }
  add(body,'p','career-note','Inclui bots e exclui testes. Pontos e canastras são da equipe em mesas competitivas. Turnos, vantagem, coroas e roubos contam desde a atualização.');
  paint();
  host.open=open;
}

export function newMedals(rows,uid,matchId) {
  const match=rows.find(m=>m.matchId===matchId);
  if(!match || !valid(match,uid)) return [];
  const previous=rows.filter(m=>m.finishedAt<match.finishedAt);
  const owned=new Set(career(previous,uid).earned.map(m=>m.id));
  return career([...previous,match],uid).earned.filter(m=>!owned.has(m.id));
}

// The result panel and the confirmed history snapshot can arrive in either order.
export function mountMedals(parent,id,uid,sound) {
  pendingAwards=null;
  if(!parent || !uid) return;
  parent.querySelector('.career-awards')?.remove();
  const section=add(parent,'div','career-awards');
  parent.prepend(section);
  section.hidden=true;
  section.setAttribute('role','status');
  pendingAwards=()=>{
    if(!section.isConnected) { pendingAwards=null; return; }
    if(uid!==historyOwner || !confirmedRows.some(m=>m.matchId===id)) return;
    pendingAwards=null;
    const medals=newMedals(confirmedRows,uid,id);
    if(!medals.length) return;
    for(const m of medals) {
      const tile=add(section,'div','career-award');
      tile.dataset.frame=m.tier;
      add(tile,'b','',m.icon);
      add(tile,'small','','Nova medalha · '+m.tier);
      add(tile,'strong','',m.title);
      add(tile,'span','',m.hint);
    }
    section.hidden=false;
    if(announced!==id) {
      announced=id;
      section.classList.add('is-new');
      sound?.();
    }
  };
  pendingAwards();
}

// Preserve teams when seats change. Never match two human players by nickname.
export function priorMeetings(rows,uid,game) {
  function lineup(players) {
    const me=players.find(p=>(p.accountUid||p.uid)===uid);
    if(!me) return null;
    const groups=[];
    for(const p of players) {
      const id=p.accountUid||p.uid||(p.bot||/bot/i.test(p.name)?'bot:'+p.name:null);
      if(!id) return null;
      groups.push((p.teamId===me.teamId?'home:':'away:')+id);
    }
    return JSON.stringify(groups.sort());
  }
  const key=lineup(game.players);
  if(!key) return [];
  return rows.filter(m=>m.mode===game.mode && valid(m,uid) && lineup(m.participants)===key)
    .sort((a,b)=>b.finishedAt-a.finishedAt);
}
export function showRivalry(game,uid) {
  const root=document.getElementById('gameSection');
  if(!uid || uid!==historyOwner || !root || game.historyTest || game.debugScenario?.active) return;
  const matches=priorMeetings(confirmedRows,uid,game);
  if(!matches.length) return;
  const me=game.players.find(p=>p.accountUid===uid);
  if(!me) return;
  const names=home=>game.players.filter(p=>(p.teamId===me.teamId)===home).map(p=>p.name).join(' + ');
  const results=matches.map(m=>resultFor(m,uid));
  const wins=results.filter(x=>x==='win').length, losses=results.filter(x=>x==='loss').length;
  const draws=matches.length-wins-losses;
  root.querySelector('.career-intro')?.remove();
  const card=add(root,'div','career-intro');
  card.dataset.frame=playerLook(uid,confirmedRows).frame;
  add(card,'small','',game.boss?'Histórico contra o chefe':'Confrontos anteriores');
  const versus=add(card,'div','rival-versus');
  add(versus,'span','',names(true));
  add(versus,'b','',wins+' × '+losses);
  add(versus,'span','',bosses[game.mode]||names(false));
  const recent=add(card,'div','rival-recent');
  if(draws) add(recent,'small','',draws+(draws===1?' empate':' empates'));
  for(const result of results.slice(0,5).reverse())
    add(recent,'span',result,{win:'V',draw:'E',loss:'D'}[result]);
  setTimeout(()=>card.remove(),3100);
}
