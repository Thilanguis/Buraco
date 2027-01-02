import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {devToolsFixture,devToolsLabFixture} from './devtools-free-control-fixture.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const root=resolve('.'),evidence=resolve('.cache/devtools-free-control');await mkdir(evidence,{recursive:true});
const html=(await readFile('index.html','utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('class="account-pending"','');
const browser=await chromium.launch({channel:'msedge',headless:true});
try {for(const [width,height] of [[1024,768],[1376,1032],[1920,1080],[390,844]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true});
  const page=await context.newPage();
  await page.route('http://localhost/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:html.replace('</body>',`<script>${devToolsFixture}\ndevScenario.reset();document.body.classList.remove('account-pending');document.getElementById('gameSection').style.display='flex';document.body.append(document.getElementById('debugPanel'));window.toggleDebugPanel(true);</script></body>`)});
    try {return route.fulfill({path:resolve(root,'.'+path)});}catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto('http://localhost/');await page.waitForFunction(()=>window.devScenario);
  const app = await readFile('app.js','utf8');
  const controls = app.slice(app.indexOf("  const select = document.getElementById('debugMeldActor');"),app.indexOf("  const button = document.getElementById('decreeBtn');",app.indexOf('function renderDominationTools(')));
  await page.evaluate(source=>{
    devScenario.reset('1x1_dominacao');
    devScenario.seat(1);
    Function('isBossMode','activeDominationFriends', source)(()=>false,()=>[]);
  },controls);
  await page.locator('#devCanastraSide [data-side=opponent]').tap();
  assert.equal(await page.locator('#debugMeldActor').inputValue(),'player:0');
  await page.getByRole('button',{name:'Canastra Real',exact:true}).tap();
  await page.waitForFunction(()=>devScenario.state().teams[0].melds.length===1&&!window.devToolsMutationActive);
  assert.equal(await page.evaluate(()=>devScenario.state().teams[1].melds.length),0);
  await page.locator('#devCanastraSide [data-side=local]').tap();
  assert.equal(await page.locator('#debugMeldActor').inputValue(),'local');
  for(const mode of ['1x1','1x1_duploMorto','1x1_dominacao','1x2','2x2','1x3','boss_nemesis','boss_dimitrescu','boss_nehelenia','boss_banker','boss_matriarca','boss_dominadora']){
    await page.evaluate(mode=>devScenario.reset(mode),mode);
    await page.evaluate(()=>{devScenario.gate(new Promise(()=>{}));window.activeBotTurn={promise:new Promise(()=>{})};});
    await page.evaluate(()=>devScenario.interceptCommit(()=>{
      if(devScenario.state().debugMutationFreezeId && document.getElementById('pauseWatermark').style.display!=='none')
        throw new Error('Temporary operation flashed the frozen overlay');
      if(devScenario.state().debugMutationFreezeId && document.getElementById('debugPauseBtn').textContent.includes('Descongelar'))
        throw new Error('Temporary operation changed the explicit pause button');
    }));
    await page.getByRole('button',{name:'+5 Mão',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().players[0].hand.length===20);
    await page.waitForFunction(()=>!window.devToolsMutationActive);
    assert.equal(await page.evaluate(()=>devScenario.state().debugPaused),false);
    await page.getByRole('button',{name:'+30 Mão',exact:true}).click();
    await page.waitForFunction(()=>devScenario.state().players[0].hand.length===50);
    await page.getByRole('button',{name:'-5 Lixo',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().discard.length===5);
    await page.getByRole('button',{name:'Canastra Limpa',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().teams[0].melds.length===1);
    await page.waitForFunction(()=>!window.devToolsMutationActive);
    assert.equal(await page.evaluate(()=>devScenario.state().debugPaused),false);
    const panel=await page.locator('#debugPanel').evaluate(el=>({position:getComputedStyle(el).position,pointer:getComputedStyle(el).pointerEvents,z:getComputedStyle(el).zIndex}));
    assert.equal(panel.position,'fixed');assert.equal(panel.pointer,'auto');assert.equal(panel.z,'2147483646');
    assert.equal(await page.evaluate(()=>devScenario.log().normal),0);
    await page.locator('#debugPauseBtn').click();
    await page.waitForFunction(()=>devScenario.state().debugPaused&&!window.devToolsMutationActive);
    assert.equal(await page.locator('#pauseWatermark').evaluate(el=>el.style.display),'block');
    await page.getByRole('button',{name:'+5 Mão',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().players[0].hand.length===50&&!window.devToolsMutationActive);
    assert.equal(await page.evaluate(()=>devScenario.state().debugPaused),true);
    await page.locator('#debugPauseBtn').click();
    await page.waitForFunction(()=>!devScenario.state().debugPaused);
    for(const name of ['Canastra Suja','Canastra Real','Canastra Ás-a-Ás']){
      const before=await page.evaluate(()=>devScenario.state().teams[0].melds.length);
      await page.getByRole('button',{name,exact:true}).tap();
      await page.waitForFunction(before=>devScenario.state().teams[0].melds.length===before+1&&!window.devToolsMutationActive,before);
    }
    await page.getByRole('button',{name:'Prep: Pegar Morto',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().players[0].hand.length===1&&!window.devToolsMutationActive);
    await page.getByRole('button',{name:'Prep: Bater',exact:true}).click();
    await page.waitForFunction(()=>devScenario.state().deadChunksTaken[0]===1&&!window.devToolsMutationActive);
    await page.getByRole('button',{name:'❌ Terminar Jogo',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().finished&&!window.devToolsMutationActive);
    await page.getByRole('button',{name:'🔄 Reiniciar Partida',exact:true}).tap();
    await page.waitForFunction(()=>!devScenario.state().finished&&!window.devToolsMutationActive);
    const themes = page.locator('#debugPanel .dev-themes');
    if (!await themes.evaluate(el=>el.open)) await themes.locator('summary').click();
    for(const [id,field] of [['debugTableThemeSelect','tableTheme'],['debugDeckThemeSelect','deckTheme']]){
      const value=await page.locator('#'+id+' option').first().getAttribute('value');
      await page.locator('#'+id).selectOption(value);
      await page.waitForFunction(([field,value])=>devScenario.state()[field]===value&&!window.devToolsMutationActive,[field,value]);
    }
    await page.evaluate(mode=>{
      devScenario.reset(mode);
      devScenario.state().hasDrawnThisTurn=true;
      window.activeBotTurn={promise:new Promise(()=>{})};
    },mode);
    await page.getByRole('button',{name:'Assumir meu turno',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().currentPlayer===0&&!window.devToolsMutationActive);
    assert.deepEqual(await page.evaluate(()=>{
      const state=devScenario.state();
      return [state.turnNumber,state.hasDrawnThisTurn,state.players[0].hand.length,state.stock.length,window.activeBotTurn,state.debugPaused];
    }),[8,false,15,100,null,false]);
  }
  await page.evaluate(()=>{devScenario.reset('1x1_dominacao');devScenario.seat(1);devScenario.state().currentPlayer=0;document.getElementById('debugFriendControls').hidden=false;document.getElementById('debugVisionLab').hidden=false;document.getElementById('debugVisionLab').open=true;});
  for(const name of ['Colocar 1 amiga','Colocar 2 amigas','1 carta útil','2 cartas juntas']){
    const before=await page.evaluate(()=>devScenario.log().commits.length);
    await page.getByRole('button',{name,exact:true}).tap();
    await page.waitForFunction(before=>devScenario.log().commits.length>before&&!window.devToolsMutationActive,before);
  }
  await page.addScriptTag({type:'module',content:`
    import * as lab from '/js/boss/boss-debug-scenarios.js';
    import * as engine from '/js/boss/boss-engine.js';
    import * as registry from '/js/boss/boss-registry.js';
    import * as undo from '/js/game/undo-transaction.js';
    import * as revisions from '/js/game/boss-state-transaction.js';
    import {BossBuracoBot} from '/boss-bot.js';
    import * as cues from '/js/boss/ui/boss-immersion-cues.js';
    import * as presentation from '/js/boss/boss-presentation.js';
    import {createBossReactionPresenter} from '/js/boss/ui/boss-reaction-presenter.js';
    window.immersionAudios=[];
    window.labModules={lab,engine,registry,undo,revisions,BossBuracoBot,cues,presentation,createBossReactionPresenter};
  `});
  await page.waitForFunction(()=>window.labModules);
  await page.addScriptTag({content:devToolsLabFixture});await page.evaluate(()=>devLab.init());
  const labClick=async id=>{
    const commits=await page.evaluate(()=>devScenario.log().commits.length);
    await page.locator('#'+id).tap();
    await page.waitForFunction(before=>!window.devToolsMutationActive&&devScenario.log().commits.length>before,commits).catch(async error=>{
      console.log('Laboratory click failure',id,await page.evaluate(()=>({command:window.devToolsActiveCommand,error:devLab.errors(),messages:devScenario.log().messages.slice(-4),commits:devScenario.log().commits.length})));
      throw error;
    });
    assert.equal(await page.evaluate(()=>devLab.errors()),'',id);
  };
  await page.evaluate(()=>devLab.start('dimitrescu'));
  await page.locator('#debugBossLab').evaluate(el=>el.open=false);
  const carousel=page.locator('#debugBossCarousel');
  assert.equal(await carousel.isVisible(),true);
  assert.equal(await carousel.getByRole('button').count(),6);
  await carousel.evaluate(el=>el.scrollIntoView({block:'center'}));
  const carouselBounds=await carousel.boundingBox();
  const sessionBeforeDrag=await page.evaluate(()=>window.gameSessionId);
  await page.mouse.move(carouselBounds.x+carouselBounds.width-18,carouselBounds.y+25);
  await page.mouse.down();
  await page.mouse.move(carouselBounds.x+15,carouselBounds.y+25,{steps:8});
  await page.mouse.up();
  await page.waitForFunction(()=>document.getElementById('debugBossCarousel').scrollLeft>45);
  assert.equal(await page.evaluate(()=>window.gameSessionId),sessionBeforeDrag);
  await page.getByRole('button',{name:'Ver chefes à direita'}).tap();
  await carousel.locator('button[data-boss="nemesis"]').tap();
  await page.waitForFunction(()=>!window.devToolsMutationActive && devScenario.state().boss?.id==='nemesis');
  assert.equal(await page.evaluate(()=>devScenario.state().debugScenario),null);
  assert.equal(await page.locator('#debugBossLabBoss').inputValue(),'nemesis');
  assert.equal(await carousel.locator('button[data-boss="nemesis"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#debugBossLab').evaluate(el=>el.open),false);
  await page.locator('#debugBossLab').evaluate(el=>el.open=true);
  await page.locator('#debugBossLabBoss').selectOption('dimitrescu');
  assert.equal(await page.evaluate(()=>devScenario.state().boss.id),'nemesis');
  await carousel.locator('button[data-boss="dimitrescu"]').tap();
  await page.waitForFunction(()=>!window.devToolsMutationActive && devScenario.state().boss?.id==='dimitrescu');
  await page.screenshot({path:resolve(evidence,`roleta-chefes-${width}.png`)});
  const phaseButton=page.locator('#debugAdvanceBossPhase');
  for(const phase of [2,3]){
    assert.equal(await phaseButton.textContent(),`Avançar chefe para a fase ${phase}`);
    await labClick('debugAdvanceBossPhase');
    assert.equal(await page.evaluate(()=>devScenario.state().boss.phase),phase);
  }
  assert.equal(await phaseButton.isDisabled(),true);
  for(const boss of ['banker','dominadora','matriarca_esmeralda','dimitrescu','nehelenia','nemesis']){
    await page.evaluate(boss=>devLab.start(boss),boss);
    const immersion=page.locator('#debugBossLabImmersion');
    await immersion.evaluate(el=>{el.open=true;el.dispatchEvent(new Event('toggle'));});
    const select=page.locator('#debugBossLabImmersionCue');
    const firstAbility=await select.locator('option[value^="ability:"]').first().getAttribute('value');
    const firstTaunt=await select.locator('option[value^="taunt:"]').first().getAttribute('value');
    const beforeSpeech=await page.evaluate(()=>({state:JSON.stringify(devScenario.state()),commits:devScenario.log().commits.length}));
    for(const trigger of [firstTaunt,firstAbility]) {
      await select.selectOption(trigger);
      await page.locator('#debugBossLabImmersionMode').selectOption('both');
      await page.locator('#debugBossLabImmersionPlay').tap();
      assert.match(await page.locator('#debugBossLabImmersionStatus').textContent(),/^“.+”$/);
    }
    await page.locator('#debugBossLabImmersionStop').tap();
    assert.equal(await page.locator('#debugBossLabImmersionStatus').textContent(),'');
    assert.deepEqual(await page.evaluate(()=>({state:JSON.stringify(devScenario.state()),commits:devScenario.log().commits.length})),beforeSpeech);
    for(const kind of ['real','asas']){
      const checkAudio=boss==='nemesis'||(boss==='dimitrescu'&&kind==='real');
      const audioCount=await page.evaluate(()=>window.immersionAudios.length);
      await page.locator('#debugBossLabImmersionCue').selectOption('hurt-'+kind);
      await page.locator('#debugBossLabImmersionMode').selectOption(checkAudio?'both':'visual');
      await page.locator('#debugBossLabImmersionPlay').tap();
      await page.locator(`.boss-immersion-reaction[data-cue="hurt-${kind}"]`).waitFor();
      if(checkAudio){
        await page.waitForFunction(count=>window.immersionAudios[count]?.audio.currentTime>0,audioCount);
        const clips=await page.evaluate(count=>window.immersionAudios.slice(count).map(({file,audio})=>({file,duration:audio.duration})),audioCount);
        assert.equal(clips.length,1);
        assert.ok(clips[0].file.endsWith(`/${boss}/hurt-${kind}.mp3`));
        if(boss==='nemesis') assert.ok(Math.abs(clips[0].duration-(kind==='real'?.95:1.861))<.05);
        console.log('Laboratory native audio',boss,kind,width,clips[0].duration);
      }
    }
    await page.locator('#debugBossLabImmersionMode').selectOption('both');
    await page.locator('#debugBossLabImmersionCue').selectOption('death');
    const boardBeforePreview=await page.evaluate(()=>JSON.stringify(devScenario.state()));
    await page.locator('#debugBossLabImmersionPlay').tap();
    const scene=page.locator('.boss-immersion-cinematic');
    await scene.waitFor();
    assert.equal(await scene.getAttribute('data-boss'),boss);
    await page.waitForFunction(()=>window.immersionAudios.at(-1)?.audio.readyState>=1);
    const image=scene.locator('.boss-immersion-portrait');
    await image.evaluate(el=>el.decode());
    assert.equal(await image.evaluate(el=>getComputedStyle(el).objectFit),'contain');
    const frame=await scene.locator('.boss-immersion-frame').boundingBox();
    assert.ok(frame.x>=0&&frame.x+frame.width<=width&&frame.y>=0&&frame.y+frame.height<=height);
    if(boss==='nehelenia') assert.equal(await scene.locator('.boss-immersion-shard').count(),6);
    const choreography=await image.evaluate(el=>getComputedStyle(el).animationName);
    assert.ok(choreography.includes({banker:'banker',dominadora:'dominadora',matriarca_esmeralda:'matriarch',
      dimitrescu:'lady-collapse',nehelenia:'lady-base',nemesis:'nemesis'}[boss]));
    await scene.evaluate(el=>{for(const animation of el.getAnimations({subtree:true})){animation.pause();animation.currentTime=1450;}});
    await scene.screenshot({path:resolve(evidence,`imersao-${boss}-${width}.png`)});
    await scene.getByRole('button',{name:'Pular apresentação'}).click();
    assert.equal(await scene.count(),0);
    assert.equal(await page.evaluate(()=>JSON.stringify(devScenario.state())),boardBeforePreview);
    await page.locator('#debugBossLabImmersionCue').selectOption('win');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('#debugBossLabImmersionPlay').tap();
    assert.equal(await scene.getAttribute('data-static'),'true');
    await scene.getByRole('button',{name:'Pular apresentação'}).tap();
    await page.emulateMedia({reducedMotion:'no-preference'});
    if(boss==='dimitrescu'){
      await page.locator('#debugBossLabImmersionMode').selectOption('visual');
      for(const phase of [1,2,3]){
        await select.selectOption(`death:${phase}`);
        await page.locator('#debugBossLabImmersionPlay').tap();
        const portrait=phase===1?'boss-dimitrescu.png':`boss-dimitrescu-fase${phase}.png`;
        await page.locator(`.boss-immersion-lady-final .boss-immersion-portrait[src$="${portrait}"]`).waitFor();
        await scene.getByRole('button',{name:'Pular apresentação'}).tap();
      }
      await page.screenshot({path:resolve(evidence,`laboratorio-reorganizado-${width}.png`)});
    }
    if(boss==='nehelenia'){
      const voices=page.locator('#debugBossLabVoices');
      await voices.evaluate(el=>{el.open=true;});
      await page.waitForFunction(()=>document.getElementById('debugBossVoiceSample').options.length>=19);
      await page.locator('#debugBossVoiceSample').selectOption('nehelenia_sara-prison');
      await page.locator('#debugBossVoicePlay').click();
      await page.waitForFunction(()=>document.getElementById('debugBossVoiceAudio').currentTime>0);
      await voices.evaluate(el=>{el.open=false;});
      await page.waitForFunction(()=>document.getElementById('debugBossVoiceAudio').paused);
    }
    await page.evaluate(async boss=>{
      await devLab.start(boss);
      document.getElementById('debugMeldActor').value='current';
    },boss);
    await page.getByRole('button',{name:'Prep: Reforço',exact:true}).tap();
    await page.waitForFunction(()=>devScenario.state().lastAction?.type==='bossDebugReinforcement'&&!window.devToolsMutationActive);
    assert.deepEqual(await page.evaluate(()=>{
      const state=devScenario.state(),offer=window.labModules.engine.getCooperativeReinforcementStatus(state,0);
      return [state.currentPlayer,state.players[0].hand.length,state.hasDrawnThisTurn,state.deadPiles.flat().length,
        state.deadChunksTaken[0],state.teams[0].melds.length,state.discard.length,offer.count,state.debugPaused];
    }),[0,1,true,0,2,1,9,3,false]);
    await page.evaluate(boss=>devLab.start(boss),boss);
    await page.locator('#debugBossLabControls').evaluate(el=>el.open=true);
    await page.evaluate(()=>{devScenario.gate(new Promise(()=>{}));window.activeBotTurn={promise:new Promise(()=>{})};});
    for(const id of ['debugBossLabResourcePlus','debugBossLabResourceMinus','debugBossLabResourceNear','debugBossLabResourceZero'])await labClick(id);
    if(boss==='dimitrescu'||boss==='nemesis'){
      await page.locator('#debugBossLabCombatHp').fill('100');await labClick('debugBossLabCombatApply');
      assert.equal(await page.evaluate(()=>devScenario.state().boss.combatEntities[0].hp),100);
      await page.locator('#debugBossLabAdvanced').evaluate(el=>el.open=true);await labClick('debugBossLabUndo');
      assert.notEqual(await page.evaluate(()=>devScenario.state().boss.combatEntities[0].hp),100);
      const ids=await page.locator('#debugBossLabCombatEntity option').evaluateAll(options=>options.map(o=>o.value));
      for(const entity of ids){
        await page.locator('#debugBossLabCombatEntity').selectOption(entity);
        if(boss==='dimitrescu')await labClick('debugBossLabDaughterPrepare');
        await labClick('debugBossLabZombiePassive');
      }
      if(boss==='nemesis'){
        await page.evaluate(()=>devLab.start('nemesis','stars_hunt'));
        await page.locator('#debugBossLabCombatEntity').selectOption('infected');
        await page.locator('#debugBossLabZombiePlayer').selectOption('0');
        await page.waitForFunction(()=>!document.getElementById('debugBossLabZombieObjective').disabled);
        await labClick('debugBossLabZombieObjective');
      }
    }
    await page.locator('#debugBossLabAdvanced').evaluate(el=>el.open=true);await labClick('debugBossLabReset');
    await page.locator('#debugBossLabScenario').evaluate(el=>el.open=true);
    await labClick('debugBossLabPrepare');
    for(const id of ['debugBossLabBotSuccess','debugBossLabBotFailure']){
      await page.evaluate(boss=>devLab.start(boss),boss);
      if(id==='debugBossLabBotFailure')await page.evaluate(()=>{devScenario.state().debugPaused=true;});
      await labClick(id);
      if(id==='debugBossLabBotFailure')assert.equal(await page.evaluate(()=>devScenario.state().debugPaused),true);
    }
    console.log('Laboratory priority / real handlers, resources, prepare/reset, BOT, auxiliary/undo where applicable',boss,width,'PASS');
  }
  await page.screenshot({path:resolve(evidence,`panel-${width}.png`)});
  await context.close();console.log('DevTools mouse/touch, 12 modes, BOT turn, no permanent auto-pause, explicit freeze preserved, resume, panel stacking',width,'PASS');
}}finally{await browser.close();}
