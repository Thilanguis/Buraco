import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pixTier, settlementPix, pixMilestones, recordPix, calculatePix } from '../js/game/pix-goals.js';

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
    assert.equal(g.pixGoals.from[0].ace,i);
    assert.equal(g.pixGoals.from[0].rain,i);
    assert.equal(g.pixGoals.frame.sides[0].a,i+1);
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
  assert.deepEqual(presented,[['1ª Ás-a-Ás','Diferença · 1/6 coroas']]);
});

test('Falência detalha o limite da mesa e cada centavo excedente',()=>{
  const game = {...start(),mode:'1x1_dominacao'};
  const bonus = lead=>calculatePix(classify,lead,0,[],[],1,true,0,0,game,lead,1).b;
  assert.equal(bonus(7999).bankruptcy,0);
  const b = bonus(11250);
  assert.equal(b.bankruptcy,37.5);
  const [goal] = pixMilestones(game,b,1);
  assert.equal(goal.max,8000);
  assert.match(goal.steps.at(-1)[1],/32,50/);
  game.dominationOptions={friend:false};
  assert.equal(pixMilestones(game,bonus(4000),1)[0].max,4000);
  assert.equal(bonus(4000).bankruptcy,5);
});

test('Roubo Perfeito paga por conquista e Turno Lendário uma vez, sem transferir bônus ao adversário',()=>{
  const g={...start(),mode:'1x1_dominacao',domRecap:{perfect:0,pixBest:[0,1499]}};
  g.teams.forEach((t,id)=>Object.assign(t,{id,total:id*2500,score:id*2500}));
  const settle = game=>settlementPix(game,scores(game).sort((a,b)=>b.score-a.score),classify);
  const next=change(g,x=>{x.domRecap.perfect=2;x.domRecap.pixBest[1]=1500;});
  assert.equal(settle(next).total-settle(g).total,9);
  assert.deepEqual(next.pixGoals.events.map(e=>[e.label,e.delta]),[['Roubo Perfeito',400],['Turno Lendário',500]]);
  const repeat=change(next,x=>{x.domRecap.pixBest[1]=3100;});
  assert.equal(settle(repeat).total,settle(next).total);
  assert.deepEqual(repeat.pixGoals.events,[]);
  const rival=change(repeat,x=>{x.teams[0].score=x.teams[0].total=3100;});
  assert.equal(settle(rival).b.perfect,0);
  assert.equal(settle(rival).b.legendary,0);
  assert.equal(pixMilestones(rival,settle(rival).b,0).length,4);
});

test('Domínio Absoluto: oito combinações, sem duplicação e sem mudar outros modos',()=>{
  for (let mask=0;mask<8;mask++) {
    const noDead=!!(mask&1), noMeld=!!(mask&2), negative=!!(mask&4);
    const game={mode:'1x1_dominacao',isBetting:true};
    const calc=g=>calculatePix(classify,100,0,[],noMeld?[]:['limpa'],1,!noDead,100,negative?-25:0,g,100,1);
    const {total,b}=calc(game);
    const goal=pixMilestones(game,b,1).at(-1);
    const expected=5*noDead+8*noMeld+1.25*negative+5*(mask===7);
    assert.equal(total,16+expected);
    assert.equal(goal.amount,expected);
    assert.equal(goal.value,Number(noDead)+Number(noMeld)+Number(negative));
    assert.equal(goal.complete,mask===7);
    assert.equal(calc({...game,mode:'1x1'}).total,16+8*noDead+10*noMeld+1.25*negative);
  }
});
test('Domínio Absoluto: evento na conclusão e perda do bônus quando a condição cai',()=>{
  const g={...start(),mode:'1x1_dominacao'};
  g.teams[1].total=100;
  const full=change(g,x=>x.teams[0].score=-25);
  assert.equal(full.pixGoals.events.find(e=>e.label==='Domínio Absoluto').delta,500);
  const again=change(full,x=>x.teams[0].score=-30);
  assert.equal(again.pixGoals.events.length,0);
  const partial=change(again,x=>x.deadChunksTaken[0]=1);
  assert.equal(partial.pixGoals.frame.sides[1].absolute,0);
  assert.equal(partial.pixGoals.events.reduce((sum,e)=>sum+e.delta,0),-1000);
});

