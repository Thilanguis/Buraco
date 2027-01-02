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
  for (const [width, height, touch] of [[3759, 1850, false], [1440, 1000, false], [1024, 768, true], [768, 1024, true], [390, 844, true], [844, 390, true]]) {
    if (process.env.DOM_PORTRAIT_ONLY === '1' && width > height) continue;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    await page.goto(origin);
    await page.evaluate(async functions => {
      const ui = await import('/js/game/domination-friend-ui.js');
      const seats = await import('/js/game/opponent-seats.js');
      const engine = await import('/js/game/domination-friend.js');
      const card = i => ({ id: `card-${i}`, rank: String(3 + i % 7), suit: '♠', back: i % 2 ? 'red' : 'blue' });
      const hand = Array.from({ length: 11 }, (_, i) => card(i));
      const state = { mode: '1x1_dominacao', currentPlayer: 1, turnNumber: 1, stock: hand, deadPiles: [hand],
        teams: [{id:0,melds:[]},{id:1,melds:[]}], domRecap:{steals:0,perfect:0,combos:0,peak:0,recovery:0},
        players: [{ id: 0, name: 'Adversário', hand }, { id: 1, name: 'Biel', hand: [...hand] }] };
      const deps = { state, myPlayerIndex: 1, ...seats, ...engine, isCurrentBossMode: () => false,
        activeMatriarchTargetPlayerIds: () => new Set(), renderBossVaultSlot: el => { el.style.display = 'none'; },
        dominationFeatureEnabled: () => true, syncMythicPhase: () => {}, ensureCardId: () => {},
        getBossPendingChoice: () => null, getBossCardEffect: () => null, getBossCardBlockFeedback: () => null,
        bossSwapReceivedHighlights: new Map(), selectedHandIndexes: new Set(), suitClass: () => 'black', deckFaceClass: () => '',
        castleItemSelectionModel: () => null, pendingStockCardIds: new Set(), getBossUiAdapter: () => null,
        ...await import('/js/game/card-face.js') };
      const renderers = new Function(...Object.keys(deps), `${functions}\nreturn {renderHand,renderOpponentHands,opponentAnchorRect};`)(...Object.values(deps));
      for (const id of ['loadingScreen', 'configSection', 'videoContainer']) document.getElementById(id)?.remove();
      document.getElementById('gameSection').style.display = 'flex';
      document.body.dataset.tableTheme = 'cassino';
      document.body.dataset.deckTheme = 'dominacao';
      document.getElementById('powerBtn').style.display = 'inline-block';
      document.querySelector('#drawStockBtn .pile-card-inner').className += ' back-blue';
      document.getElementById('discardFace').textContent = '7 ♠';
      document.getElementById('message').textContent = 'Partida iniciada!';
      // Dense melds expose side collisions, but use the real table/card CSS.
      for (const id of ['meldsP1', 'meldsP2']) document.getElementById(id).innerHTML = Array.from({length: 6}, () =>
        `<div class="meld-line"><div class="meld-line-cards">${hand.slice(0, 7).map(c => `<div class="carta mini">${c.rank} ♠</div>`).join('')}</div><div class="meld-meta">Canastra limpa</div></div>`).join('');
      const render = () => { renderers.renderOpponentHands(); renderers.renderHand(); ui.renderDominationFriend(state, 1); };
      window.fixture = { state, render, ...renderers, ui, engine, hand, card };
      render();
      // Finish only the intro transition so screenshots compare settled play.
      for (const animation of document.getElementById('gameSection').getAnimations()) {
        if (animation.animationName === 'smoothTableReveal') animation.finish();
      }
    }, ['handFlightRect','tableFlightRect','renderHand', 'renderOpponentHands', 'seatForPlayer', 'opponentAnchorRect', 'getOpponentAnchorRectById', 'fallbackSeatRect'].map(appFunction).join('\n'));
    const measure = () => page.evaluate(() => Object.fromEntries(['#opponentTop', '.board-center', '.board-melds', '.board-middle', '#handContainer', '#drawStockBtn', '#drawDiscardBtn', '.player-actions'].map(selector => {
      const el = document.querySelector(selector), r = el.getBoundingClientRect(), css = getComputedStyle(el);
      return [selector, [r.x, r.y, r.width, r.height, css.paddingLeft, css.paddingRight]];
    })));
    const before = await measure();
    await page.evaluate(async source => {
      const deps = { ...await import('/js/game/card-face.js'), state: fixture.state,
        ...await import('/js/game/played-meld.js'), ...await import('/js/game/domination-dev-tools.js'), ...await import('/js/game/pix-goals.js'),
        appendDominationRecap: fixture.ui.appendDominationRecap, recordDominationLead: fixture.engine.recordDominationLead, sortHand() {},
        isValidBossSequence: (await import('/js/boss/boss-engine.js')).isValidBossSequence,
        opponentAnchorRect: fixture.opponentAnchorRect, ANIM_MS: 900, ANIM_EASE: 'linear',
        audioUnlocked:false, isDebugMode:true, playCardMove() {} };
      new Function(...Object.keys(deps), source)(...Object.values(deps));
      fixture.beforePreview = JSON.stringify(fixture.state);
      document.getElementById('previewStealBtn').click();
      document.getElementById('previewStealBtn').click();
    }, [appFunction('handFlightRect'), appFunction('tableFlightRect'), appFunction('cardBasePoints'), appFunction('computeTeamMeldScore'), appFunction('computeScores'), appFunction('isValidSequenceMeld'),
      app.slice(app.indexOf('const friendMeldRules ='), app.indexOf('const evaluateDominationVisionHint =')),
      appFunction('makeFlyEl'), appFunction('stealFlightFrames'), 'async ' + appFunction('flyRectToRect'),
      app.slice(app.indexOf('async function previewDominationSteal()'),app.indexOf('window.stealCard = async'))].join('\n'));
    assert.equal(await page.locator('.dom-steal-flight .dom-vision').count(), 1);
    if (process.env.DOM_SHOTS && width === 1024) {
      await page.waitForTimeout(420);
      await page.screenshot({path:process.env.DOM_SHOTS + '/steal-tablet.png'});
    }
    await page.locator('.dom-steal-flight').waitFor({state:'detached', timeout:6000});
    assert.equal(await page.locator('.dom-steal-flight').count(), 0);
    await page.evaluate(async source => {
      const faces = await import('/js/game/card-face.js');
      const deps = {...faces, state:fixture.state, myPlayerIndex:1, ANIM_MS:950,
        getRect:el=>el.getBoundingClientRect(), opponentAnchorRect:fixture.opponentAnchorRect,
        playCardMove(){}, impactAtRect(){}};
      const play = new Function(...Object.keys(deps), source+';return playRemoteAction;')(...Object.values(deps));
      const card = {rank:'A', suit:'♣', id:'bonus', back:'red', domStolen:true, domStealSource:'bonus', _isEndgameSteal:true};
      fixture.bonusFlight = play({type:'dominatorBonus',kind:'limpa',playerId:1,drawnCards:[card]});
      fixture.bonusFace = faces.cardFrontHTML(card);
    }, [appFunction('handFlightRect'), appFunction('tableFlightRect'), appFunction('makeFlyEl'), appFunction('stealFlightFrames'), 'async '+appFunction('flyRectToRect'),
        'async '+appFunction('playRemoteAction')].join('\n'));
    assert.equal(await page.locator('.dom-steal-flight .dom-bonus').count(),1);
    assert.equal(await page.locator('.dom-steal-flight .dom-untracked').count(),0);
    assert.ok(await page.locator('.dom-steal-flight').evaluate(el=>{
      const hand = document.createElement('div');
      hand.innerHTML = fixture.bonusFace;
      return hand.innerHTML === el.innerHTML;
    }));
    if (process.env.DOM_SHOTS && width===1024) {
      const flight = page.locator('.dom-steal-flight');
      await flight.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=470;}));
      await flight.screenshot({path:process.env.DOM_SHOTS+'/bonus-flight.png'});
      await flight.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.play()));
    }
    await page.evaluate(()=>fixture.bonusFlight);
    await page.evaluate(async () => {
      const moments = await import('/js/game/domination-moments.js');
      window.replaySounds = [];
      moments.setReplayAudio(kind=>({
        play:async()=>window.replaySounds.push(kind),
        pause:()=>window.replaySounds.push('stop')
      }));
      const cluster = document.createElement('div');
      cluster.className = 'title-score-cluster';
      document.querySelector('#teamPanel2 .meld-title').append(cluster);
      const state = structuredClone(fixture.state);
      state.domRecap.timeline = [[1,0,''],[2,-300,''],[3,870,'Roubo']];
      window.checkMoment = (id, from, lead, firstCrown = false) => {
        state.domRecap.control = {id,from,lead,firstCrown};
        moments.syncMoments(state);
      };
      moments.syncMoments(state);
      window.checkMoment('a',0,1670);
      window.checkMoment('a',0,1670);
      window.endMoments = () => { moments.resetMoments(); cluster.remove(); };
    });
    assert.equal(await page.locator('.dom-ceremony').count(),1);
    assert.ok(await page.locator('.dom-ceremony').evaluate(el =>
      el.getBoundingClientRect().bottom <= el.closest('.grow').getBoundingClientRect().top));
    assert.match(await page.locator('.dom-ceremony').innerText(), /Controle/);
    await page.evaluate(() => window.checkMoment('b',1670,200));
    assert.match(await page.locator('.dom-ceremony').innerText(), /Resistência/);
    await page.evaluate(() => document.querySelector('.dom-chart-open').click());
    assert.match(await page.locator('dialog .dom-chart output').innerText(), /Biel liderava por 870 pontos/);
    await page.locator('dialog[open] button').click();
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.evaluate(() => window.checkMoment('c',1600,100));
    assert.equal(await page.locator('.dom-crown b').count(),0);
    await page.emulateMedia({ reducedMotion:'no-preference' });
    await page.evaluate(() => {
      window.checkMoment('d',100,8000,true);
      window.checkMoment('d',100,8000,true);
    });
    assert.equal(await page.locator('.dom-coronation').count(),1);
    assert.equal(await page.locator('.dom-coronation i:not(.dom-royal)').count(),6);
    await page.evaluate(() => {
      window.checkMoment('e',8000,3000);
      window.checkMoment('f',3000,8000,true);
    });
    assert.equal(await page.locator('.dom-coronation').count(),0);
    await page.evaluate(() => window.endMoments());
    const dialog = page.locator('dialog.friend-reward-preview[open]');
    const total = dialog.locator('.dom-recap > details > summary b').last();
    for (const count of ['full', 3, 1, 2, 4]) {
      await page.evaluate(n => {
        document.getElementById('previewRewardCount').value = String(n);
        document.getElementById('previewFriendRewardsBtn').click();
      }, count);
      assert.equal(await dialog.count(), 1, errors.join(', '));
      assert.equal(await dialog.locator('select, details[open]').count(), 0);
      assert.equal(await dialog.locator('.dom-recap > details').count(), 3);
      assert.equal(await dialog.locator('.pix-recap').count(),1);
      assert.match(await dialog.locator('.pix-recap > summary').textContent(), /Metas e bônus Pix.*R\$/);
      assert.equal(await dialog.locator('.pix-recap .goal-item').count(), 9);
      assert.equal(await dialog.locator('.pix-milestone').count(),5);
      assert.equal(await dialog.locator('.pix-legend .pix-dot').count(),4);
      assert.equal(await dialog.locator('.pix-recap .goal-item .pix-track').count(),9);
      assert.equal(await dialog.locator('.pix-recap .pix-track .pix-dot').count(),23);
      assert.equal(await dialog.locator('.pix-tiers .pix-step .pix-dot').count(),9);
      assert.equal(await dialog.locator('.pix-recap .pix-tiers').count(), 2);
      const expected = count === 'full' ? '5' : String(count - 1);
      assert.equal(await total.textContent(), expected);
      if (count === 'full') {
        await dialog.evaluate(el => el.querySelectorAll('details > summary').forEach(head => head.click()));
        const contents = await dialog.innerText();
        for (const label of ['Biel','Limpa','Suja','Real','Ás-a-Ás']) assert.ok(contents.includes(label), contents);
        assert.equal(await dialog.locator('.dom-recap > details > details[open]').count(), 5);
        const paths = dialog.locator('details.recap-path[open]');
        assert.equal(await paths.count(), 6);
        assert.match(await paths.first().innerText(), /Jogo 3 · ♣[\s\S]*T13 · Limpa[\s\S]*Biel[\s\S]*T14 · Real[\s\S]*Bruna/);
        assert.equal(await paths.nth(1).locator('.recap-steps > .recap-line').count(), 3);
        await dialog.getByText('Rever turno', {exact:false}).click();
        const replay = page.locator('.moment-replay');
        await replay.getByRole('button',{name:'Velocidade de reprodução'}).click();
        assert.equal(await replay.locator('.moment-controls button').last().innerText(),'2×');
        assert.match(await replay.locator('.moment-caption').textContent(), /Antes/);
        const pause = replay.getByText('Pausar',{exact:true});
        if (await pause.isVisible()) await pause.click();
        assert.deepEqual(await replay.locator('.moment-head b').allTextContents(),['320','1130']);
        for (const [kind,fresh,total] of [['Limpa',7,1375],['Real',6,1740],['Ás-a-Ás',1,2255]]) {
          await replay.getByText('Próxima ›').click();
          assert.ok((await replay.locator('.moment-caption').textContent()).includes(kind));
          assert.equal(await replay.locator('.fresh').count(),fresh);
          const changed = replay.locator('.moment-meld.changed');
          assert.equal(await changed.locator('.meld-tag').innerText(),kind);
          if (kind==='Ás-a-Ás') {
            assert.equal(await changed.locator('.asas-top').count(),1);
            assert.equal(await changed.locator('.asas-stack-count').innerText(),'14 cartas');
          } else {
            assert.equal(await changed.locator('.canastra-fechada').count(),1);
          }
          if (width===390 && process.env.DOM_SHOTS && kind==='Limpa') {
            await page.waitForTimeout(950);
            await replay.screenshot({path:process.env.DOM_SHOTS+'/replay-limpa.png'});
          }
          assert.deepEqual(await replay.locator('.moment-head b').allTextContents(),['320',String(total)]);
          assert.equal(await replay.evaluate(node=>node.scrollWidth>node.clientWidth),false);
        }
        assert.match(await replay.locator('.moment-breakdown').textContent(), /500 de bônus · Turno \+1125/);
        assert.equal(await replay.locator('.moment-meld.changed .dom-bonus').count(),1);
        assert.equal(await replay.locator('.moment-board .dom-vision').count(),1);
        assert.deepEqual(await page.evaluate(()=>window.replaySounds),['limpa','stop','real','stop','asas']);
        if (width===390 && process.env.DOM_SHOTS) {
          await page.waitForTimeout(800);
          await replay.screenshot({path:process.env.DOM_SHOTS+'/replay-turn.png'});
        }
        await replay.getByText('‹ Anterior').click();
        assert.equal(await page.evaluate(()=>window.replaySounds.at(-1)),'stop');
        assert.equal(await replay.locator('.fresh').count(),6);
        const landed = await replay.locator('.fresh').first().elementHandle();
        await replay.getByText('Continuar',{exact:true}).click();
        await replay.getByText('Pausar',{exact:true}).click();
        assert.equal(await landed.evaluate(node=>node.isConnected),true);
        await replay.locator('input').press('Home');
        assert.equal(await replay.locator('.fresh').count(),0);
        await replay.getByText('Sair',{exact:true}).click();
        assert.equal(await dialog.isVisible(),true);
        await dialog.locator('.dom-chart input').press('Home');
        assert.match(await dialog.locator('.dom-chart output').innerText(), /No turno 1, o placar estava empatado\./);
        await dialog.locator('.dom-jump').first().click();
        assert.match(await dialog.locator('.dom-chart output').innerText(), /No turno 10, Biel liderava por 45 pontos\.\s+Bruna e Nathalia entraram na partida\./);
        await dialog.locator('.dom-jump').last().click();
        assert.match(await dialog.locator('.dom-chart output').innerText(), /No turno 12, Biel liderava por 315 pontos\.\s+Bruna somou 270 pontos para a equipe\. Houve roubo de cartas\./);
        assert.deepEqual(await dialog.locator('.dom-axis strong').allTextContents(), ['515 pts','200 pts']);
        if (width === 390 && process.env.DOM_SHOTS) {
          await dialog.locator('.dom-chart').evaluate(el => el.scrollIntoView({block:'center'}));
          await page.waitForTimeout(600);
          await dialog.screenshot({path:process.env.DOM_SHOTS + '/moments.png'});
        }
        assert.equal(await dialog.locator('.recap-note').count(), 3);
        assert.match(contents, /Nathalia fechou a única Ás-a-Ás/);
        assert.match(contents, /Bruna fechou a Real com cartas de Nathalia e Biel/);
        assert.match(contents, /Canastras com cartas roubadas/);
        assert.match(contents, /1935 pts/);
        assert.match(contents, /375 pts/);
        const grid = dialog.locator('.recap-melds');
        assert.deepEqual(await grid.locator('thead th').allTextContents(), ['Jogador','Suja','Limpa','Real','Ás-a-Ás','Total']);
        assert.deepEqual(await grid.locator('tbody tr').first().locator('td').allTextContents(), ['1','1','–','–','2']);
        assert.ok(await grid.evaluate(el => [...el.querySelectorAll('th')].every(th => th.scrollWidth <= th.clientWidth + 1)));
        const chips = dialog.locator('.dom-recap > details:last-child > .recap-person .recap-cards');
        assert.equal(await chips.locator('span').count(), 5);
        assert.equal(await chips.locator('.dom-vision').count(),2);
        assert.equal(await chips.locator('.dom-bonus').count(),3);
        assert.equal(await dialog.locator('.dom-recap .dom-untracked').count(),0);
        const tops = await chips.first().locator('span').evaluateAll(cards => cards.map(c => c.getBoundingClientRect().top));
        assert.equal(tops.length, 3);
        assert.equal(new Set(tops).size, 1);
      }
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      if (count === 'full') {
        if (width===390 && process.env.DOM_SHOTS) {
          await dialog.locator('details.recap-path').first().evaluate(el=>el.scrollIntoView({block:'center'}));
          await dialog.screenshot({path:process.env.DOM_SHOTS+'/recap-path.png'});
          for (const [index,name] of ['placar','canastras','roubos'].entries()) {
            await dialog.evaluate((el,i)=>{
              el.querySelectorAll('.dom-recap > details').forEach((d,n)=>d.open=n===i);
              el.scrollTop=0;
            },index);
            await dialog.screenshot({path:process.env.DOM_SHOTS+'/recap-'+name+'.png'});
          }
        }
        await dialog.evaluate(el => {
          for (const d of el.querySelectorAll('details')) d.open = !!d.querySelector('.recap-melds');
          el.scrollTop = 0;
        });
        if (width === 390 && process.env.DOM_SHOTS) await dialog.screenshot({ path: process.env.DOM_SHOTS + '/dom-recap-mobile.png' });
      }
      await dialog.getByText('Partida atual').click();
      assert.equal(await dialog.locator('.recap-note, details[open]').count(), 0);
      assert.equal(await total.textContent(), '0');
      await dialog.getByText('Simulação').click();
      assert.equal(await total.textContent(), expected);
      await dialog.getByRole('button', { name:'Fechar' }).click();
      await page.locator('.friend-reward-preview').waitFor({state:'detached', timeout:2000});
    }
    assert.ok(await page.evaluate(() => fixture.beforePreview === JSON.stringify(fixture.state)));
    const assertAxis = async () => {
      const after = await measure();
      for (const selector of Object.keys(before)) {
        assert.equal(after[selector][0], before[selector][0], `${selector} moved sideways`);
        assert.equal(after[selector][2], before[selector][2], `${selector} changed width`);
      }
      assert.deepEqual(after['#opponentTop'], before['#opponentTop']);
    };
    assert.ok(before['.board-melds'][2] >= width * .85, 'melds must use the useful width, not a fixed central cap');
    assert.ok(Math.abs(before['#opponentTop'][0] + before['#opponentTop'][2] / 2 - width / 2) < 1, 'opponent remains centered above');
    assert.equal(await page.locator('#opponentLeft > *, #dominationFriendStock, #dominationFriendDiscard, #dominationFriendSpotlight, .friend-seat-clearance').count(), 0);
    await page.evaluate(() => {
      const f = window.fixture;
      f.state.friendUsed = true;
      f.state.dominationFriends = [{ id: 'visual', name: 'Nathalia', active: true, hand: [...f.hand], stock: Array.from({ length: 97 }, (_, i) => f.card(i + 20)), discard: [f.card(200)], turnsRemaining: 4, extraTurns: 1, seat: 'left' }];
      f.state.dominationFriendShared = { stock: f.state.dominationFriends[0].stock, discard: f.state.dominationFriends[0].discard };
      f.render();
    });
    await assertAxis();
    assert.equal(await page.locator('#debugDomMeld').inputValue(), 'solo');
    const noticeStyle = () => page.locator('.friend-notice').evaluate(el => {
      const css = getComputedStyle(el), title = getComputedStyle(el.querySelector('strong'));
      return [css.backgroundImage, css.border, css.padding, css.top, title.fontSize, title.color];
    });
    await page.evaluate(() => { void fixture.ui.showDominationFriendNotice({type:'arrival', name:'Bruna', turnsRemaining:4}); });
    const arrivalStyle = await noticeStyle();
    if (process.env.DOM_SHOTS && width === 390) {
      await page.waitForTimeout(350);
      await page.screenshot({path:process.env.DOM_SHOTS + '/dom-arrival.png'});
    }
    await page.locator('.friend-notice').evaluate(el => el.getAnimations()[0].finish());
    await page.evaluate(() => { void fixture.ui.showDominationFriendNotice({type:'departure', name:'Bruna'}); });
    assert.deepEqual(await noticeStyle(), arrivalStyle);
    await page.locator('.friend-notice').evaluate(el => el.getAnimations()[0].finish());
    await page.evaluate(() => {
      void fixture.ui.showDominationFriendNotice({type:'extraTurn', actorName:'Biel', kind:'limpa',
        recipients:[{name:'Thayanne',turnsRemaining:10},{name:'Nathalia',turnsRemaining:10}]});
    });
    assert.equal(await page.locator('.dom-relay').count(), 0);
    assert.deepEqual(await noticeStyle(), arrivalStyle);
    assert.equal(await page.locator('.friend-notice strong').textContent(), 'Biel fez uma Limpa');
    assert.match(await page.locator('.friend-notice').textContent(), /Bônus de \+1 turno para Thayanne e Nathalia/);
    await page.locator('.friend-notice').evaluate(el => el.getAnimations()[0].finish());
    await page.evaluate(() => {
      const {state, render, ui} = fixture;
      state.players[1].hand[2].domStolen = true;
      state.players[1].hand[2].rank = '10';
      state.boughtCardIds = [state.players[1].hand[2].id];
      render();
      const target = document.querySelector('#meldsP2 .meld-line');
      target.dataset.meldKey = '1:0';
      ui.appendDominationMeldBadges(target.querySelector('.meld-meta'), [{rank:'7', suit:'♥', domStolen:true}], 'Biel');
      void ui.showDominationFriendNotice({type:'extraTurn', name:'Nathalia', turnsRemaining:2, kind:'real',
        highlight:{actor:'Nathalia', partners:['Luana','Bruna'], stolen:['7♥'], kind:'real', teamId:1, meldIndex:0}});
    });
    await assertAxis();
    assert.equal(await page.locator('#handContainer .dom-kiss').count(), 1);
    const sealGeometry = await page.locator('#handContainer .dom-kiss').evaluate(el => {
      const card = el.parentElement;
      const r = el.getBoundingClientRect(), start = card.getBoundingClientRect().left;
      const end = card.nextElementSibling.getBoundingClientRect().left;
      const tag = card.querySelector('.bought-card-marker span').getBoundingClientRect();
      return { inset: r.left - start, visible: r.right <= end, gap: tag.top - r.bottom };
    });
    assert.ok(sealGeometry.inset >= 3 && sealGeometry.inset <= 8 && sealGeometry.visible && sealGeometry.gap >= 0, JSON.stringify(sealGeometry));
    assert.equal(await page.locator('.dom-relay b').count(), 3);
    assert.equal(await page.locator('.dom-highlight strong').textContent(), 'Roubo perfeito');
    assert.ok(await page.locator('#meldsP2 .dom-kiss').evaluate(el => el.getAnimations().length > 0));
    assert.deepEqual(await noticeStyle(), arrivalStyle);
    assert.ok(await page.locator('.dom-highlight').evaluate(el => el.getAnimations()[0].effect.getTiming().duration >= 5000));
    if (process.env.DOM_SHOTS) {
      await page.waitForTimeout(900);
      await page.screenshot({path:process.env.DOM_SHOTS + '/dom-' + width + '.png'});
    }
    // Remove the synthetic award before comparing the original board after departure.
    await page.evaluate(() => {
      const target = document.querySelector('#meldsP2 .meld-line');
      target.querySelectorAll('.dom-meld-info,.dom-meld-detail').forEach(el => el.remove());
      delete target.dataset.meldKey;
    });
    await page.waitForSelector('#dominationFriendSpotlight.is-playing');
    assert.equal(await page.locator('#dominationFriendSpotlight').getAttribute('data-source'), 'drawStockBtn', 'normal turn lights the main stock while guests are present');
    if (width === 1440 || width === 1024) {
        await page.evaluate(() => {
          document.querySelector('.dom-highlight')?.getAnimations()[0]?.finish();
          for (const el of document.querySelectorAll('.meld-line:not(:first-child)')) el.hidden = true;
          for (const el of document.querySelectorAll('.meld-line[hidden]')) el.style.display = 'none';
        });
        await page.waitForTimeout(150);
        await page.evaluate(() => {
          const board = document.querySelector('.board');
          board.scrollTop = board.scrollHeight;
        });
        await page.waitForTimeout(150);
        const offset = await page.evaluate(() => {
          const pool = document.querySelector('#dominationFriendSpotlight ellipse').getBoundingClientRect();
          const card = document.querySelector('#drawStockBtn .pile-card').getBoundingClientRect();
          return [pool.x + pool.width / 2 - card.x - card.width / 2, pool.y + pool.height / 2 - card.y - card.height * .65];
        });
        assert.ok(offset.every(value => Math.abs(value) < 1), JSON.stringify(offset));
        if (process.env.DOM_SHOTS) await page.screenshot({path:process.env.DOM_SHOTS + '/dom-light-' + width + '.png'});
        await page.evaluate(() => {
          document.querySelector('.board').scrollTop = 0;
          for (const el of document.querySelectorAll('.meld-line[hidden]')) { el.hidden = false; el.style.display = ''; }
        });
    }
    assert.equal(await page.locator('#dominationFriendDiscard .carta-canto').count(), 2, 'private discard uses the normal card face');
    await page.evaluate(() => { fixture.state.dominationFriends[0].pendingTurnId = 'turn'; fixture.render(); });
    await page.waitForSelector('#dominationFriendSpotlight.is-playing');
    assert.equal(await page.locator('#dominationFriendSpotlight').getAttribute('data-source'), 'dominationFriendStock');
    await assertAxis();
    const checks = await page.evaluate(() => {
      const beam = document.querySelector('#dominationFriendSpotlight path');
      const friend = document.getElementById('opponentLeft');
      const auxiliary = document.getElementById('dominationFriendStock');
      return { parent: auxiliary.parentElement.className, position: getComputedStyle(auxiliary).position, animation: getComputedStyle(beam).animationName,
        filter: getComputedStyle(beam).filter, anchor: fixture.opponentAnchorRect('friend'),
        cards: friend.querySelector('.opponent-cards').getBoundingClientRect().toJSON(),
        seat: friend.getBoundingClientRect().toJSON(), melds: document.querySelector('.board-melds').getBoundingClientRect().toJSON(),
        board: document.querySelector('.board').getBoundingClientRect().toJSON() };
    });
    assert.equal(checks.parent, 'board-middle');
    assert.equal(checks.position, 'relative');
    const rows = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      return { auxiliary: rect('#dominationFriendStock'), privateDiscard: rect('#dominationFriendDiscard'),
        main: rect('#drawStockBtn'), discard: rect('#drawDiscardBtn'), melds: rect('.board-melds'),
        middle: rect('.board-middle'), parent: document.getElementById('dominationFriendDiscard').parentElement.className };
    });
    assert.equal(rows.parent, 'board-middle');
    const singleRow = width >= 580 && height <= 520;
    assert.equal(rows.auxiliary.y, rows.privateDiscard.y);
    if (singleRow) {
      assert.equal(rows.auxiliary.y, rows.main.y);
      assert.equal(rows.privateDiscard.y, rows.discard.y);
      assert.ok(rows.auxiliary.right < rows.main.left && rows.discard.right < rows.privateDiscard.left);
      assert.ok(rows.middle.height <= rows.main.height + 20);
    } else {
      assert.ok(Math.abs(rows.auxiliary.x + rows.auxiliary.width / 2 - rows.main.x - rows.main.width / 2) < 1);
      assert.ok(Math.abs(rows.privateDiscard.x + rows.privateDiscard.width / 2 - rows.discard.x - rows.discard.width / 2) < 1);
      assert.ok(rows.auxiliary.bottom + 25 <= rows.main.top, 'labels need room between rows');
      assert.ok(rows.middle.height > before['.board-middle'][3] + 80, 'guest row must reserve real vertical room');
    }
    assert.equal(await page.evaluate(() => {
      const stock = document.querySelector('#dominationFriendStock small');
      const trash = document.querySelector('#dominationFriendDiscard small');
      const a = stock.getBoundingClientRect(), b = trash.getBoundingClientRect();
      const main = document.getElementById('drawStockBtn').getBoundingClientRect();
      const valid = getComputedStyle(stock).whiteSpace === 'nowrap' && getComputedStyle(trash).whiteSpace === 'nowrap'
        && a.right < b.left && (Math.max(a.bottom, b.bottom) + 20 < main.top ||
          (a.right < main.left && b.left > document.getElementById('drawDiscardBtn').getBoundingClientRect().right));
      return valid || { stock: a.toJSON(), trash: b.toJSON(), main: main.toJSON() };
    }), true, 'single-line captions must not collide with each other or the main stack');
    assert.ok(rows.melds.bottom <= rows.middle.top, 'growing melds must precede all piles in flow');
    assert.equal(checks.filter, 'none');
    assert.equal(checks.animation, touch ? 'none' : 'friend-stock-spotlight');
    assert.ok(checks.anchor.left >= checks.cards.left - 20 && checks.anchor.left <= checks.cards.right);
    assert.equal(await page.evaluate(() => {
      const seat = document.getElementById('opponentLeft').getBoundingClientRect();
      return [...document.querySelectorAll('.meld-line-cards')].filter(el => {
        const r = el.getBoundingClientRect();
        return r.right > seat.left && r.left < seat.right && r.bottom > seat.top && r.top < seat.bottom;
      }).length;
    }), 0, `meld cards overlap guest ${width}x${height}`);
    if (process.env.BURACO_VISUAL_OUTPUT) await page.screenshot({ path: resolve(process.env.BURACO_VISUAL_OUTPUT, `friend-${width}x${height}.png`) });
    // Stable rerenders must not rebuild the beam or keep mutating its geometry.
    assert.equal(await page.evaluate(async () => {
      const beam = document.querySelector('#dominationFriendSpotlight path');
      let writes = 0;
      const observer = new MutationObserver(records => { writes += records.length; });
      observer.observe(beam, { attributes: true });
      fixture.render(); fixture.render(); fixture.render();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      observer.disconnect(); return writes;
    }), 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.locator('#dominationFriendSpotlight path').evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // The stock and fan remain connected while counters/turn state change.
    assert.equal(await page.evaluate(() => {
      const card = document.querySelector('#opponentLeft .opponent-card-back');
      const stock = document.querySelector('#dominationFriendStock .friend-stock-stack');
      fixture.state.dominationFriends[0].extraTurns++;
      fixture.render();
      return card === document.querySelector('#opponentLeft .opponent-card-back')
        && stock === document.querySelector('#dominationFriendStock .friend-stock-stack');
    }), true);
    await page.evaluate(() => { fixture.state.dominationFriends[0].pendingTurnId = null; fixture.render(); });
    assert.equal(await page.locator('#dominationFriendSpotlight').getAttribute('data-source'), 'drawStockBtn');
    await page.evaluate(() => { fixture.state.dominationFriends[0].active = false; fixture.render(); });
    assert.deepEqual(await measure(), before, `departure moved center ${width}x${height}`);
    assert.equal(await page.locator('#opponentLeft > *').count(), 0);
    assert.equal(await page.locator('.friend-seat-clearance').count(), 0, 'no exclusion survives departure');
    assert.equal(await page.locator('#opponentTop .opponent-cards').count(), 1);
    assert.equal(await page.locator('#opponentRight > *').count(), 0);
    // Vision stays with the original, centered opponent.
    await page.evaluate(() => {
      window.isStealModeActive = true;
      fixture.state.powerActiveThisTurn = true;
      fixture.renderOpponentHands();
    });
    assert.equal(await page.locator('#opponentTop.reveal-mode .carta').count(), 11);
    assert.equal(await page.locator('#opponentTop').evaluate(el => getComputedStyle(el).pointerEvents), 'auto');
    await page.evaluate(() => { window.isStealModeActive = false; fixture.renderOpponentHands(); });
    // A stationary mouse over rerendered cards must not lift the next card.
    const firstCard = page.locator('#handContainer .carta').first();
    await firstCard.scrollIntoViewIfNeeded();
    const cardRect = await firstCard.boundingBox();
    const margin = await firstCard.evaluate(el => getComputedStyle(el).marginRight);
    if (!touch) {
      await page.mouse.move(cardRect.x + 5, cardRect.y + 30);
      await page.waitForTimeout(300);
      assert.notEqual(await firstCard.evaluate(el => getComputedStyle(el).transform), 'none');
      assert.equal(await firstCard.evaluate(el => getComputedStyle(el).marginRight), margin);
    }
    await page.evaluate(() => { fixture.state.players[1].hand.shift(); fixture.renderHand(); });
    await page.waitForTimeout(300);
    assert.equal(await firstCard.evaluate(el => getComputedStyle(el).transform), 'none');
    if (touch) {
      // Touch pointer movement cannot re-enable PC-only hover.
      await firstCard.dispatchEvent('pointermove', { pointerType: 'touch', movementX: 5 });
      assert.equal(await page.locator('#handContainer.hand-hover-reset').count(), 1);
    }
    // Two independent temporary seats, one pair of piles and the same axis.
    await page.evaluate(() => {
      const f = fixture;
      f.state.dominationOptions = { friendCapacity: 2 };
      f.state.dominationFriends[0].active = true;
      f.state.dominationFriends[0].pendingTurnId = 'first-turn';
      f.state.dominationFriends.push({ id: 'second', name: 'Bruna', seat: 'right', active: true,
        hand: f.hand.map((card, i) => ({ ...card, id: `second-${i}` })), turnsRemaining: 3, pendingTurnId: 'second-turn' });
      f.sharedStack = document.getElementById('dominationFriendStock');
      f.render();
    });
    await assertAxis();
    assert.equal(await page.locator('.domination-friend-seat').count(), 2);
    assert.equal(await page.locator('#dominationFriendStock').count(), 1);
    assert.equal(await page.locator('#dominationFriendDiscard').count(), 1);
    assert.equal(await page.locator('#opponentLeft.active-turn-glow').count(), 1);
    await page.evaluate(() => { fixture.state.dominationFriends[0].pendingTurnId = null; fixture.render(); });
    assert.equal(await page.locator('#opponentRight.active-turn-glow').count(), 1);
    assert.equal(await page.locator('#opponentLeft.active-turn-glow').count(), 0);
    assert.match(await page.locator('#opponentRight .friend-seat-status').textContent(), /JOGANDO/);
    assert.equal(await page.evaluate(() => {
      const right = document.getElementById('opponentRight').getBoundingClientRect();
      const anchor = fixture.opponentAnchorRect('friend', 'second');
      const center = anchor.left + anchor.width / 2;
      return center >= right.left && center <= right.right;
    }), true, 'second friend flights use her own seat');
    await page.evaluate(() => {
      fixture.sharedStack = document.getElementById('dominationFriendStock');
      fixture.state.dominationFriends[0].active = false;
      fixture.render();
    });
    await assertAxis();
    assert.equal(await page.locator('#opponentLeft > *').count(), 0);
    assert.equal(await page.locator('#opponentRight .opponent-card-back').count(), 11);
    assert.equal(await page.evaluate(() => fixture.sharedStack === document.getElementById('dominationFriendStock')), true);
    await page.evaluate(() => { fixture.state.dominationFriends[1].active = false; fixture.render(); });
    assert.equal(await page.locator('#dominationFriendStock, #dominationFriendDiscard, #dominationFriendSpotlight, .friend-seat-clearance').count(), 0);
    // Dense games grow above the piles; both rows stay reachable by scrolling.
    await page.evaluate(async () => {
      fixture.state.dominationFriends[0].active = true;
      fixture.state.dominationFriends[0].pendingTurnId = 'dense';
      fixture.state.dominationFriends[1].active = true;
      fixture.state.dominationFriends[1].pendingTurnId = null;
      for (const container of document.querySelectorAll('.meld-container')) {
        const sample = container.querySelector('.meld-line');
        for (let i = 0; i < 24; i++) container.append(sample.cloneNode(true));
      }
      fixture.render();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      // Wait for the local seat clearance to settle as rows pass the seat.
      for (let pass = 0; pass < 4; pass++) {
        for (const selector of ['.board-center', '.board']) {
          const element = document.querySelector(selector);
          element.scrollTop = element.scrollHeight;
        }
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }
    });
    const dense = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      return { melds: rect('.board-melds'), middle: rect('.board-middle'), main: rect('#drawStockBtn'),
        auxiliary: rect('#dominationFriendStock'), controls: rect('.player-interface'), center: rect('.board-center'),
        scroll: [...document.querySelectorAll('.board, .board-center')].map(el => [el.scrollTop, el.scrollHeight, el.clientHeight, getComputedStyle(el).overflowY]) };
    });
    assert.ok(dense.melds.bottom <= dense.middle.top, 'dense melds must not cover piles');
    assert.ok(dense.auxiliary.top >= dense.center.top && dense.main.bottom <= dense.controls.top, `piles hidden by hand ${width}x${height}: ${JSON.stringify(dense)}`);
    // Switching to real four-player games must reclaim the guest's seat.
    await page.evaluate(() => {
      fixture.state.dominationFriends[0].active = true;
      fixture.state.dominationFriends[0].pendingTurnId = 'turn';
      fixture.render();
      fixture.state.mode = '2x2';
      fixture.state.players.push({ id: 2, name: 'P3', hand: [...fixture.hand] }, { id: 3, name: 'P4', hand: [...fixture.hand] });
      fixture.render();
    });
    assert.equal(await page.locator('#dominationFriendSpotlight, #dominationFriendStock, #dominationFriendDiscard, .friend-seat-status, .friend-seat-clearance').count(), 0);
    for (const id of ['opponentRight', 'opponentTop', 'opponentLeft']) {
      assert.equal(await page.locator(`#${id} .opponent-card-back`).count(), 11);
    }
    assert.deepEqual(errors, []);
    await page.evaluate(() => {
      const meta = document.createElement('div');
      meta.className = 'meld-meta';
      meta.style.cssText = 'position:fixed;top:100px;left:50%;z-index:99999;background:black';
      meta.onclick = () => { fixture.accidentalPlay = true; };
      document.querySelector('#gameSection').append(meta);
      fixture.ui.appendDominationMeldBadges(meta, [
        {rank:'4',suit:'♠',domStolen:true}, {domAlly:'Bruna'}, {domAlly:'Nathalia'},
        {rank:'A',suit:'♥',domStolen:true,domStealSource:'vision'},
        {rank:'A',suit:'♥',domStolen:true,domStealSource:'friend'}
      ], 'Biel');
    });
    const badges = page.locator('#gameSection > .meld-meta .dom-meld-info');
    for (const [i, expected] of ['Carta roubada · 4♠','Visão e Roubo · A♥','Bônus de canastra · Roubo da mão do adversário · A♥','Em conjunto · Biel + Bruna + Nathalia'].entries()) {
      assert.equal(await badges.nth(i).getAttribute('title'), expected);
      if (touch) await badges.nth(i).tap();
      else await badges.nth(i).click();
      assert.equal(await page.locator('.dom-meld-detail:popover-open').textContent(), expected);
      await page.keyboard.press('Escape');
    }
    await page.evaluate(() => {
      const meta=document.querySelector('#gameSection > .meld-meta');
      meta.replaceChildren();
      const stages=[{actor:'Bruna',kind:'limpa',turn:8},{actor:'Nathalia',kind:'real',turn:14}];
      fixture.ui.appendDominationMeldBadges(meta,[{id:'b',domAlly:'Bruna'},{id:'n',domAlly:'Nathalia'}],
        'Biel',null,null,{...stages[1],anchor:'b',stages});
    });
    assert.equal(await badges.textContent(),'N');
    if (touch) await badges.tap(); else await badges.click();
    assert.match(await page.locator('.dom-meld-detail:popover-open').textContent(),/Bruna fechou Limpa\nT14 · Nathalia fechou Real/);
    await page.keyboard.press('Escape');
    assert.ok(!await page.evaluate(() => fixture.accidentalPlay));
    await page.evaluate(() => {
      const section = document.querySelector('#scoreSection');
      section.style.display = 'flex';
      const panel = section.querySelector('.score-card');
      panel.textContent = 'Fim de Jogo';
      fixture.ui.appendDominationRecap(panel, {
        domRecap:{steals:3,perfect:1,combos:2,peak:970,recovery:410},
        teams:[{}, {melds:[[{domStolen:true},{domAlly:'Bruna'}]]}],
        dominationFriends:[{name:'Bruna',initialTurns:3,extraTurns:1,turnsRemaining:0}]
      }, () => ({kind:'real'}));
    });
    assert.equal(await page.locator('.dom-recap[open], .dom-recap details[open]').count(), 0);
    const classic = await page.evaluate(async () => {
      const {appendClassicMoments} = await import('/js/game/domination-moments.js');
      return [[0,1,1],[0,1,1,1],[0,1,0,1]].map(ids => {
        const board = document.createElement('div');
        appendClassicMoments(board, {players:ids.map((teamId,i)=>({name:['Ana','Leo','Bea','Rui'][i],teamId})),
          tableMoments:{timeline:[[1,0,''],[2,-90,'',120,30]]}});
        return board.textContent;
      });
    });
    assert.match(classic[0], /Leo \+ Bea30 pts.*Ana120 pts.*Ana \+90/s);
    assert.match(classic[1], /Leo \+ Bea \+ Rui30 pts.*Ana120 pts/s);
    assert.match(classic[2], /Leo \+ Rui30 pts.*Ana \+ Bea120 pts.*Ana \+ Bea \+90/s);
    assert.doesNotMatch(classic.join(''), /Dominação|Roubo|amiga/i);
    await page.locator('.dom-recap > summary').click();
    await page.locator('.dom-recap > details > summary').first().click();
    assert.equal(await page.locator('.dom-recap > details[open]').count(), 1);
    assert.equal(await page.locator('.dom-recap details details[open]').count(), 0);
    assert.match(await page.locator('.dom-recap').innerText(), /4 turnos · 1 carta na mesa/);
    if (width === 390 && process.env.DOM_SHOTS) await page.screenshot({path:process.env.DOM_SHOTS+'/recap.png'});
    if (width === 1440) {
      await page.mouse.click(3, 3);
      const playback = await page.evaluate(async () => {
        const {createFriendSoundQueue, friendNoticeSound} = await import('/js/game/domination-friend-sound.js');
        const log = [];
        const queue = createFriendSoundQueue({ createAudio: src => {
          const audio = new Audio(src);
          for (const name of ['playing', 'ended', 'error']) audio.addEventListener(name, () => log.push(name + ' ' + src.split('/').pop()));
          return audio;
        }});
        queue.enqueue('assets/sfx/canastra-real.mp3');
        await queue.enqueue(friendNoticeSound({type:'extraTurn'}));
        await queue.enqueue(friendNoticeSound({type:'highlight'}), undefined, {isCurrent: () => false});
        return log;
      });
      assert.deepEqual(playback, ['playing canastra-real.mp3', 'ended canastra-real.mp3', 'playing amiga-turno-extra.mp3', 'ended amiga-turno-extra.mp3']);
      console.log('PASS', playback.join(' -> '));
    }
    // Use a fresh board so the simulated friend notices cannot cover the other modes.
    await page.reload();
    await page.evaluate(()=>{
      for (const id of ['loadingScreen','configSection','videoContainer']) document.getElementById(id)?.remove();
      const game=document.getElementById('gameSection');
      game.style.display='flex';
      for (const animation of game.getAnimations()) if (animation.animationName==='smoothTableReveal') animation.finish();
    });
    // Exercise the real result slots, including scroll, replay, and a second render.
    for (const mode of ['1x1','1x1_duploMorto','1x2','1x3','2x2','boss_banker','boss_dominadora','boss_matriarca','boss_nehelenia','boss_dimitrescu','boss_nemesis']) {
      const battle=mode.startsWith('boss_');
      await page.evaluate(async ({mode,battle,functions})=>{
        const {appendClassicMoments,publicBoard,recordMoments}=await import('/js/game/domination-moments.js');
        const {createBossStateForMode,applyBossMeldTransition,applyBossFinalStrike}=await import('/js/boss/boss-engine.js');
        const {buildBossFinalPresentation}=await import('/js/boss/boss-presentation.js');
        const {classifyMeldForUi,optimizeMeld}=await import('/js/game/played-meld.js');
        const ids=battle?[0,0]:({'2x2':[0,1,0,1],'1x2':[0,1,1],'1x3':[0,1,1,1]})[mode] || [0,1];
        const state={mode,currentPlayer:0,turnNumber:4,players:ids.map((teamId,id)=>({teamId,id,name:['Ana','Bruno','Caio','Luana'][id],hand:[]})),
          tableMoments:{},teams:[0,1].map(id=>({id,name:'Equipe '+(id+1),melds:[]})),stock:[],discard:[],deadPiles:[[],[]],deadChunksTaken:[1,0]};
        if (battle) {
          state.boss=createBossStateForMode(mode,17);
          state.teams[1].name=buildBossFinalPresentation(state).bossName;
        }
        const score=new Function('classifyMeldForUi',functions.score+';return computeTeamMeldScore;')(classifyMeldForUi);
        const cards=['A','2','3','4','5','6','7','8','9','10','J','Q','K'].map((rank,id)=>({id:'c'+id,rank,suit:'♥'}));
        for (const [seat,meld] of [[battle?0:1,cards.slice(2,9)],[ids.length-1,cards]]) {
          state.currentPlayer=seat;
          const before=publicBoard(state);
          const side=ids[seat];
          optimizeMeld(meld);
          state.teams[side].melds[0]=meld;
          if (battle) applyBossMeldTransition(state,{teamId:0,playerId:seat,meldIndex:0,isNewMeld:!seat,
            cardsAdded:seat ? cards.filter((_,i)=>i<2||i>8) : meld,oldKind:seat?'limpa':'simple',newKind:seat?'real':'limpa'});
          state.lastAction={type:'meldExtend',id:'m'+state.turnNumber++};
          recordMoments(state,before,score);
        }
        const before=publicBoard(state);
        if (battle) applyBossFinalStrike(state,0);
        state.lastAction={type:'endGame',id:'end'};
        state.finished=true;
        recordMoments(state,before,score);
        document.getElementById('scoreSection').style.display=battle?'none':'flex';
        const panel=document.querySelector('#scoreSection .score-card');
        if (!battle) panel.innerHTML='<div id="scoreBoard"></div>';
        const board=document.getElementById(battle?'bossResultRecap':'scoreBoard');
        if (battle) {
          const args={state,gameId:'local',isCurrentBossMode:()=>true,normalizeBossState:s=>s.boss,buildBossFinalPresentation,
            lastBossVictorySoundKey:null,bossImmersion:{legacySound(){}},BOSS_SFX:{},appendClassicMoments};
          new Function(...Object.keys(args),functions.boss+';renderBossResult();')(...Object.values(args));
        } else appendClassicMoments(board,state);
        appendClassicMoments(board,state);
      },{mode,battle,functions:{score:appFunction('cardBasePoints')+'\n'+appFunction('computeTeamMeldScore'),boss:appFunction('renderBossResult')}});
      const recap=page.locator(battle?'#bossResultRecap .classic-moments':'#scoreBoard .classic-moments');
      assert.equal(await recap.count(),1);
      assert.equal(await recap.locator('details[open]').count(),0);
      await recap.evaluate(el=>[el,...el.querySelectorAll('details')].forEach(d=>d.open=true));
      const content=await recap.innerText();
      assert.doesNotMatch(content,/Roubo|roubada|amigas|undefined|NaN/i);
      assert.match(content,/Limpa → Real/);
      assert.match(content,battle?/Evolução da batalha/:/Evolução do placar/);
      assert.equal(await recap.locator('.recap-melds').count(),battle?1:2);
      assert.ok(await recap.evaluate(el=>el.scrollWidth<=el.clientWidth+1),mode+' overflow');
      if (width===390 && process.env.DOM_SHOTS && ['boss_banker','2x2'].includes(mode)) {
        await recap.locator('.dom-chart').evaluate(el=>el.scrollIntoView({block:'center'}));
        await page.screenshot({path:process.env.DOM_SHOTS+'/recap-'+mode+'.png'});
      }
      if (battle) {
        const rematch=page.locator('#bossRematchBtn');
        await rematch.scrollIntoViewIfNeeded();
        assert.ok(await rematch.evaluate(btn=>{
          const r=btn.getBoundingClientRect();
          return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===btn;
        }),mode+' rematch unreachable');
      }
      if (['boss_banker','2x2'].includes(mode)) {
        await recap.getByText('Rever turno',{exact:false}).click({timeout:4000});
        assert.equal(await page.locator('.moment-replay .moment-team').count(),battle?1:2);
        await page.locator('.moment-replay .replay-heading button').click();
        await page.locator('.moment-replay').waitFor({state:'detached'});
      }
    }
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}x${height}: center stable, shared seat/anchors, spotlight, hover`);
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
