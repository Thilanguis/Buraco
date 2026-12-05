import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {devToolsFixture} from './devtools-free-control-fixture.mjs';
import {TABLE_THEME_IDS} from '../js/themes.js';
import {getAudioBalance} from '../js/audio-balance.js';

const baseline=process.argv.includes('--before');
const app=await readFile(baseline?'.cache/auditoria-canastras/app-before.js':'app.js','utf8');
const markup=(await readFile('index.html','utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const extract=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const controls=devToolsFixture.replace('const renderAll=()=>{','const renderAll=()=>{window.audioRender?.();')
  .replace('const optimizeMeld=()=>{},normalizeMeldOrder=()=>{},classifyMeldForUi=()=>({kind:\'limpa\'});',
    'const optimizeMeld=meld=>window.meldRules.optimizeMeld(meld),normalizeMeldOrder=meld=>window.meldRules.normalizeMeldOrder(meld),classifyMeldForUi=meld=>window.meldRules.classifyMeldForUi(meld);');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const evidence=[];
try {
  for(const theme of TABLE_THEME_IDS){
    const page=await browser.newPage();
    await page.route('http://localhost/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/') return route.fulfill({contentType:'text/html',body:markup});
      return route.fulfill({path:resolve('.','.'+path)});
    });
    await page.goto('http://localhost/');
    await page.addScriptTag({content:controls});
    await page.addScriptTag({type:'module',content:`
      import * as audio from '/js/audio.js';
      import * as meldRules from '/js/game/played-meld.js';
      import {classifyMeldForUi} from '/js/game/played-meld.js';
      import {createBossState,applyBossMeldTransition,applyBossFinalStrike} from '/js/boss/boss-engine.js';
      import {CANASTRA_AUDIO_WAIT_LIMIT,createBossImmersionTracker,createBossReactionPresenter,waitForCanastraAudio} from '/js/boss/ui/boss-reaction-presenter.js';
      import {getBossDefinition} from '/js/boss/boss-registry.js';
      import {buildBossFinalPresentation} from '/js/boss/boss-presentation.js';
      window.meldRules=meldRules;
      const {ALL_CANASTRA_SFX, TABLE_CANASTRA_SFX, CANASTRA_SFX, TABLE_ASAS_SFX, DECK_MOVE_SFX,
        BOSS_SFX,sfxCardMove,sfxMyTurn,sfxSearch,sfxSteal,sfxHeartbeat,isSystemMuted,playSfxClone}=audio;
      const friendNoticeTracker={reset(){}},normalizeTableTheme=value=>value,activeDominationFriends=()=>[];
      const syncTableAmbientMusic=()=>{},pauseAmbientForDomination=()=>{};
      const friendSoundQueue={busy:false,cancel(){}};
      let audioUnlocked=false,audioCtx=null,gameId='audit';
      ${extract('function unlockAudio()', '\nfunction isMovableTwoOrJoker(')}
      ${extract('function playCanastraSfx(', '\nfunction playTone(')}
      ${extract('let canastraMemPrimed', '\nfunction newActionId(')}
      const entries=[],mediaPlay=HTMLMediaElement.prototype.play;
      const tracker=createBossImmersionTracker();
      const getBossCanastraSounds=()=>ALL_CANASTRA_SFX.filter(a=>!a.paused&&!a.ended);
      const bossImmersionSources=new Map();
      let activeBossVoice=null,bossVoiceVolume=0.4;
      const getBossVoiceVolume=()=>bossVoiceVolume,setBossVoiceDucking=()=>{};
      ${extract('function playBossImmersionSound(', '\nconst getBossCanastraSounds=')}
      const presenter=createBossReactionPresenter({document,
        waitForCanastra:signal=>waitForCanastraAudio(getBossCanastraSounds(),signal),
        playSound:playBossImmersionSound});
      const bossImmersionTracker=tracker,bossImmersion=presenter,bossImmersionLab={cancel(){}};
      const bossImmersionKey=()=>String(state?.matchStartedAt);
      const clearBossPortraitTerminalVisuals=()=>{};
      const renderBossResult=()=>{};
      let bossFinalResultTimer,bossDeathVisualSequence=0,bossDeathResultTimer,matchNumber=11;
      ${extract('function presentBossResultAfterDeathFade(', '\nfunction renderBossResult(')}
      const mediaForSource=new WeakMap(),gainForMedia=new WeakMap();
      const nativeMediaSource=AudioContext.prototype.createMediaElementSource;
      AudioContext.prototype.createMediaElementSource=function(media){
        const source=nativeMediaSource.call(this,media);
        mediaForSource.set(source,media);
        return source;
      };
      const nativeConnect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(destination,...args){
        const media=mediaForSource.get(this);
        if(media&&destination instanceof GainNode) gainForMedia.set(media,destination);
        return nativeConnect.call(this,destination,...args);
      };
      HTMLMediaElement.prototype.play=function(){
        const record={file:new URL(this.src).pathname,ms:performance.now(),action:window.auditAction,
          origin:new Error().stack.split('\\n').slice(2,6).join(' | '),volume:this.volume,
          mixerGain:gainForMedia.get(this)?.gain.value??1,muted:this.muted};
        entries.push(record);
        this.addEventListener('playing',()=>{record.playingMs=performance.now();record.durationMs=this.duration*1000;},{once:true});
        this.addEventListener('ended',()=>{record.endedMs=performance.now();},{once:true});
        if (!${baseline} && !['resident','dimitrescu'].includes(state?.tableTheme)) this.playbackRate=3;
        return mediaPlay.call(this);
      };
      document.addEventListener('click',unlockAudio,{once:true,capture:${!baseline}});
      window.audioRender=syncCanastraSfxFromState;
      window.audit={
        configure(theme,mode){devScenario.reset(mode);state.tableTheme=theme;document.body.classList.remove('account-pending');
          document.getElementById('gameSection').style.display='flex';document.body.append(document.getElementById('debugPanel'));
          window.toggleDebugPanel(true);resetCanastraSfxMemory();renderAll();},
        renders(){for(let i=0;i<4;i++) renderAll();},
        staleAndConfirmed(){
          const confirmed=state;
          state=structuredClone(state);
          state.teams[0].melds.pop();
          renderAll();
          state=structuredClone(confirmed);
          renderAll();
        },
        finish(){state.finished=true;
          if (${baseline}) playCanastraSfx('fim');
          else {playConfirmedClassicFinish(state);renderAll();playConfirmedClassicFinish(structuredClone(state));}
        },
        bossFinish(){state.boss={id:'dimitrescu'};playCanastraSfx('fim');playConfirmedClassicFinish(state);},
        battle(bossId,kind,{lethal=false,evolution=false,theme='feltro',voiceVolume=0.4}={}){
          presenter.cancel();
          devScenario.reset(getBossDefinition(bossId).mode);
          bossVoiceVolume=voiceVolume;
          Object.assign(state,{matchStartedAt:++matchNumber,tableTheme:theme,currentPlayer:0});
          state.players[0].name='Cooperador';
          state.boss=createBossState(bossId,31);
          state.boss.bossFlow={stage:'players'};
          if(bossId==='dimitrescu')state.boss.bloodLinkProtection=0;
          if(lethal)state.boss.hp=1;
          const card=(rank,index)=>({id:matchNumber+'-'+index,rank,suit:'♦',joker:rank==='JOKER'});
          const ranks=kind==='asas'?['A','2','3','4','5','6','7','8','9','10','J','Q','K','A']:
            kind==='real'?['2','3','4','5','6','7','8','9','10','J','Q','K','A']:
            kind==='limpa'?['4','5','6','7','8','9','10']:['4','5','6','7','8','9','JOKER'];
          const cards=ranks.map(card);
          meldRules.optimizeMeld(cards);meldRules.normalizeMeldOrder(cards);
          let oldKind='simple';
          if(evolution){state.teams[0].melds=[cards.filter(c=>c.rank!=='A'||c.id!==matchNumber+'-0')];oldKind='real';}
          tracker.observe(state);syncCanastraSfxFromState();
          state.teams[0].melds=[cards];
          const event=applyBossMeldTransition(state,{teamId:0,playerId:0,meldIndex:0,oldKind,newKind:classifyMeldForUi(cards).kind,cardsAdded:cards});
          if (!event) throw Error('Sem evento para '+bossId+'/'+kind+' em '+state.mode);
          const traceId=matchNumber+':'+bossId+':'+event.actionId;
          window.auditAction=traceId;
          if(lethal){applyBossFinalStrike(state,0,0);state.finished=true;}
          const batch=tracker.observe(state);
    renderAll();
          if(lethal)presentBossResultAfterDeathFade();
          else presenter.reactions(bossId,batch.cues,{match:bossImmersionKey(),round:1});
          return {event,batch,traceId};
        },
        entries:()=>entries,
        awardsAreIdle:()=>getBossCanastraSounds().length===0,
      };
    `});
    await page.waitForFunction(()=>window.audit);
    const mode=({cassino:'1x1_duploMorto',masmorra:'1x1_dominacao',ostentacao:'1x2',submissao:'1x3',findom:'2x2',
      resident:'boss_nemesis',dimitrescu:'boss_dimitrescu',lunar:'boss_nehelenia'})[theme] || '1x1';
    await page.evaluate(([theme,mode])=>audit.configure(theme,mode),[theme,mode]);
    for(const [kind,name] of [['limpa','Canastra Limpa'],['suja','Canastra Suja'],['real','Canastra Real'],['asas','Canastra Ás-a-Ás']]){
      await page.evaluate(id=>{window.auditAction=id;},`devtools:${kind}`);
      await page.getByRole('button',{name,exact:true}).click();
      await page.waitForFunction(()=>!window.devToolsMutationActive);
      await page.evaluate(()=>audit.renders());
      if(!baseline) await page.evaluate(()=>audit.staleAndConfirmed());
    }
    await page.evaluate(()=>{window.auditAction='fim';audit.finish();});
    if(!baseline) await page.evaluate(()=>{window.auditAction='fim-chefe';audit.bossFinish();});
    await page.waitForTimeout(100);
    const entries=await page.evaluate(()=>audit.entries());
    evidence.push({theme,mode,entries});
    if(!baseline){
      for(const kind of ['limpa','suja','real','asas']) {
        const paths=entries.filter(row=>row.action===`devtools:${kind}`);
        assert.equal(paths.length,1,JSON.stringify({theme,kind,paths}));
        assert.match(paths[0].file,kind==='asas'?/as-a-as|asas-lunar/:new RegExp('canastra-'+kind));
      }
      assert.equal(entries.find(row=>row.action==='fim').file,'/assets/sfx/fim-de-jogo.mp3');
      assert.equal(entries.filter(row=>row.action==='fim').length,1);
      assert.equal(entries.filter(row=>row.action==='fim-chefe').length,0);
      if(theme==='resident'||theme==='dimitrescu'){
        const real=entries.find(row=>row.action==='devtools:real');
        assert.equal(real.file,'/assets/sfx/canastra-real-resident.mp3');
        await page.waitForFunction(()=>audit.awardsAreIdle());
        const bossId=theme==='resident'?'nemesis':'dimitrescu';
        const scenarios=theme==='resident'?[['real',false,.4],['asas',false,.4],['real',true,.4],['real',false,0]]:[['real',false,.4]];
        for(const [kind,lethal,voiceVolume] of scenarios){
          const {traceId}=await page.evaluate(([id,kind,theme,lethal,voiceVolume])=>
            audit.battle(id,kind,{theme,lethal,voiceVolume,evolution:kind==='asas'}),[bossId,kind,theme,lethal,voiceVolume]);
          const medal=kind==='real'?'/canastra-real-resident.mp3':'/canastra-as-a-as-resident.mp3';
          const next=lethal?`/${bossId}/death.mp3`:`/${bossId}/hurt-${kind}.mp3`;
          await page.waitForFunction(([traceId,suffix])=>audit.entries().some(row=>
            row.action===traceId&&row.file.endsWith(suffix)&&row.endedMs),[traceId,voiceVolume?next:medal]);
          if(!voiceVolume) await page.evaluate(()=>new Promise(requestAnimationFrame));
          const rows=await page.evaluate(id=>audit.entries().filter(row=>row.action===id),traceId);
          const [award,reaction]=rows;
          assert.equal(rows.length,voiceVolume?2:1,JSON.stringify(rows));
          assert.ok(award.file.endsWith(medal));
          if(kind==='real') assert.ok(award.durationMs>=2900&&award.durationMs<=3000);
          if(voiceVolume){
            assert.ok(reaction.file.endsWith(next));
            assert.ok(award.endedMs<=reaction.playingMs);
            if(!lethal){
              const expected=voiceVolume*getAudioBalance(reaction.file).gain;
              assert.ok(Math.abs(reaction.volume*reaction.mixerGain-expected)<1e-6,JSON.stringify(reaction));
            }
          }
          evidence.push({theme,bossId,kind,lethal,voiceVolume,rows});
        }
      }
      if(theme==='feltro'){
        const battles=[];
        evidence.push({battles});
        for(const bossId of ['banker','dominadora','matriarca_esmeralda','dimitrescu','nehelenia','nemesis']){
          for(const kind of ['real','asas']){
            const {event,traceId}=await page.evaluate(([id,tier])=>audit.battle(id,tier,{evolution:tier==='asas'}),[bossId,kind]);
            const medal=kind==='real'?'canastra-real.mp3':'canastra-as-a-as.mp3';
            const pain=`/${bossId}/hurt-${kind}.mp3`;
            await page.waitForFunction(p=>audit.entries().some(row=>row.file.endsWith(p)&&row.playingMs),pain);
            const rows=await page.evaluate(id=>audit.entries().filter(row=>row.action===id),traceId);
            assert.equal(rows.filter(row=>row.file.endsWith(medal)).length,1);
            assert.equal(rows.filter(row=>row.file.endsWith(pain)).length,1);
            assert.ok(rows.find(row=>row.file.endsWith(medal)).endedMs<=rows.find(row=>row.file.endsWith(pain)).playingMs);
            battles.push({bossId,kind,event,rows});
          }
        }
        const {event,traceId}=await page.evaluate(()=>audit.battle('banker','real',{lethal:true}));
        await page.waitForFunction(()=>audit.entries().some(entry=>entry.file.endsWith('/banker/death.mp3')&&entry.playingMs));
        const rows=await page.evaluate(id=>audit.entries().filter(row=>row.action===id),traceId);
        assert.ok(rows.find(row=>row.file.endsWith('/canastra-real.mp3')).endedMs<=rows.find(row=>row.file.endsWith('/banker/death.mp3')).playingMs);
        assert.ok(!rows.some(row=>row.file.includes('hurt-')||row.file.endsWith('/fim-de-jogo.mp3')));
        battles.push({bossId:'banker',kind:'real-letal',event,rows});
      }
    }
    await page.close();
  }
} finally {
  await mkdir('.cache/auditoria-canastras',{recursive:true});
  await writeFile(`.cache/auditoria-canastras/${baseline?'antes':'depois'}.json`,JSON.stringify(evidence,null,2));
  await browser.close();
}