test('Negativo varia com o saldo, inclusive ao voltar a zero',()=>{
  const game={mode:'1x1_dominacao',isBetting:true,finished:true};
  for (const [score,amount] of [[-195,9.75],[-25,1.25],[-1,0.05],[0,0],[10,0]]) {
    const {b}=calculatePix(classify,100,score,[],[],1,false,100,score,game,100,1);
    assert.equal(b.negative,amount);
    assert.equal(b.absolute,score<0?5:0);
    const goal=pixMilestones(game,b,1).at(-1);
    if(amount) assert.ok(goal.steps[2][0].includes(score+' pts × R$ 0,05'));
  }
});
test('Acerto final não exibe recebimento do perdedor ou de equipes empatadas com bônus',()=>{
  const game={mode:'1x1_dominacao',isBetting:true,finished:true};
  for (const score of [80,100]) {
    const fin=calculatePix(classify,score,100,['asas'],[],2,false,score,100,game,8000,1);
    assert.equal(fin.total,0);
    assert.equal(fin.b.bankruptcy,0);
    assert.equal(fin.b.asas,3);
  }
});

test('Diferença mantém o centavo por ponto e remunera somente as coroas atuais do vencedor',()=>{
  for(const [friend,thresholds] of [[false,[300,800,1500,2500,3200,4000]],[true,[600,1600,3000,4500,6000,8000]]]){
    const game={...start(),mode:'1x1_dominacao',dominationOptions:{friend},finished:true};
    const calc=(lead,score=125,mode=game.mode)=>calculatePix(classify,score,0,[],['limpa'],1,true,score,0,{...game,mode},lead,1);
    thresholds.forEach((limit,i)=>{
      assert.equal(calc(limit-1).b.crownBonus,i*.5);
      const f=calc(limit);
      assert.equal(f.b.diff,1.25);
      assert.equal(f.b.crownBonus,(i+1)*.5);
      assert.equal(f.total,16.25+(i+1)*.5+(i===5?5:0));
    });
    assert.equal(calc(13000).b.crownBonus,3);
    assert.equal(calc(13000,0).total,0);
    assert.equal(calc(13000,-10).total,0);
    assert.equal(calc(-13000).b.crownBonus,0);
    assert.equal(calc(13000,125,'1x1').b.crownBonus,0);
  }
});
test('Sem Morto cai no primeiro Morto adversário, independente dos Mortos do líder',()=>{
  const game={...start(),mode:'1x1_dominacao'};
  for(const own of [0,1,2]) for(const rival of [0,1,2]){
    game.deadChunksTaken=[rival,own];
    const b=settlementPix(game,[{team:{id:1,melds:[]},score:200,total:200},{team:{id:0,melds:[]},score:-50,total:0}],classify).b;
    assert.equal(b.valorVirgem,rival?0:5);
    assert.equal(b.absolute,rival?0:5);
    assert.equal(b.soberaniaMortosBonus,own===2?12:0);
  }
});
test('Cair e recuperar coroas não acumula pagamentos',()=>{
  const a=change({...start(),mode:'1x1_dominacao'},x=>x.teams[1].total=3000);
  const b=change(a,x=>x.teams[0].total=1800);
  const c=change(b,x=>x.teams[1].total=4800);
  assert.equal(b.pixGoals.events[0].delta,-100);
  assert.equal(c.pixGoals.events[0].delta,100);
  assert.equal(c.pixGoals.frame.value,a.pixGoals.frame.value);
  assert.deepEqual(change(c,()=>{}).pixGoals.events,[]);
});

test('Raridades das faixas acompanham os avisos e a retrospectiva',()=>{
  assert.deepEqual([1,2,3,4,5].map(i=>pixTier('ace',i)),[1,1,2,3,3]);
  assert.deepEqual([4,5,6,7,8].map(i=>pixTier('rain',i)),[0,0,0,2,2]);
  const g={...start(),mode:'1x1_dominacao'};
  const next=change(g,x=>{x.teams[1].total=8000;x.domRecap={perfect:1,pixBest:[0,1700]};x.teams[0].score=-25;});
  const goals=pixMilestones(g,{crowns:6,lead:8000},1);
  for(const title of ['Domínio Absoluto','Turno Lendário','Roubo Perfeito','Falência Absoluta','Diferença']){
    const event=next.pixGoals.events.find(e=>e.label.startsWith(title));
    assert.equal(event.tier,goals.find(goal=>goal.label.includes(title)).tier);
  }
});
