import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createBossStateForMode, applyBossMeldTransition, applyBossFinalStrike} from '../js/boss/boss-engine.js';
import {classifyMeldForUi,optimizeMeld,normalizeMeldOrder} from '../js/game/played-meld.js';
import {recordMoments, publicBoard, highestTurn} from '../js/game/domination-moments.js';
import {finalMelds} from '../js/game/table-recap.js';

const app = readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract = name => {
  const start = app.indexOf('function '+name+'(');
  return app.slice(start,app.indexOf('\n}',start)+2);
};
const score = new Function('classifyMeldForUi', extract('cardBasePoints')+'\n'+extract('computeTeamMeldScore')+'\nreturn computeTeamMeldScore;')(classifyMeldForUi);
const run = prefix => ['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'].map((rank,i)=>({rank,suit:'♣',id:prefix+i}));
const game = (mode,ids) => ({
  mode, currentPlayer:0,turnNumber:5,tableMoments:{},
  players:ids.map((teamId,id)=>({id,teamId,name:'P'+id,hand:[{id:'secret'}]})),
  teams:[0,1].map(id=>({id,melds:[]})),stock:[],discard:[],deadPiles:[[],[]],deadChunksTaken:[0,0],
});
for (const [mode,ids] of Object.entries({'1x1':[0,1],'1x1_duploMorto':[0,1],'1x2':[0,1,1],'1x3':[0,1,1,1],'2x2':[0,1,0,1]})) {
  test(mode+' · evolução, autoria, parceiros e duas sequências iguais',()=>{
    const state = game(mode,ids);
    const last = ids.length-1;
    const play = (actor,index,cards) => {
      state.currentPlayer=actor;
      const before=publicBoard(state);
      optimizeMeld(cards);
      normalizeMeldOrder(cards);
      state.teams[ids[actor]].melds[index]=cards;
      state.lastAction={type:'meldExtend',id:'m'+state.turnNumber++};
      recordMoments(state,before,score);
      recordMoments(state,before,score);
    };
    play(1,0,run('a').slice(2,9));
    const saved = structuredClone(state);
    play(last,0,run('a').slice(0,13));
    play(last,0,run('a'));
    play(1,1,run('b').slice(2,9));
    play(0,0,run('c').slice(2,9));
    const [one,two]=finalMelds(JSON.parse(JSON.stringify(state)),1);
    assert.deepEqual(one.stages.map(s=>s.kind),['limpa','real','asas']);
    assert.equal(one.actor,last);
    assert.deepEqual(one.stages.at(-1).partners,last===1?[]:[1]);
    assert.equal(two.actor,1);
    assert.equal(two.stages.length,1);
    assert.equal(finalMelds(state,0)[0].actor,0);
    assert.doesNotMatch(JSON.stringify(state.tableMoments),/secret|domStolen/);
    saved.lastAction={type:'undoMove',id:'undo'};
    recordMoments(saved,publicBoard(state),score);
    assert.equal(finalMelds(saved,1)[0].stages.length,1);
    delete saved.tableMoments;
    assert.equal(finalMelds(saved,1)[0].actor,null);
  });
}

for (const [mode,target] of [['boss_dimitrescu','bela'],['boss_nemesis','infected']]) {
  test(mode+' · separa dano em auxiliares e transferência da Adaga',()=>{
    const s=game(mode,[0,0]);
    s.boss=createBossStateForMode(mode,17);
    const entity=s.boss.combatEntities.find(e=>e.id===target);
    if (target==='bela') entity.daggerLink=true;
    else Object.assign(entity,{status:'persistent',hp:190});
    s.boss.combatTargetsByPlayer[0]=target;
    const before=publicBoard(s);
    const cards=run('test').slice(2,9);
    s.teams[0].melds.push(cards);
    const event=applyBossMeldTransition(s,{teamId:0,playerId:0,meldIndex:0,isNewMeld:true,newKind:'limpa',cardsAdded:cards});
    assert.equal(event.targetId,target);
    s.lastAction={type:'meldNew',id:'m1'};
    recordMoments(s,before,score);
    const best=highestTurn(s.tableMoments);
    assert.ok(best.auxiliary>0);
    assert.equal(best.auxiliary,event.appliedDamage);
    assert.equal(best.damage,target==='bela'?Math.floor(event.appliedDamage*.8):0);
    assert.equal(best.moves[0].damage,before.battle.hp-s.boss.hp);
  });
}

for (const boss of ['banker','dominadora','matriarca','nehelenia','nemesis','dimitrescu']) {
  test(boss+' · dano aplicado, fase, encerramento e replay cooperativo',()=>{
    const s = game('boss_'+boss,[0,0]);
    s.boss=createBossStateForMode(s.mode,17);
    const before=publicBoard(s);
    const cards=run('test').slice(2,9);
    s.teams[0].melds.push(cards);
    const event=applyBossMeldTransition(s,{teamId:0,playerId:0,meldIndex:0,isNewMeld:true,newKind:'limpa',cardsAdded:cards});
    s.lastAction={type:'meldNew',id:'m1'};
    recordMoments(s,before,score);
    const play=highestTurn(s.tableMoments);
    assert.equal(play.damage,event.appliedDamage);
    assert.equal(play.gain,245);
    assert.equal(play.moves[0].hp,s.boss.hp);
    assert.equal(finalMelds(s,0)[0].actor,0);
    const preFinal=publicBoard(s);
    applyBossFinalStrike(s,0);
    s.lastAction={type:'endGame',id:'end'};
    s.finished=true;
    recordMoments(s,preFinal,score);
    assert.equal(s.tableMoments.bestTurn.damage,event.appliedDamage);
    assert.equal(s.tableMoments.openTurn,undefined);
    const tail=s.tableMoments.timeline.at(-1);
    assert.equal(tail[1],s.boss.hp);
    assert.match(tail[2],/Ataque final/);
    assert.equal(tail[4],s.boss.phase);
  });
}
