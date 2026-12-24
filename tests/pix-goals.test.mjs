import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordPix, calculatePix } from '../js/game/pix-goals.js';

const classify = kind => ({kind});
const start = () => ({isBetting:true, turnNumber:1, deadChunksTaken:[0,0],
  teams:[{melds:[],total:0,score:0},{melds:[],total:0,score:0}]});
const scores = g => g.teams.map(team => ({team,total:team.total,score:team.score}));
function change(game,patch) {
  const next = structuredClone(game);
  patch(next);
  recordPix(next,game,scores,classify);
  return next;
}

test('Pix usa os patamares atuais, agrupando Ás-a-Ás, Chuva e Mortos',()=>{
  let g=start();
  for (const [i,delta] of [300,400,500,1500].entries()) {
    g=change(g,s=>{
      s.teams[0].melds.push('asas');
      s.teams[0].total+=1100;
      if (i===3) s.deadChunksTaken[0]=2;
    });
    assert.equal(g.pixGoals.events.find(e=>e.label.includes('Ás-a-Ás')).delta,delta);
    assert.equal(g.pixGoals.hint,[0,0,200,300][i]);
  }
  assert.deepEqual(g.pixGoals.events.map(e=>e.delta),[900,1500,200,1200]);
  assert.equal(g.pixGoals.events[0].tier,3);
  assert.equal(g.pixGoals.frame.value,Math.round(100*calculatePix(classify,4400,0,g.teams[0].melds,[],2,false,0,0,g,4400).total));
  assert.deepEqual(change(g,()=>{}).pixGoals.events,[]);
});

test('Pix registra a perda de duas condições, ignora variações e só confirma vitória no fim',()=>{
  const g=change(start(),s=>{s.teams[0].total=500;s.teams[1].score=-200;});
  const h=change(g,s=>{s.teams[1].score=-50;s.teams[1].total=10;});
  assert.deepEqual(h.pixGoals.events,[]);
  const end=change(h,s=>{s.teams[1].score=120;s.teams[1].melds.push('limpa');s.deadChunksTaken[1]=1;});
  assert.deepEqual(end.pixGoals.events.map(e=>e.delta),[-1000,-800,-250]);
  const done=change(end,s=>{s.finished=true;});
  assert.equal(done.pixGoals.frame.leader,1);
  assert.deepEqual(done.pixGoals.events,[]);
  assert.deepEqual(done.pixGoals.history.slice(-3).map(e=>e.delta),[1500,1000,800]);
  assert.equal(done.pixGoals.recovery[1],done.pixGoals.peak[0]);
});

test('Pix não atribui conquistas à outra equipe na virada e não grava no undo, Chefes ou sem aposta',()=>{
  const g=change(start(),s=>{s.teams[0].total=30;s.teams[1].melds.push('asas');});
  assert.equal(g.pixGoals.events[0].side,1);
  const h=change(g,s=>{s.teams[1].total=1000;});
  assert.deepEqual(h.pixGoals.events,[]);
  for (const patch of [{isBetting:false},{boss:{id:'nemesis'}},{lastAction:{type:'undoMove'}}])
    assert.equal(change(start(),s=>Object.assign(s,patch)).pixGoals,undefined);
});

test('Pix limita a série e mantém o valor final e o pico',()=>{
  let g=start();
  for (let i=1;i<=600;i++) g=change(g,s=>{s.turnNumber++;s.teams[0].total=i;});
  assert.ok(g.pixGoals.points.length<=256);
  assert.equal(g.pixGoals.points.at(-1)[1],3900);
  assert.equal(g.pixGoals.peak[0],3900);
});

test('Falência usa a vantagem na mesa, sem teto, só para o vencedor',()=>{
  for(const [friend,limit] of [[false,4000],[true,8000]]) {
    const game={...start(),mode:'1x1_dominacao',dominationOptions:{friend}};
    const at = (lead,score)=>change(game,s=>{
      s.finished=true;
      s.teams[0].total=lead;
      s.teams[0].score=score;
    }).pixGoals.frame.sides[0].bankruptcy;
    assert.equal(at(limit-1,limit+99),0);
    assert.equal(at(limit,limit-50),500);
    assert.equal(at(limit+1375,limit),1875);
    assert.equal(at(limit+3001,limit),3501);
    assert.equal(at(limit,0),0);
    assert.equal(at(limit,-1),0);
  }
});

test('Falência anima ao cruzar a meta, atualiza em silêncio e sai ao perder a coroa',()=>{
  const g=change(start(),s=>{s.teams[1].total=4000;});
  assert.equal(g.pixGoals.events[0].delta,500);
  const h=change(g,s=>{s.teams[1].total+=100;});
  assert.deepEqual(h.pixGoals.events,[]);
  const end=change(h,s=>{s.teams[0].total=110;});
  assert.equal(end.pixGoals.events[0].delta,-600);
});

test('DevTools: o segundo salvamento do encerramento não repete os bônus',()=>{
  const done=change(start(),s=>{
    s.teams[0].total=245;
    s.teams[0].score=-110; // 45 pontos à frente de -155 no acerto
    s.teams[1].total=200;
    s.teams[1].score=-155;
    s.finished=true;
  });
  const resumed=change(done,s=>{s.debugPaused=false;});
  assert.deepEqual(resumed.pixGoals.history.map(entry=>entry.label),['Vitória','Humilhação','Adversário sem Morto']);
  assert.equal(resumed.pixGoals.frame.value,4120);
  assert.equal(resumed.pixGoals.seq,done.pixGoals.seq);
});

test('DevTools do Dominador apresenta o evento confirmado antes de liberar a pausa',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const action=src.slice(src.indexOf('async function performDominationDevOperation'),src.indexOf('window.debugSetFriends ='));
  const state={...start(),mode:'1x1_dominacao',friendRevision:0};
  const presented=[];
  const noop=()=>{};
  const deps={state,isDebugMode:true,window:{devToolsMutationActive:true,gameSessionId:1},
    newActionId:()=>1,stopTurnTimer:noop,renderAll:noop,startTurnTimerIfNeeded:noop,
    scheduleDominationFriend:noop,showMessage:noop,playRemoteAction:async()=>{},playPixCue:noop,
    syncPix:g=>presented.push(g.pixGoals.events.map(e=>e.label)),
    saveFriendOperation:async operation=>{
      const latest=structuredClone(state);
      if(!operation(latest))return null;
      recordPix(latest,state,scores,classify);
      latest.friendRevision++;
      return {state:latest};
    }};
  const run=new Function(...Object.keys(deps),'let friendOperationPending,ignoreOwnActionId,localUndoStack;'+action+';return performDominationDevOperation;')(...Object.values(deps));
  await run(()=>null);
  await run(g=>{g.teams[1].melds.push('asas');g.teams[1].total=1125;return {type:'dominatorBonus'};});
  assert.deepEqual(presented,[['1ª Ás-a-Ás']]);
});
