import test from 'node:test';
import assert from 'node:assert/strict';
import {highestTurn, publicBoard, recordMoments, controlChange, controlLevel, controlProgress} from '../js/game/domination-moments.js';
import {classifyMeldForUi} from '../js/game/played-meld.js';

const cards = Array.from({length:8}, (_,i)=>({id:'c'+i, rank:String(i+3), suit:'♥'}));
const score = team => ({total:team.melds.reduce((sum,m)=>sum+m.length*10+(classifyMeldForUi(m).kind==='limpa'?200:0),0)});
function fixture() {
  return {players:[{name:'A'},{name:'B'}],teams:[{melds:[]},{melds:[cards.slice(0,6)]}],turnNumber:9,domRecap:{}};
}

test('níveis, queda, virada e ausência de repetição dentro da faixa',()=>{
  const normal = [300,800,1500,2500,3200,4000];
  const friends = [600,1600,3000,4500,6000,8000];
  const dom = {mode:'1x1_dominacao'};
  const scenarios = ['1x1','1x2','1x3','2x2','1x1_duploMorto'].map(mode=>[{mode},normal]);
  scenarios.push([{...dom,dominationOptions:{friend:false}},normal],
    [{...dom,dominationOptions:{friendCapacity:0}},normal], [dom,friends]);
  for (const friendCapacity of [1,2]) {
    for (const friendUsed of [true,false]) scenarios.push([{...dom,friendUsed,dominationOptions:{friend:true,friendCapacity}},friends]);
  }
  for (const [game,limits] of scenarios) {
    limits.forEach((limit,index)=>{
      for (const sign of [1,-1]) {
        assert.equal(controlLevel(sign * (limit-1),game),index);
        assert.equal(controlLevel(sign * limit,game),index+1);
        assert.equal(controlChange(sign*(limit-1),sign*limit,game).level,index+1);
      }
    });
  }
  assert.deepEqual(controlProgress(550),{level:1,next:800,fraction:.5});
  assert.deepEqual(controlProgress(-7000,dom),{level:5,next:8000,fraction:.5});
  assert.deepEqual(controlProgress(9000,dom),{level:6,next:undefined,fraction:1});
  assert.equal(controlChange(3990,4000,dom),null);
  assert.equal(controlChange(3990,4000).level,6);
  assert.equal(controlChange(350,490),null);
  assert.equal(controlChange(1800,680).broken,true);
  assert.equal(controlChange(1800,680).points,1120);
  assert.equal(controlChange(420,-50).side,0);
  assert.equal(controlChange(-300,-900).side,0);
});

test('coroação apenas no primeiro máximo positivo da escala da mesa',()=>{
  for (const [friend,peak,points,expected] of [
    [true,0,4000,false],[false,0,4000,true],[true,0,8000,true],[true,8010,8000,false],[true,0,-8000,false]
  ]) {
    const state = fixture();
    state.mode = '1x1_dominacao';
    state.dominationOptions = {friend};
    state.domRecap.peak = peak;
    const before = publicBoard(state);
    state.lastAction = {id:'cross',type:'meldExtend'};
    state.teams[1].melds[0].push(cards[6]);
    recordMoments(state,before,team=>({total:team.melds[0]?.length===7 ? points : 0}));
    assert.equal(state.domRecap.control.firstCrown,expected);
  }
});

test('melhor ganho desconta o jogo anterior e ignora snapshot duplicado e undo',()=>{
  const state = fixture();
  const before = publicBoard(state);
  state.lastAction={id:'one',type:'meldExtend'};
  state.teams[1].melds[0].push(cards[6]);
  recordMoments(state,before,score);
  recordMoments(state,before,score);
  assert.equal(state.domRecap.timeline.length,2);
  assert.equal(highestTurn(state.domRecap).gain,210);
  assert.equal(highestTurn(state.domRecap).moves[0].rows[0].added.length,1);
  const saved = structuredClone(state.domRecap);
  state.lastAction={id:'u',type:'undoMove'};
  recordMoments(state,before,score);
  assert.deepEqual(state.domRecap,saved);
});

test('turno com duas jogadas supera virada isolada e perde o destaque se perder o bônus',()=>{
  const s = fixture();
  s.currentPlayer=1;
  s.domRecap.bestTurn = {gain:215,actor:'Outra'};
  const add = (id,card) => {
    const before = publicBoard(s);
    s.lastAction = {id,type:'meldExtend'};
    s.teams[1].melds[0].push(card);
    recordMoments(s,before,score);
  };
  add('one',cards[6]);
  assert.equal(highestTurn(s.domRecap).gain,215);
  add('two',cards[7]);
  assert.equal(highestTurn(s.domRecap).gain,220);
  const checkpoint = structuredClone(s);
  add('three',{id:'j',joker:true});
  assert.equal(highestTurn(s.domRecap).gain,215);
  checkpoint.lastAction = {id:'undo',type:'undoMove'};
  recordMoments(checkpoint,publicBoard(s),score);
  assert.equal(highestTurn(checkpoint.domRecap).moves.length,2);
  assert.equal(highestTurn(checkpoint.domRecap).gain,220);
  s.turnNumber++;
  add('four',{id:'last',rank:'Q',suit:'♥'});
  assert.equal(s.domRecap.openTurn.gain,10);
  assert.equal(highestTurn(s.domRecap).gain,215);
});

