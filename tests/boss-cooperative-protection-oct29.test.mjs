import assert from 'node:assert/strict';
import test from 'node:test';
import { rankBossMoves, selectBossRecoveryDiscardIndex } from '../js/boss/boss-bot-strategy.js';
import { scenario, card } from './boss-cooperative-fixture.mjs';

const run = (prefix, ranks, suit='♣') => ranks.map(rank=>card(`${prefix}-${rank}`,rank,suit));

test('cooperativo: preservar canastra limpa de sete naturais contra Joker dispensável', () => {
  const s=scenario({bossId:'nemesis',stock:35});
  s.teams[0].melds=[run('clean',['3','4','5','6','7','8','9'])];
  s.players[0].hand=[{id:'joker',rank:'JOKER',joker:true},card('natural','10','♣'),card('reserve','Q','♦')];
  const ranked=rankBossMoves(s,0,[{meldIndex:0,cardIds:['joker']},{meldIndex:0,cardIds:['natural']}],{limit:8});
  const natural=ranked.find(x=>x.move.cardIds[0]==='natural');
  const dirty=ranked.find(x=>x.move.cardIds[0]==='joker');
  assert.ok(natural && dirty, 'ambas alternativas devem ser avaliadas');
  assert.ok(natural.score>dirty.score, 'adicionar uma natural deve vencer o sacrifício de canastra limpa');
  assert.ok(dirty.diagnostics.sacrifice>=650, 'perda irreversível de Limpa tem custo explícito');
});

test('cooperativo: recuperação no Nemesis não descarta automaticamente o Joker na primeira posição', () => {
  const s=scenario({bossId:'nemesis',stock:35});
  s.teams[0].melds=[run('clean',['3','4','5','6','7','8','9'])];
  s.players[0].hand=[{id:'joker',rank:'JOKER',joker:true},card('extend','10','♣'),card('isolated','Q','♦')];
  const index=selectBossRecoveryDiscardIndex(s,0,()=>false);
  assert.equal(s.players[0].hand[index].id,'isolated');
});

test('cooperativo: se o simulador falhar, a recuperação ainda preserva Joker e carta natural útil', () => {
  const s={players:[{id:0,teamId:0,hand:[{id:'joker',rank:'JOKER',joker:true},card('extend','10','♣'),card('isolated','Q','♦')]}],
    teams:[{id:0,melds:[run('clean',['3','4','5','6','7','8','9'])]}],pickedDiscardCardId:null,boss:null};
  const index=selectBossRecoveryDiscardIndex(s,0,()=>false);
  assert.equal(s.players[0].hand[index].id,'isolated');
});
