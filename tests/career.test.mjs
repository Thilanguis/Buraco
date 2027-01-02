import test from 'node:test';
import assert from 'node:assert/strict';
import {priorMeetings,newMedals,career} from '../js/career.js';
import {buildMatchSummary} from '../js/match-history.js';

const players=[{id:0,name:'Lia',accountUid:'l',teamId:0},{id:1,name:'Bia',accountUid:'b',teamId:1}];
const game={players,mode:'1x1_dominacao',matchStartedAt:1,matchFinishedAt:60001,finished:true,
  domRecap:{perfect:3,sixCrowns:true,careerPeaks:[750,8100],careerGains:[300,1700],timeline:[[1,0],[4,8100]],bestTurn:{board:['private']}}};
const match=buildMatchSummary('r',game,players.map(p=>({team:{id:p.id,name:p.name},score:200+p.id,limpaBonus:200,realBonus:500})));
test('Carreira separa lados e registra somente agregados',()=>{
  assert.deepEqual(match.career,{perfect:3,sixCrowns:true,peaks:[750,8100],gains:[300,1700]});
  const a=career([match],'l'),b=career([match],'b');
  assert.equal(a.best.turn,300);
  assert.equal(b.best.turn,1700);
  assert.equal(a.best.lead,750);
  assert.equal(b.best.fast,60);
  assert.equal(a.earned.length,0);
  assert.equal(b.earned[0].id,'crowns');
});
test('Sequência cronológica, teste ignorado e empate interrompe sequência',()=>{
  const rows=Array.from({length:10},(_,i)=>({...match,finishedAt:i}));
  rows.push({...match,category:'test',winnerTeamId:0,finishedAt:4});
  assert.equal(career(rows,'b').best.streak,10);
  rows.push({...match,winnerTeamId:null,finishedAt:4.5});
  assert.equal(career(rows.reverse(),'b').best.streak,5);
  assert.equal(career(rows,'b').medals.find(m=>m.id==='steals').n,33);
});
test('Seis chefes diferentes e ausência de indicadores legados',()=>{
  const rows=['banker','dominadora','dimitrescu','nehelenia','matriarca','nemesis'].map(id=>({...match,mode:'boss_'+id,career:undefined,winnerTeamId:0}));
  const data=career(rows,'l');
  assert.equal(data.earned[0].id,'bosses');
  assert.equal(data.best.turn,undefined);
  assert.equal(data.best.score,undefined);
});

test('Rivalidade respeita os lados, a conta, o parceiro e o chefe',()=>{
  const coop={mode:'boss_banker',players:players.map(p=>({...p,teamId:0}))};
  const pair={...match,mode:coop.mode,category:'boss',participants:match.participants.map(p=>({...p,teamId:0}))};
  const other={...pair,participants:[pair.participants[0],{...pair.participants[1],uid:'new'}]};
  const rows=[match,pair,other,{...pair,category:'test'},{...pair,mode:'boss_nemesis'}];
  assert.deepEqual(priorMeetings(rows,'l',coop),[pair]);
  assert.deepEqual(priorMeetings(rows,'l',game),[match]);
  assert.deepEqual(priorMeetings(rows,'l',{...game,players:coop.players}),[]);
});
test('A premiação considera só desbloqueios desta partida confirmada',()=>{
  const again={...match,matchId:'later',finishedAt:match.finishedAt+1};
  assert.deepEqual(newMedals([again,match],'b',match.matchId).map(m=>m.id),['crowns']);
  assert.deepEqual(newMedals([again,match],'b','later'),[]);
  assert.deepEqual(newMedals([{...match,category:'test'}],'b',match.matchId),[]);
  assert.deepEqual(newMedals([again],'b',match.matchId),[]);
});
