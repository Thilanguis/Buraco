import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{planBossTurn}from'../js/boss/boss-bot-strategy.js';
import{scenario,card}from'./boss-cooperative-fixture.mjs';
import{consequence,purchaseConsequence,proofBetter}from'./buraco-strategy-oracle.mjs';
const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const run=(p,rs,suit='♣')=>rs.map((r,i)=>card(p+i,r,suit));
function finish(){const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,13))];
 s.players[0].hand=[card('ace','A','♣'),...run('open',['8','9','10','J','Q','K'],'♥'),card('keep')];s.boss.hp=400;return s;}
test('An immediate natural Ás-a-Ás finish outranks a larger opening followed by the same finish',async()=>{
 const s=finish(),large={meldIndex:null,cardIds:s.players[0].hand.filter(c=>c.id.startsWith('open')).map(c=>c.id),followups:[{meldIndex:0,cardIds:['ace']}]};
 const d=await planBossTurn(s,0,[large,{meldIndex:0,cardIds:['ace']}],{maxNodes:0});
 assert.deepEqual(d.best.move.cardIds,['ace']);assert.equal(d.best.plan.length,1);assert.equal(d.best.diagnostics.immediateVictory,true);
 assert.equal(consequence(s,0,d.best.plan).win,true);
});
test('Vacant shortlist slots certify a small lethal move omitted by high rough-value roots',async()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,13))];s.boss.hp=400;
 const values=['7','8','9','10','J','Q','K','A'];
 s.players[0].hand=[card('ace','A','♣'),...run('a',values,'♥'),...run('b',values,'♥'),card('keep')];
 // Fourteen distinct real physical eight-card openings, not permutations.
 const moves=Array.from({length:14},(_,n)=>({meldIndex:null,cardIds:values.map((_,j)=>`${(n>>j)&1?'b':'a'}${j}`)}));
 moves.push({meldIndex:0,cardIds:['ace']});
 const d=await planBossTurn(s,0,moves,{maxNodes:0});
 assert.deepEqual(d.best.move.cardIds,['ace']);assert.ok(d.planning.victoryChecks>0);assert.ok(d.planning.rootChecks<=20);assert.ok(d.planning.victoryChecks<=8);
});
test('A lethal wildcard remains an allowed exception to completed clean protection',async()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,8))];s.boss.hp=1;
 s.players[0].hand=[{id:'joker',joker:true,rank:'JOKER'},card('keep'),card('other','Q','♥')];
 const d=await planBossTurn(s,0,[{meldIndex:0,cardIds:['joker']}]);
 assert.equal(d.best.diagnostics.immediateVictory,true);assert.ok(d.best.diagnostics.sacrifice>=650);
});
test('The independent comparator refuses to equate destroying a natural six-card run with dominance',()=>{
 const s=scenario({bossId:'banker'});s.teams[0].melds=[run('natural',['7','8','9','10','J','Q'],'♠'),run('dirty',['4','5','6'],'♠')];
 s.players[0].hand=[{id:'joker',joker:true,rank:'JOKER'},card('keep'),card('other','Q','♥')];
 const a=consequence(s,0,[{meldIndex:0,cardIds:['joker']}]),b=consequence(s,0,[{meldIndex:1,cardIds:['joker']}]);
 assert.equal(a.legal,true);assert.equal(b.legal,true);assert.equal(proofBetter(a,b),null);
});
test('Source snapshots, hidden cards and JSON reload cannot change a certified finishing choice',async()=>{
 const s=finish(),moves=[{meldIndex:0,cardIds:['ace']}],before=JSON.stringify(s),a=await planBossTurn(s,0,moves);
 const other=JSON.parse(before);other.players[1].hand=[card('HIDDEN','JOKER')];other.stock=other.stock.map(()=>card('HIDDEN','A'));
 assert.deepEqual((await planBossTurn(other,0,moves)).alternatives,a.alternatives);assert.equal(JSON.stringify(s),before);
 assert.deepEqual((await planBossTurn(JSON.parse(before),0,moves)).alternatives,a.alternatives);
 assert.equal(a.planning.extensionBudget,0);
});
test('Battery has 301 states, 167 unique replay snapshots, disjoint replay seeds and ten categories',()=>{
 const {rows}=JSON.parse(readFileSync(new URL('../docs/metrics/buraco-strategy-cases.json',import.meta.url)));
 assert.equal(rows.length,301);assert.equal(new Set(rows.map(r=>r.id)).size,301);
 const real=rows.filter(r=>r.source.kind==='replay');assert.equal(real.length,167);
 const dev=new Set(real.filter(r=>r.split==='development').map(r=>r.source.seed));
 assert.ok(real.filter(r=>r.split==='validation').every(r=>!dev.has(r.source.seed)));
 assert.equal(new Set(rows.map(r=>r.category)).size,10);
 assert.ok(real.every(r=>r.stage==='purchase'||r.state.hasDrawnThisTurn));
});
test('Independent consequences include the Morto obtained by the last discard',()=>{
 const s=scenario();s.teams[0].melds=[run('base',ranks.slice(0,8))];s.players[0].hand=[card('nine','9','♣'),card('last')];
 s.deadPiles=[run('hidden',ranks.slice(0,11),'♠'),[]];
 const o=consequence(s,0,[{meldIndex:0,cardIds:['nine']}],'last');
 assert.equal(o.legal,true);assert.equal(o.morto,11);assert.equal(o.handIds.length,11);
});
test('Independent purchase consequences count a physical wildcard used with the Lixo top',()=>{
 const s=scenario();s.hasDrawnThisTurn=false;s.players[0].hand=[card('three','3','♣'),{id:'joker',joker:true,rank:'JOKER'},card('keep','K','♥'),card('spare','4','♥')];s.discard=[card('top','5','♣')];
 const o=purchaseConsequence(s,0,{action:'new',handIndexes:[0,1]});
 assert.equal(o.legal,true);assert.equal(o.wildSpent,1);assert.deepEqual(o.spentIds,['joker','three','top']);
});
