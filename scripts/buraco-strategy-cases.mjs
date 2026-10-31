import{readFileSync,readdirSync,writeFileSync}from'node:fs';import{gunzipSync}from'node:zlib';import{createHash}from'node:crypto';
import{scenario,card}from'../tests/boss-cooperative-fixture.mjs';
import{bossObservableState}from'../js/game/bot-planner.js';
const cats=['preservation','wildcards','extensions','openings','purchase','discard','morto','endgame','emergency','cooperation'];
const categories=(s)=>{
 const p=s.players[s.currentPlayer],b=s.teams[p.teamId].melds;
 return {preservation:b.some(m=>m.length>=7&&!m.some(c=>c.joker||c.forceWild)),wildcards:p.hand.some(c=>c.joker||String(c.rank)==='2'),
 extensions:b.length>0,openings:p.hand.length>=6,purchase:!s.hasDrawnThisTurn,discard:s.hasDrawnThisTurn,morto:p.hand.length<=8&&s.deadPiles.some(x=>x.length),
 endgame:s.stock.length<=12,emergency:s.boss.danger>=60||Object.values(s.boss.chainsByPlayer||{}).some(n=>n>=3),
 cooperation:(s.publicActions||[]).some(a=>a.playerId!==p.id&&['meldNew','meldExtend'].includes(a.type))};
};
const rows=[],used=new Set(),counts={};
for(const split of ['development','validation'])for(const category of cats)counts[split+category]=0;
const dir='docs/metrics/cooperative-deep-raw/cooperative-deep-final-holdout-15';
for(const file of readdirSync(dir).filter(f=>f.startsWith('after-')).sort()){
 const seed=Number(file.match(/(\d+)\.json/)?.[1]),split=seed<=403307?'development':'validation';
 const raw=JSON.parse(gunzipSync(readFileSync(dir+'/'+file)));
 for(const s of [...raw.turnStates,...raw.decisions.map(d=>d.state)]){
  const id=createHash('sha256').update(JSON.stringify(s)).digest('hex');if(used.has(id))continue;
  const available=categories(s),category=cats.find(c=>available[c]&&(c==='purchase'||s.hasDrawnThisTurn)&&counts[split+c]<8);if(!category)continue;
  used.add(id);counts[split+category]++;rows.push({id,split,category,source:{kind:'replay',file:dir+'/'+file,seed,turn:s.turnNumber},stage:category==='purchase'?'purchase':category==='discard'?'discard':'meld',state:s});
 }
}
const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K','A'],run=(p,rs,suit='♣')=>rs.map((r,i)=>card(p+i,r,suit));
const bosses=['banker','dominadora','matriarca_esmeralda','nehelenia','nemesis','dimitrescu'];
for(const split of ['development','validation'])for(const [ci,category]of cats.entries())for(let n=0;n<4;n++){
 const s=scenario({bossId:bosses[(ci+n+(split==='validation'?2:0))%6]}),v=split==='validation'?100:0;
 s.teams[0].melds=[run('base',ranks.slice(0,13))];
 s.players[0].hand=[card('finish','A','♣'),...run('a',['8','9','10','J','Q','K'],'♥'),...run('b',['8','9','10','J','Q','K'],'♥'),card('reserve','4','♦')];
 let stage='meld',expectation='canonical immediate victory must be considered before a larger opening spends the only finishing Ace';
 if(category==='preservation'||category==='openings'||category==='extensions'){s.boss.hp=400+n*5;}
 else if(category==='wildcards'){
  s.teams[0].melds=[run('base',ranks.slice(0,7)),run('short',['3','4','5','6','7','8'],'♥')];
  s.players[0].hand=[{id:'joker',joker:true,rank:'JOKER'},card('natural','9','♥'),card('two','2','♣'),card('reserve')];s.boss.hp=700;
  expectation='natural 2 versus wildcard and completed clean protection; unlike outcomes remain debatable';
 }else if(category==='purchase'){
  s.hasDrawnThisTurn=false;s.players[0].hand=[card('three','3'),card('four','4'),card('reserve','K','♥')];s.discard=[card('top','5')];stage='purchase';
  expectation='canonical top quote; unknown stock has no observed identity or guaranteed result';
 }else if(category==='discard'){
  s.players[0].hand=[{id:'joker',joker:true,rank:'JOKER'},card('natural','A','♣'),card('isolated','3','♥')];stage='discard';expectation='legal discard preserves known finishing card; strategic unlike-resource choices are not a proof';
 }else if(category==='morto'){
  s.teams[0].melds=[run('base',ranks.slice(0,8))];s.players[0].hand=[card('nine','9','♣'),card('keep')];s.deadPiles=[run('unknown',ranks.slice(0,11)),[]];expectation='canonical Morto access without looking at contents';
 }else if(category==='endgame'){
  s.teams[0].melds=[run('base',ranks.slice(0,8))];s.players[0].hand=[card('nine','9','♣')];s.deadChunksTaken[0]=2;s.boss.hp=n%2?110:400;s.stock=[];expectation='final strike needs canonical proof; unsafe emptying is illegal';
 }else if(category==='emergency'){
  s.boss.hp=1+n;s.boss.danger=99;expectation='canonical victory is an exception to resource preservation, in all six boss families across the battery';
 }else if(category==='cooperation'){
  s.publicActions=[{type:'meldNew',playerId:1,cards:[card('shown','3','♥')]}];s.players[1].hand=[card('SECRET','K','♠')];expectation='public partner interest is not knowledge of hidden rank; no automatic proof for unlike plans';
 }
 rows.push({id:`controlled:${split}:${category}:${n}`,split,category,source:{kind:'controlled',variation:n+v},stage,expectation,state:s});
}
// Additional coverage for the distinct capital states, rather than relabelling
// the same winning example as a test of every canastra stage.
const profiles=[3,6,7,12,13,14,'dirty','exhausted','lethal'];
for(const [bi,bossId]of bosses.entries())for(const [pi,profile]of profiles.entries()){
 const s=scenario({bossId}),length=typeof profile==='number'?profile:profile==='dirty'?8:13;
 s.teams[0].melds=[run('capital',ranks.slice(0,length)),run('other',['3','4','5','6','7','8'],'♥')];
 if(profile==='dirty')s.teams[0].melds[0][4]={id:'old-wild',joker:true,rank:'JOKER'};
 s.players[0].hand=[{id:'spare-wild',joker:true,rank:'JOKER'},card('known',ranks[Math.min(length,13)],'♣'),card('bridge','9','♥'),card('keep','K','♦')];
 if(profile==='exhausted'){
   s.players[0].hand=s.players[0].hand.filter(c=>c.id!=='known');s.stock=s.stock.slice(0,2);
   s.discard=[card('public-last-ace','A','♣')];
 }
 if(profile==='lethal')s.boss.hp=1;
 rows.push({id:`capital:${bossId}:${profile}`,split:(bi+pi)%2?'validation':'development',category:'preservation',stage:'meld',
   source:{kind:'controlled',profile},expectation:'Milestone, known natural alternatives, depleted public opportunities and canonical lethal exception; no assumed future draw',state:s});
}
// Target the actual costly purchases that the broad sample could miss.
for(const file of readdirSync(dir).filter(f=>f.startsWith('after-')).sort()){
 const seed=Number(file.match(/(\d+)\.json/)?.[1]),raw=JSON.parse(gunzipSync(readFileSync(dir+'/'+file)));
 for(const event of raw.events.filter(e=>e.type==='bossDamage'&&['limpa','real','asas'].includes(e.oldKind)&&e.newKind==='suja')){
  const action=raw.actions.find(a=>a?.bossEvent?.actionId===event.actionId);if(action?.type!=='drawDiscardFechado')continue;
  const state=raw.turnStates.find(s=>s.turnNumber===event.turn);if(!state)continue;
  const id=createHash('sha256').update(JSON.stringify(state)).digest('hex');if(used.has(id))continue;used.add(id);
  rows.push({id,split:seed<=403307?'development':'validation',category:'preservation',stage:'purchase',
   source:{kind:'replay',file:dir+'/'+file,seed,turn:event.turn,costlyPurchase:true},state});
 }
}
for(const split of ['development','validation'])for(const category of cats){const got=rows.filter(r=>r.split===split&&r.category===category&&r.source.kind==='replay'&&!r.source.costlyPurchase).length;if(got!==8)throw Error(`${split}/${category}: only ${got} broad replay states`);}
for(const row of rows)row.state=bossObservableState(row.state,row.state.currentPlayer);
writeFileSync('docs/metrics/buraco-strategy-cases.json',JSON.stringify({version:3,definition:'160 broad replay states plus observed costly purchases and 134 controlled; all states observable; disjoint replay seed splits; nine capital profiles per boss',rows},null,2));
console.log(JSON.stringify({total:rows.length,real:rows.filter(r=>r.source.kind==='replay').length,counts},null,2));
