// Focused, offline visual regression check. Never starts app.js/Firebase.
// Run with Playwright installed (or PLAYWRIGHT_PATH pointing to its package).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const html = (await readFile(resolve(root, 'index.html'), 'utf8'))
  .replace('class="account-pending"', '')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<video\b[^>]*>[\s\S]*?<\/video>/gi, '');
const app = await readFile(resolve(root, 'app.js'), 'utf8');
const appFunction = name => {
  const start = app.indexOf(`function ${name}(`);
  assert.ok(start >= 0);
  return app.slice(start, app.indexOf('\n}', start) + 2);
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!path.startsWith(root.endsWith(sep) ? root : root + sep) && path !== root.slice(0, -1)) {
      res.writeHead(403).end(); return;
    }
    const data = req.url === '/' ? html : await readFile(path);
    const type = req.url === '/' ? 'text/html' : { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg' }[extname(path)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type }); res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
  for (const [width, height, touch] of [[1440, 900, false], [1024, 768, true], [390, 844, true], [844, 390, true]]) {
    if (process.env.DOM_PORTRAIT_ONLY === '1' && width > height) continue;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    await page.goto(origin);
    await page.evaluate(async source=>{
      const tableMotion = await import('/js/game/table-motion.js');
      const noop=()=>{}, no=()=>false;
      const players=[{id:0,name:'Rosa',teamId:0,hand:[]},{id:1,name:'Biel',teamId:1,hand:[]}];
      const teams=players.map(p=>({id:p.id,name:p.name,melds:[]}));
      const state={players,teams,mode:'1x1_dominacao',matchStartedAt:3,currentPlayer:1,deadChunksTaken:[0,1],discard:[],isBetting:false};
      const deps = {state,tableMotion,ANIM_MS:900,ANIM_EASE:'ease-out',...await import('/js/game/domination-moments.js'),
        ...await import('/js/game/played-meld.js'),...await import('/js/game/card-face.js'),
        ...await import('/js/game/pix-goals.js'),...await import('/js/game/domination-friend-ui.js'),
        myPlayerIndex:1, selectedHandIndexes:new Set(), pendingDiscardChoice:null,
        discardChoiceIsCurrent:no, isDominationFriendBusy:no,isDominationFriendTurn:no,
        dominationFeatureEnabled:no,isBossMode:no,appendDominationMeldBadges:noop,
        showMessage:noop,scheduleNeheleniaMirroredMeldSplit:noop,isBossMeldLocked:no,
        isBossMeldPossessed:no,isCurrentBossMode:no,scheduleMatriarchGraftLinks:noop,
        getBossCardEffect:()=>null,getBossMeldContributionUi:()=>null,renderedBossMeldContributions:new Map()};
      document.querySelector('#gameSection').style.display='flex';
      document.querySelector('#configSection').style.display='none';
      const api=Function(...Object.keys(deps),source+';return {meldDropRect,flyRectToRect,renderMelds,computeScores,renderScores,computeMeldKindMap}')( ...Object.values(deps));
      const check=(v,m)=>{ if (!v) throw Error(m); };
      const el=s=>document.querySelector(s);
      const count=s=>document.querySelectorAll(s).length;
      const all='A 2 3 4 5 6 7 8 9 10 J Q K A'.split(' ').map((rank,id)=>({id:'c'+id,rank,suit:'♥'}));
      const anchor=()=>({left:20,top:40,width:44,height:66});
      const update=()=>{
        api.renderMelds();
        tableMotion.syncTableMotion(state,new Map([...api.computeMeldKindMap()].map(([k,v])=>[k,v.kind])),anchor);
      };
      const set=cards=>{teams[1].melds=[cards];update();};
      set(all.slice(8,12));
      const repeated=api.meldDropRect('1:0',0,[all[11]]);
      check(!repeated.slots[0],'extensão já visível não reserva outra posição');
      await api.flyRectToRect(all[11],anchor(),repeated.slots[0],'front',true);
      check(!el('.fly-card') && !el('.fx-reserved'),'sem cópia da dama no canto');
      const remote=Function(...Object.keys(deps), 'getDominationFriend','opponentSeats','friendActionPresentations','playCardMove','impactAtRect',
        source+';return {playRemoteAction,playDominationFriendSharedDraw}')(...Object.values({...deps,myPlayerIndex:0}),
        (await import('/js/game/domination-friend.js')).getDominationFriend,(await import('/js/game/opponent-seats.js')).opponentSeats,new Map(),noop,noop);
      for (const c of [all[11],all[12]]) {
        const move=remote.playRemoteAction({type:'meldExtend',playerId:1,teamId:1,meldIndex:0,cards:[c]});
        const fly=el('.fly-card');
        check(fly && parseFloat(fly.style.top)>0,'voo da mão adversária para a sequência '+c.rank);
        fly.getAnimations()[0].finish();
        await move;
        check(!el('.fly-card'),'extensão sem cópia residual');
        set(all.slice(8,Number(c.id.slice(1))+1));
      }
      state.dominationFriends=['left','right'].map((seat,i)=>({seat,id:'f'+i,name:['Bruna','Nathalia'][i],active:true,hand:[]}));
      const recipients=state.dominationFriends.map(({id},i)=>{
        const card={...all[i+3],_isEndgameSteal:true};
        const node=document.createElement('div');
        node.dataset.cardId=card.id;
        node.className='carta';
        node.style.cssText='position:fixed;bottom:5px;width:55px;height:80px;left:'+(30+i*30)+'vw';
        el('#handContainer').append(node);
        return {friendId:id,id:'bonus'+i,cards:[card],kind:'limpa'};
      });
      const draws=remote.playDominationFriendSharedDraw({recipients});
      await Promise.resolve();
      const flies=[...document.querySelectorAll('.fly-card.dom-steal-flight')];
      check(flies.length===2,'dois voos simultâneos da mão do dominado');
      for (const fly of flies) fly.getAnimations()[0].finish();
      await draws;
      for (const [i,friend] of state.dominationFriends.entries()) {
        const receipt=el('.fx-receipt-'+friend.seat);
        check(receipt?.textContent.includes(friend.name+' +1 · Roubo '+(4+i)+'♥'),'destinatária e carta '+friend.name);
        const node=el('[data-card-id="'+recipients[i].cards[0].id+'"]');
        check(node.style.visibility==='hidden','carta saiu da mão local');
        node.remove();
        receipt.remove();
      }
      state.dominationFriendShared.stock=all.slice(0,2);
      deps.renderDominationFriend(state,0);
      for (const drawIndex of [0,1]) {
        const draw=remote.playRemoteAction({type:'drawStock',playerId:'friend',friendId:'f1',drawIndex,cards:[all[drawIndex]]});
        const back=el('.fly-card.back');
        check(back && !back.textContent,'compra do monte mantém a face oculta');
        back.getAnimations()[0].finish();
        await draw;
      }
      check(el('.fx-receipt-right')?.textContent==='Nathalia +2 · Monte','total da compra da amiga');
      el('.fx-receipt-right').remove();
      state.dominationFriends=[];
      deps.renderDominationFriend(state,0);
      set(all.slice(8,12));
      const badges=await import('/js/career.js');
      const holder=document.createElement('div');
      document.body.append(holder);
      const match={matchId:'test1',finishedAt:20,mode:state.mode,teams,category:'players',
        participants:players.map(p=>({...p,uid:p.name})),winnerTeamId:1,career:{sixCrowns:true}};
      let cues=0;
      badges.mountMedals(holder,'test1','Biel',()=>cues++);
      badges.syncCareer('Biel',[match],false);
      check(!el('.career-award'),'não premia antes da confirmação');
      badges.syncCareer('Biel',[match],true);
      badges.mountMedals(holder,'test1','Biel',()=>cues++);
      check(count('.career-award')===1 && cues===1,'medalha confirmada sem repetir o som');
      badges.showRivalry({...state,players:players.map(p=>({...p,accountUid:p.name}))},'Biel');
      check(el('.career-intro .win') && el('.rival-versus b').textContent==='1 × 0','sorteio');
      el('.career-intro').remove();
      holder.remove();
      const insert = async (base,incoming) => {
        tableMotion.resetTableMotion();
        deps.normalizePlayedMeld(base);
        set(base);
        const before=JSON.stringify(base);
        const drop=api.meldDropRect('1:0',0,incoming);
        check(drop.slots?.length===incoming.length && JSON.stringify(base)===before,'reserva sem mutação');
        const landed=[];
        const flights = drop.slots.map((slot,i)=>{
          const land = slot.land;
          slot.land=()=>{
            landed[i]=element.getBoundingClientRect();
            land();
          };
          const result=api.flyRectToRect(incoming[i],anchor(),slot,'front',true);
          const element=[...document.querySelectorAll('.fly-card')].at(-1);
          return result;
        });
        const positions=()=>[...document.querySelectorAll('#meldsP2 [data-card-index]')].map(n=>{
          const r=n.getBoundingClientRect();
          return [n.dataset.motionId,r.left,r.top,r.width,r.height];
        });
        const compare=(a,b,label)=>{
          check(a.length===b.length && a.every(([id,...values],i)=>id===b[i][0] &&
            values.every((v,j)=>Math.abs(v-b[i][j+1])<1.1)),label+' '+JSON.stringify({a,b}));
        };
        const flying = [...document.querySelectorAll('.fly-card')].map(c=>c.getAnimations().find(a=>a.effect.getTiming().duration===900));
        // Sample the real WAAPI timelines at 700 ms, independently of frame
        // drops during first paint in headless browsers.
        const motions=[...flying,...el('.fx-reserved').getAnimations({subtree:true})];
        for (const a of motions) { a.pause(); a.currentTime=700; }
        check(flying.every(a=>a.effect.getComputedTiming().progress<1),'antes da chegada');
        const open=positions();
        for (const a of motions) { if (a.effect.getComputedTiming().endTime>700) a.play(); else a.finish(); }
        await Promise.all(flights);
        compare(open,positions(),'a vaga voltou antes de pousar');
        const after=base.concat(incoming);
        deps.normalizePlayedMeld(after);
        set(after);
        const final=positions();
        compare(open,final,'a posição mudou depois do voo');
        for (const [i,card] of incoming.entries()) {
          const r=landed[i];
          compare([[card.id,r.left,r.top,r.width,r.height]],final.filter(v=>v[0]===card.id),'voo');
        }
      };
      await insert(all.slice(3,7),[all[2]]);
      await insert(all.slice(3,7),[all[7]]);
      await insert(all.slice(3,9),[all[9]]);
      await insert(all.slice(3,10),[all[10]]);
      await insert(all.slice(3,10),[all[1],{...all[1],id:'second'}]);
      await insert([all[3],all[4],{joker:true,id:'J'},all[6],all[7]],[all[5]]);
      tableMotion.resetTableMotion();
      await Promise.resolve();
      set(all.slice(1,7));      set([...all.slice(1,7),{joker:true,id:'j'}]);
      check(el('.fx-wave'),'suja');
      set(all.slice(1,8));
      check(count('.fx-wave')===2,'limpa');
      all[12].domStolen=true;
      all[12].domStealSource='vision';
      set(all.slice(1));
      check(el('.fx-trace') && el('.fx-memory') && el('.fx-card .dom-vision'),'real com selo');
      update();
      check(count('.fx-memory')===1,'snapshot duplicado');
      const neighbor=all.slice(4,7).map(c=>({...c,id:'n'+c.id,suit:'\u2660'}));
      teams[1].melds=[all.slice(1),neighbor];
      update();
      const adjacent=()=>el('[data-meld-key="1:1"]').getBoundingClientRect();
      const beforeFold=adjacent();
      teams[1].melds[0]=all.slice();
      update();
      const during=adjacent();
      const reserved=el('.compact-asas').getBoundingClientRect();
      check(during.top>=reserved.bottom || during.left>=reserved.right,'adjacent meld overlap');
      check(Math.abs(during.top-beforeFold.top)<1 && Math.abs(during.left-beforeFold.left)<1,'early reflow '+JSON.stringify([beforeFold,during]));
      check(el('.fx-memory-tag').textContent.includes('K'),'memory label');
      check(count('.fx-fold')===14 && count('.fx-ace')===2 && count('.fx-memory')===1,'par de ases sem repetir o roubo');
      for(const piece of document.querySelectorAll('.fx-fold')) {
        const flight=piece.getAnimations()[0];
        flight.pause();flight.currentTime=1610;
      }
      el('.compact-asas').replaceWith(el('.compact-asas').cloneNode(true));
      el('.compact-asas').classList.remove('fx-folding');
      update();
      check(getComputedStyle(el('.compact-asas')).opacity==='0','pilha antes da chegada');
      for(const piece of document.querySelectorAll('.fx-fold')) piece.getAnimations()[0].finish();
      await Promise.resolve();
      check(!el('.fx-fold') && !el('.fx-folding'),'pilha revelada');
      const slide=el('[data-meld-key="1:1"]').getAnimations().find(a=>a.effect.getKeyframes()[0].translate);
      if (slide) {
        slide.pause();
        slide.currentTime=0;
        const start=adjacent();
        slide.currentTime=280;
        const mid=adjacent();
        slide.finish();
        const end=adjacent();
        const distance=r=>Math.hypot(r.left-end.left,r.top-end.top);
        check(distance(start)>distance(mid) && distance(mid)>0,'gradual reflow');
      } else check(innerWidth<1000,'missing slide');
      state.lastAction={type:'undoMove'};
      set(all.slice(1));
      await Promise.resolve();
      check(!el('.table-fx'),'undo');
      state.lastAction=null;
      const chip=el('.current-player-chip');
      tableMotion.passTurn(chip,state);
      tableMotion.passTurn(chip,{...state,currentPlayer:0});
      tableMotion.passTurn(chip,{...state,currentPlayer:0});
      check(count('.turn-gleam')===1,'uma passagem por turno');
      const score=el('#scoreTeam1');
      score._scoreAnimationId=7;
      const font=getComputedStyle(score).fontSize;
      tableMotion.awardPoints(el('#teamPanel1'),score,250,7);
      const flight=el('.floating-score').getAnimations()[0];
      check(flight.effect.getTiming().duration===950,'pontos acompanhando o contador');
      flight.finish();
      await Promise.resolve();
      check(!el('.floating-score') && getComputedStyle(score).fontSize===font,'placar estável');
      const hand=document.createElement('div');
      hand.style.cssText='display:flex;position:fixed;top:30px;left:10px';
      hand.innerHTML='<div style="width:30px"></div><div data-card-id="a" style="width:30px"></div>';
      document.body.append(hand);
      const survivor=hand.lastChild;
      const close=tableMotion.prepareHandSlide(new Map([['a',survivor]]),[survivor]);
      hand.firstChild.remove();
      close();
      check(survivor.getAnimations()[0].effect.getKeyframes()[0].translate.startsWith('30px'),'fechar espaço na mão');
      hand.remove();
      deps.syncMoments(state);
      const changed={...state,domRecap:{control:{id:'change',from:900,lead:-200}}};
      deps.syncMoments({...changed,debugPaused:true,debugMutationFreezeId:'tmp'});
      check(!el('.dom-ceremony'),'aguarda a gravação');
      deps.syncMoments(changed);
      deps.syncMoments(changed);
      check(count('.dom-ceremony')===1 && !el('.table-fx'),'aviso único sem voo');
      deps.resetMoments();
      tableMotion.finalStrikeMotion(el('#teamPanel1'));
      check(el('.fx-shade'),'ataque final');
      tableMotion.resetTableMotion();
      await Promise.resolve();
      state.mode='1x1';
      update();
      const end=()=>{
        state.finished=true;state.winnerTeamId=1;state.discard=[{id:'last',rank:'3',suit:'♣'}];
        update();
        api.renderScores(api.computeScores(),1,true);
      };
      window.caseFx={end,update,api,state,tableMotion,check,el,count,deps};
      // The last card and settlement must not leak into a rematch.
      end();
      state.finished=false;
      state.matchStartedAt++;
      state.discard=[];
      update();
      await Promise.resolve();
      check(!el('.table-fx') && !el('#scoreBoard .score-team'),'nova partida');
      document.body.classList.add('game-performance-lite');
      tableMotion.finalStrikeMotion(el('#teamPanel1'));
      check(!el('.table-fx'),'modo leve');
      document.body.classList.remove('game-performance-lite');
      end();
      check(el('.fx-batida') && el('.fx-points') && el('.fx-card'),'batida e último instante');
    },'async '+appFunction('playRemoteAction')+'\nasync '+appFunction('flyRectToRect')+'\n'+['playDominationFriendSharedDraw','getRect','cardElById','stealFlightFrames','seatForPlayer','fallbackSeatRect','opponentAnchorRect','getOpponentAnchorRectById','handFlightRect','meldDropRect','tableFlightRect','makeFlyEl','meldElByKey','cardBasePoints','computeScores','computeTeamMeldScore','computeMeldKindMap','renderScores'].map(appFunction).join('\n')+'\n'+app.slice(app.indexOf('function applyBossMeldUiSurface('), app.indexOf('\n}', app.indexOf('function renderMelds()'))+2));
    await page.waitForSelector('#scoreBoard .score-team');
    await page.waitForFunction(()=>{
      const value = parseInt(document.querySelector('#scoreBoard .score-row span:last-child').textContent,10);
      return value>0 && value<125;
    },null,{timeout:2500});
    await page.evaluate(()=>{
      const {api,check,el}=caseFx;
      check(el('.fx-unscored'),'contagem');
      document.querySelector('#scoreSection').click();
      check(!el('.fx-unscored'),'pular');
      check(el('.score-team .total span:last-child').textContent===api.computeScores()[1].score.toLocaleString('pt-BR')+' pts','saldo');
    });
    await page.evaluate(()=>{
      const {state,update,end,el,check}=caseFx;
      state.finished=false;
      state.discard=[];
      state.isBetting=true;
      el('#scoreSection').style.display='none';
      update();end();
      document.body.click();
      check(el('.score-payment') && !el('.fx-unscored'),'pular direto ao Pix');
      state.finished=false;
      state.discard=[];
      el('#scoreSection').style.display='none';
      update();end();
    });
    await page.waitForSelector('#scoreBoard .score-payment',{state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('.fx-unscored,.table-fx'));
    await page.evaluate(()=>{
      const {api,check,el}=caseFx;
      check(el('.score-team .total span:last-child').textContent===api.computeScores()[1].score.toLocaleString('pt-BR')+' pts','saldo após contagem');
    });
    const devSource = ['debugMeld','debugEndGame','debugSetupWin'].map(name=>{
      const start=app.indexOf('window.'+name+' = async');
      assert.ok(start>0);
      return app.slice(start,app.indexOf('\n};',start)+3);
    }).join('\n')+'\nasync '+appFunction('finishGame')+'\n'+appFunction('teamHasGoodCanastra');
    await page.evaluate(async dev=>{
      const {state,update,api,check,el,count,deps}=caseFx;
      state.finished=false;
      state.matchStartedAt++;
      state.isBetting=false;
      state.teams[1].melds=[];
      state.deadChunksMax=[1,1];
      el('#scoreSection').style.display='none';
      update();
      const commands={...deps,ensureDevToolsAction:()=>true,debugTargetPlayer:()=>state.players[1],
        processDominationReward:async()=>null,processBossMeldChange:async()=>{},replayDebugBossTerminalPresentation:()=>{},
        commitState:async()=>true,newActionId:()=>crypto.randomUUID(),renderAll:()=>{
          update();
          if (state.finished) api.renderScores(api.computeScores(),state.winnerTeamId,true);
        }};
      Function(...Object.keys(commands),'let ignoreOwnActionId;'+dev)(...Object.values(commands));
      await window.debugMeld('limpa');
      check(el('.fx-wave'),'DevTools Limpa');
      await window.debugMeld('asas');
      check(count('.fx-fold')===14,'DevTools Ás-a-Ás');
      await window.debugSetupWin();
      check(state.players[1].hand.length===1 && state.deadChunksTaken[1]===1,'DevTools preparar batida');
      await window.debugEndGame();
      check(el('.fx-batida') && count('.fx-points')===2,'DevTools encerrar');
      document.body.click();
      check(!el('.fx-unscored') && el('.score-team'),'DevTools pular');
    },devSource);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.evaluate(()=>{
      const {state,update,end,el,check}=caseFx;
      state.finished=false;
      state.discard=[];
      update();end();
      check(!el('.table-fx,.fx-unscored'),'movimento reduzido');
    });
    assert.deepEqual(errors,[]);
    console.log('PASS table motion',width,height);
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