test('duas extensões da amiga no mesmo turno acumulam sem repetir bônus',()=>{
  const state = fixture();
  const before = publicBoard(state);
  state.teams[1].melds[0]=cards;
  state.lastAction={id:'two',friendResult:{name:'Bruna',steps:[7,8].map(n=>({type:'meldExtend',meldIndex:0,meld:cards.slice(0,n)}))}};
  recordMoments(state,before,score);
  const run = highestTurn(state.domRecap);
  assert.equal(run.actor,'Bruna');
  assert.equal(run.gain,220);
  assert.deepEqual(run.moves.map(m=>m.gain),[210,10]);
  assert.equal(run.board[1][0].length,6);
  assert.equal(run.moves[1].rows[0].faces.length,8);
  assert.equal(state.domRecap.control.lead,280);
  assert.deepEqual(state.domRecap.timeline.at(-1),[9,280,'Bruna +220 pts',0,280,'assist']);
});

test('fim conserva só o melhor turno, baralho e beijo sem copiar o Monte ou a mão',()=>{
  const s = fixture();
  s.stock = [{id:'hidden-stock'}];
  s.players[0].hand = [{id:'hidden-hand'}];
  s.discard = [{rank:'J',suit:'♣',back:'blue'}];
  const before = publicBoard(s);
  s.teams[1].melds[0].push({...cards[6],back:'blue',domStolen:true});
  s.lastAction = {id:'last',type:'meldExtend'};
  s.finished = true;
  recordMoments(s,before,score);
  assert.equal(s.domRecap.openTurn,undefined);
  const run = s.domRecap.bestTurn;
  assert.equal(run.piles.top,'J♣b');
  assert.equal(run.piles.stock,1);
  assert.equal(run.moves[0].rows[0].faces.at(-1),'9♥b!');
  assert.doesNotMatch(JSON.stringify(run),/hidden/);
});

test('entrada inclui apenas as convidadas da chamada, sem repetir na apresentação',()=>{
  const s = fixture();
  const before = publicBoard(s);
  s.dominationFriends = [{name:'Ana',callId:'old'},{name:'Bruna',callId:'new'},{name:'Nathalia',callId:'new'}];
  s.lastAction = {type:'friendCall',id:'friend_call_new'};
  recordMoments(s,before,score);
  assert.deepEqual(s.domRecap.timeline.at(-1),[9,60,'Entrada · Bruna e Nathalia',0,60,'arrival']);
  const arrived = publicBoard(s);
  s.lastAction = {type:'friendTurn',id:'arrival',friendResult:{arrived:true,name:'Bruna'}};
  recordMoments(s,arrived,score);
  assert.equal(s.domRecap.timeline.length,2);
});

for (const [mode,ids] of Object.entries({'1x2':[0,1,1],'1x3':[0,1,1,1],'2x2':[0,1,0,1]})) {
  test(mode+' registra placar por equipe e crédito individual em cada assento',()=>{
    ids.forEach((side,i)=>{
      const s = fixture();
      delete s.domRecap;
      s.mode = mode;
      s.tableMoments = {};
      s.players = ids.map((teamId,k)=>({teamId,name:'P'+k}));
      s.currentPlayer = i;
      const before = publicBoard(s);
      s.teams[side].melds.push(cards.slice(0,3));
      s.lastAction = {id:'new',type:'meldNew'};
      recordMoments(s,before,score);
      assert.deepEqual(s.tableMoments.timeline[0],[9,60,'',0,60]);
      assert.deepEqual(s.tableMoments.timeline[1],[9,side?90:30,'P'+i+' +30 pts',side?0:30,side?90:60,'']);
    });
  });
}

test('turno da dupla mantém o recorde anterior se ele for maior e mantém apenas a mesa pública',()=>{
  const s = fixture();
  s.players.push({name:'C',teamId:0});
  s.players[0].teamId = 0;
  s.players[1].teamId = 1;
  s.currentPlayer = 2;
  delete s.domRecap;
  s.tableMoments = {bestTurn:{gain:1000}};
  const before = publicBoard(s);
  s.lastAction = { id:'classic', type:'meldNew', playerId:2 };
  s.teams[0].melds.push(cards.slice(0,7));
  recordMoments(s,before,score);
  assert.equal(highestTurn(s.tableMoments).gain,1000);
  const play = s.tableMoments.openTurn;
  assert.equal(play.gain,270);
  assert.equal(play.actor,'C');
  assert.deepEqual(play.scores,[0,60]);
  assert.equal(play.board[0].length,0);
  assert.equal(play.board[1][0].length,6);
  assert.equal(s.tableMoments.control,undefined);
});

test('MetaPix conserva o melhor ganho líquido de cada lado sem somar turnos',()=>{
  const state = {...fixture(),isBetting:true,currentPlayer:1};
  state.teams[1].melds=[];
  const score = t=>({total:t.melds.flat().reduce((n,c)=>n+c.value,0)});
  const play = (turn,side,value,finished=false)=>{
    state.turnNumber=turn;
    state.currentPlayer=side;
    const before=publicBoard(state);
    state.teams[side].melds.push([{...cards[0],id:'move'+value,value}]);
    state.lastAction={type:'meldNew',id:'play'+value};
    state.finished=finished;
    recordMoments(state,before,score);
  };
  play(1,1,1100);play(1,1,405);play(1,1,-10);
  play(2,0,1800);play(3,1,1400,true);
  assert.deepEqual(state.domRecap.pixBest,[1800,1495]);
});
