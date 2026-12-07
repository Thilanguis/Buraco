import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const [app,markup]=await Promise.all([readFile('app.js','utf8'),readFile('index.html','utf8')]);
const html=markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('class="account-pending"','');
const extract=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const integrations=extract('function primeBossImmersion(', '\nfunction syncBossResourceSounds(')
  +extract('let bossResultFinishScheduled =', '\nlet bossPresentationKey =')
  +extract('function positionBossDialogueOverlay(', '\nfunction closeBossIntentHelp(')
  +extract('function renderBossCombatPanel(', '\nfunction presentBossDamageFeedback(')
  +extract('function presentBossResultAfterDeathFade(', '\nfunction renderBossResult(');
const browser=await chromium.launch({channel:'msedge',headless:true});
const root=resolve('.');
const evidence=resolve('.cache/boss-immersion-v2');
await mkdir(evidence,{recursive:true});
try {
  for (const [width,height] of [[1920,1080],[1376,1032],[1024,768],[390,844]]) {
    const page=await browser.newPage({viewport:{width,height}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('http://localhost/**',route=>{
      const path=new URL(route.request().url()).pathname;
      return path==='/' ? route.fulfill({contentType:'text/html',body:html}) : route.fulfill({path:resolve(root,'.'+path)});
    });
    await page.goto('http://localhost/');
    await page.addScriptTag({type:'module',content:`
      import {CANASTRA_AUDIO_WAIT_LIMIT,createBossImmersionTracker,createBossReactionPresenter,createBossImmersionRenderQueue,resolveBossImmersionAnchors} from '/js/boss/ui/boss-reaction-presenter.js';
      import {bossReactionCue,bossImmersionVictorySound} from '/js/boss/ui/boss-immersion-cues.js';
      import {getBossUiAdapter} from '/js/boss/ui/boss-ui-registry.js';
      import {renderCastleHud} from '/js/boss/ui/dimitrescu-castle-view.js';
      import {buildBossFinalPresentation} from '/js/boss/boss-presentation.js';
      import {buildBossDebugScenario,executeBossDebugScenarioVariant} from '/js/boss/boss-debug-scenarios.js';
      import * as engine from '/js/boss/boss-engine.js';
      const {beginBossTurn,advanceBossTurn,isBossTurnActive,setBossDamageTarget}=engine;
      const hud=document.getElementById('bossHud');
      const game=document.getElementById('gameSection');game.style.display='flex';
      hud.style.display='grid';
      let state, myPlayerIndex=0, bossImmersionMatch=null, bossImmersionLastPaint=null, resultPresented=false;
      const bossImmersionWithdrawals=new Map();
      const bossImmersionConfirmedRebirths=new Set();
      let bossFinalResultTimer,bossDeathResultTimer,bossDamageReactionTimer,bossDeathVisualSequence=0,results=0;
      const gameId='fixture', bossImmersionKey=s=>s?.boss?[gameId,s.mode,s.matchStartedAt,s.boss.id].join(':'):null;
      const getBossCanastraSounds=()=>[];
      const bossImmersionPaintKey=bossImmersionKey;
      const restoreLocalBossDamageTarget=()=>{}, pauseBlocksPlay=()=>false, renderNemesisOmegaAura=()=>{};
      const castleItemSelectionModel=()=>null, applySelectedCastleItem=()=>{}, cardFrontHTML=()=>'';
      const createBossCombatHelp=()=>document.createElement('button');
      const clearBossPortraitTerminalVisuals=()=>hud.querySelector('.boss-portrait').classList.remove('boss-death-fade');
      const renderBossResult=()=>{results++;};
      const isCurrentBossMode=()=>!!state?.boss;
      async function finishGame(winnerTeamId,{skipFinalStrike}={}){
        if (!skipFinalStrike) throw Error('A derrota pelo recurso não deve executar Ataque Final');
        Object.assign(state,{finished:true,winnerTeamId});
        confirmBossImmersionState(state);
        renderAll();
      }
      const bossImmersionTracker=createBossImmersionTracker();
      const audio=[], received=[];
      const settings={document,now:()=>1000,reducedMotion:()=>document.body.classList.contains('game-performance-lite'),
        onDialogueShown:()=>positionBossDialogueOverlay(hud),
        getAnchors:cue=>resolveBossImmersionAnchors(document,cue,{localPlayerId:state?.players[myPlayerIndex]?.id,
          getMeld:index=>document.querySelector('.meld-line[data-meld-key="0:'+index+'"]')}),
        playSound:(path,signal,{onStart,onFinish}={})=>{audio.push({path,signal,onFinish});onStart?.();}};
      const bossImmersion=createBossReactionPresenter(settings);
      const preview=createBossReactionPresenter({...settings,onDialogueShown:null,
        getDialogue:()=>document.getElementById('debugBossLabImmersionStatus')});
      const bossImmersionLab=preview;
      const bossImmersionQueue=createBossImmersionRenderQueue({requestFrame:requestAnimationFrame.bind(window),cancelFrame:cancelAnimationFrame.bind(window),
        currentMatch:()=>bossImmersionKey(state),present:batch=>{
          received.push(...batch.cues);
          bossImmersion.reactions(batch.bossId,batch.cues,batch);
          for (const cue of batch.cues) if (cue.id==='repel') bossImmersionWithdrawals.delete(cue.entityId);
        }});
      ${integrations}
      function renderAll(){
        if (state.boss.id==='nehelenia') engine.normalizeBossState(state);
        document.body.dataset.bossId=state.boss.id;
        renderBossCombatPanel(hud,state.boss);
        schedulePendingBossResultFinish();
        if (!state.finished) resultPresented=false;
        else if (!resultPresented && bossImmersionTracker.ready(state)) {
          resultPresented=true;
          presentBossResultAfterDeathFade();
        }
        bossImmersionLastPaint=bossImmersionPaintKey(state);
        bossImmersionQueue.painted();
      }
      function make(id,ability,phase,variant,target,match){
        const {state}=buildBossDebugScenario(null,{bossId:id,abilityId:ability,phase,variant,target});
        state.matchStartedAt=match;
        return state;
      }
      function advance(state){
        for(let i=0;i<15 && state.boss.bossFlow.stage!=='players';i++) advanceBossTurn(state,state.boss.bossFlow.endsAt+1);
      }
      window.live={
        accept(next,{pending=false,paint=true}={}) {
          state=structuredClone(next);
          if(!pending) confirmBossImmersionState(state);
          if(paint)renderAll();
        },
        renderAll,make,advance,engine,executeBossDebugScenarioVariant,audio,received,results:()=>results,state:()=>state,
        dialogue:(name,speech,heal)=>renderBossDialogue(hud,name,speech,heal),
        cue:(id,type,data)=>bossReactionCue(id,type,data),
        react:(id,cues)=>bossImmersion.reactions(id,cues,{match:bossImmersionKey(state),round:7}),
        audition:(id,cue)=>preview.reaction(id,cue,{match:'lab',preview:true}),
        ladyPreview:phase=>preview.showResult('dimitrescu',true,
          buildBossFinalPresentation({boss:{id:'dimitrescu',phase,result:{victory:true}}}),{match:'lab',preview:true,mode:'visual'}),
        closePreview:()=>preview.cancel(),
        resolve:(cue,viewer)=>resolveBossImmersionAnchors(document,cue,{localPlayerId:viewer,getMeld:index=>document.querySelector('.meld-line[data-meld-key="0:'+index+'"]')}),
      };
    `});
    await page.waitForFunction(()=>window.live);
    await page.evaluate(()=>{
      const game=live.make('nemesis','horde_invasion',3,'success','zombie_grabber',10);
      live.accept(game);
      live.engine.beginBossTurn(game,{first:true,now:1000,debug:true});
      window.entryGame=game;
      live.accept(game,{pending:true,paint:false});
    });
    assert.equal(await page.locator('.boss-immersion-reaction').count(),0);
    await page.evaluate(()=>live.accept(entryGame,{paint:false}));
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.equal(await page.locator('.boss-immersion-reaction').count(),0);
    await page.evaluate(()=>live.renderAll());
    const painted=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const target=document.querySelector('.boss-combat-entity[data-entity-id="grabber"]');
      done({status:entryGame.boss.combatEntities[0].status,received:live.received.map(cue=>cue.id),
        target:target?.getBoundingClientRect().toJSON(),hits:document.querySelectorAll('.boss-immersion-hit').length});
    }))));
    assert.ok(painted.hits,JSON.stringify({painted,errors}));
    await page.locator('.boss-immersion-hit[data-entity="grabber"][data-cue="enter"]').waitFor();
    await page.evaluate(()=>{
      live.advance(entryGame);
      live.executeBossDebugScenarioVariant(entryGame);
      entryGame.boss.combatEntities.find(entity=>entity.id==='grabber').transitionAt-=1500;
      live.accept(entryGame);
    });
    await page.locator('.boss-immersion-hit[data-entity="grabber"][data-cue="repel"]').waitFor();
    await page.locator('.boss-immersion-hit[data-cue="nemesis-repel"]:not([data-entity])').waitFor();
    const count=await page.evaluate(()=>live.received.length);
    await page.evaluate(()=>live.accept(entryGame));
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.equal(await page.evaluate(()=>live.received.length),count);
    await page.screenshot({path:resolve(evidence,`nemesis-expulsao-${width}.png`)});
    await page.evaluate(()=>{
      const undone=structuredClone(entryGame);
      undone.lastAction={type:'undoMove'};
      live.accept(undone);
    });
    assert.equal(await page.locator('#bossDialogueReactions .boss-immersion-reaction').count(),0);
    assert.equal(await page.locator('#bossDialoguePresentation').isVisible(),false);

    const checks=await page.evaluate(()=>{
      const label=document.getElementById('localPlayerLabel');label.style.display='block';label.textContent='Cooperador';
      const remote=document.getElementById('opponentTop');remote.dataset.playerId='1';
      const card=document.createElement('div');card.className='carta';card.dataset.cardId='locked';document.getElementById('handContainer').append(card);
      const meld=document.createElement('div');meld.className='meld-line';meld.dataset.meldKey='0:3';document.body.append(meld);
      const lock=live.cue('dominadora','collar',{playerId:0,cardId:'locked'});
      const breakCue=live.cue('dominadora','break',{meldIndex:3});
      const common=live.cue('nemesis','danger');
      const important=live.cue('nemesis','omega');
      const critical=live.cue('nemesis','killed',{entityId:'missing'});
      const playback=live.audio.length;
      live.dialogue('Nemesis','Fala da habilidade');
      live.react('nemesis',[common]);
      const liveSound=live.audio.at(-1);
      live.audition('nemesis',critical);
      const previewInLab=!!document.querySelector('#debugBossLabImmersionStatus [data-cue="killed"]') &&
        !document.querySelector('#bossDialogueReactions [data-cue="killed"]');
      live.closePreview();
      const previewDidNotCancel=!liveSound.signal.aborted;
      live.react('nemesis',[important,critical]);
      const waited=live.audio.length===playback+2 && !liveSound.signal.aborted;
      liveSound.onFinish();
      live.audio.at(-1).onFinish();
      return {
        lock:live.resolve(lock,0)[0]===card, remote:live.resolve({...lock,playerId:1},0)[0]===remote,
        meld:live.resolve(breakCue,0)[0]===meld, missing:live.resolve(critical,0).length===0,
        previewDidNotCancel,previewInLab,waited,realSounds:live.audio.slice(playback).map(cue=>cue.path.split('/').at(-1)),
      };
    });
    assert.deepEqual(checks,{lock:true,remote:true,meld:true,missing:true,previewDidNotCancel:true,previewInLab:true,waited:true,
      realSounds:['enter.mp3','killed-reaction.mp3','killed-reaction.mp3','omega.mp3']});
    const dialogue=page.locator('#bossDialoguePresentation');
    await dialogue.locator('[data-cue="omega"]').waitFor();
    assert.equal(await dialogue.locator('[data-cue="killed"]').count(),1);
    assert.equal(await dialogue.locator('#bossDialogueSpeech').textContent(),'“Fala da habilidade”');
    assert.equal(await page.locator('.boss-immersion-captions').count(),0);
    const bubble=await dialogue.boundingBox();
    assert.ok(bubble.x>=0 && bubble.x+bubble.width<=width && bubble.y>=0 && bubble.y+bubble.height<=height,JSON.stringify(bubble));
    await page.evaluate(()=>live.dialogue('Nemesis',''));
    assert.equal(await dialogue.locator('#bossDialogueSpeech').isVisible(),false);
    assert.equal(await dialogue.isVisible(),true);
    await page.evaluate(()=>{
      live.accept(live.make('matriarca_esmeralda','living_seed',1,'interactive','auto',13));
      const heal=live.cue('matriarca_esmeralda','heal');
      live.dialogue('Matriarca Esmeralda','',{text:heal.text,until:Date.now()+2500});
      live.react('matriarca_esmeralda',[heal]);
    });
    assert.equal(await dialogue.locator('#bossDamageReaction').isVisible(),true);
    assert.equal(await dialogue.locator('[data-cue="heal"]').count(),1);
    assert.equal(await dialogue.locator('[data-cue="heal"]').isVisible(),false);
    await page.evaluate(()=>live.dialogue('Matriarca Esmeralda',''));
    assert.equal(await dialogue.locator('[data-cue="heal"]').isVisible(),true);
    await page.evaluate(()=>{
      document.body.classList.add('game-performance-lite');
      const game=live.make('dimitrescu','crimson_brand',1,'interactive','auto',11);
      game.boss.currentIntent=null;game.boss.bossFlow={stage:'players'};game.currentPlayer=0;
      live.accept(game);
      live.engine.setBossDamageTarget(game,0,'cassandra');
      game.boss.combatEntities.find(daughter=>daughter.id==='cassandra').hp=1;
      live.engine.applyBossMeldTransition(game,{teamId:0,playerId:0,meldIndex:0,oldKind:'simple',newKind:'simple',
        cardsAdded:[{id:'real-test-card',rank:'K',suit:'♦'}],actionId:'real-cassandra-hit'});
      live.accept(game);
    });
    assert.equal(await page.locator('.boss-combat-entity[data-entity-id="cassandra"].is-dead').count(),1);
    await page.locator('.boss-immersion-reaction[data-cue="daughter"][data-static="true"]').waitFor();
    assert.equal(await page.locator('.boss-immersion-hit[data-cue="daughter"]').count(),0);
    await page.evaluate(()=>live.ladyPreview(3));
    const ladyScene=page.locator('.boss-immersion-lady-final');
    assert.equal(await ladyScene.getAttribute('data-static'),'true');
    assert.equal(await ladyScene.locator('.boss-immersion-lady-drop, .boss-immersion-lady-debris').count(),0);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>document.body.classList.remove('game-performance-lite'));
    for(const phase of [1,2,3]) {
      await page.evaluate(phase=>{
        const game=live.make('dimitrescu','crimson_brand',phase,'interactive','auto',14+phase);
        game.boss.currentIntent=null;
        game.boss.bloodLinkProtection=0;
        game.boss.bossFlow={stage:'players'};
        game.boss.hp=1;
        live.accept(game);
        live.engine.applyBossFinalStrike(game,0,0);
        if(!game.boss.result?.victory) throw Error('O ataque final deveria derrotar a Lady');
        game.finished=true;
        live.accept(game);
      },phase);
      await ladyScene.waitFor();
      const portrait=phase===1?'boss-dimitrescu.png':`boss-dimitrescu-fase${phase}.png`;
      assert.ok((await ladyScene.locator('.boss-immersion-portrait').getAttribute('src')).endsWith(portrait));
      assert.equal(await ladyScene.locator('.boss-immersion-lady-drop').count(),8);
      assert.equal(await ladyScene.locator('.boss-immersion-lady-debris').count(),3);
      const bloodTexture=await ladyScene.locator('.boss-immersion-lady-blood').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
      assert.match(bloodTexture,/linear-gradient/);
      await ladyScene.locator('.boss-immersion-portrait').evaluate(image=>image.decode());
      for(const [name,time,feature] of [['impacto',1440,'.boss-immersion-lady-blood'],['cinzas',2090,'.boss-immersion-lady-debris']]) {
        await ladyScene.evaluate((stage,time)=>{
          for(const animation of stage.getAnimations({subtree:true})) {
            animation.pause();
            animation.currentTime=time;
          }
        },time);
        assert.ok(await ladyScene.locator(feature).first().evaluate(el=>Number(getComputedStyle(el).opacity))>.25);
        if(name==='impacto') assert.equal(await ladyScene.locator('.boss-immersion-lady-debris').first().evaluate(el=>getComputedStyle(el).opacity),'0');
        await ladyScene.locator('.boss-immersion-frame').screenshot({path:resolve(evidence,`dimitrescu-fase${phase}-${name}-${width}.png`)});
      }
      await ladyScene.getByRole('button',{name:'Pular apresentação'}).click();
      assert.equal(await ladyScene.count(),0);
    }
    await page.evaluate(()=>{
      document.body.classList.remove('game-performance-lite');
      const game=live.make('banker','suit_audit',2,'interactive','auto',12);
      game.boss.currentIntent=null;game.boss.bossFlow={stage:'players'};game.boss.hp=1;
      live.accept(game);
      live.engine.applyBossFinalStrike(game,0,0);
      game.finished=game.boss.result.victory;
      window.terminalGame=game;
      live.accept(game,{pending:true});
    });
    assert.equal(await page.locator('.boss-immersion-cinematic').count(),0);
    await page.evaluate(()=>live.accept(terminalGame));
    const death=page.locator('.boss-immersion-cinematic[data-boss="banker"][data-outcome="fall"]');
    await death.waitFor();
    const terminalBefore=await page.evaluate(()=>live.results());
    await page.keyboard.press('Escape');
    assert.equal(await death.count(),0);
    assert.equal(await page.evaluate(()=>live.results()),terminalBefore+1);
    await page.evaluate(()=>live.accept(terminalGame));
    assert.equal(await death.count(),0);
    assert.equal(await page.evaluate(()=>live.results()),terminalBefore+1);
    await page.evaluate(()=>{
      const game=live.make('nehelenia','mirrored_meld',3,'interactive','auto',24);
      game.players[1].name='BOT Beatriz';
      game.boss.dreamMirrorMarksMigrated=true;
      game.boss.dreamMirrorMarksByPlayer={0:2.5,1:2.499999999999999};
      game.boss.hp=185;
      live.accept(game);
    });
    const mirrorEnd=page.locator('.boss-immersion-cinematic[data-boss="nehelenia"][data-outcome="victory"]');
    await mirrorEnd.waitFor();
    assert.deepEqual(await page.evaluate(()=>{const game=live.state();return [game.boss.hp,game.finished,game.winnerTeamId,game.boss.result.reason];}),[185,true,1,'five_dream_mirrors']);
    await mirrorEnd.getByRole('button',{name:'Pular apresentação'}).click();
    assert.equal(await mirrorEnd.count(),0);
    assert.deepEqual(errors,[]);
    console.log(`Motor + HUD + confirmação, prioridades, prévia, modo leve e undo — ${width}×${height}`);
    await page.close();
  }
} finally { await browser.close(); }
