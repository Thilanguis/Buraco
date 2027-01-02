import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const start = app.indexOf('function renderMelds()');
const control = await readFile(new URL('../js/game/domination-moments.js', import.meta.url), 'utf8');
const pix = await readFile(new URL('../js/game/pix-goals.js', import.meta.url), 'utf8');
const source = pix.slice(pix.indexOf('export function calculatePix'),pix.indexOf('const cents')).replace('export ','') + control.slice(control.indexOf('export const levels'), control.indexOf('export function controlChange')).replaceAll('export ', '') + app.slice(app.indexOf('function applyBossMeldUiSurface('), app.indexOf('\n}', start) + 2);
const styles = await Promise.all(['base-menu', 'game', 'table-themes', 'domination', 'cards', 'hud', 'responsive', 'effects', 'card-readability'].map(name => readFile(new URL(`../styles/${name}.css`, import.meta.url), 'utf8')));
const crestImage = (await readFile(new URL('../assets/images/obsidiana.svg',import.meta.url))).toString('base64');
const browser = await chromium.launch({ headless: true, channel: 'msedge' });
try {
  for (const [width, height, touch] of [[1440, 900, false], [768, 1024, true], [1024, 768, true], [390, 844, true], [844, 390, true], [568, 320, true]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
    await page.setContent(`<div id="gameSection"><div class="board"><div class="board-melds">
      ${[1, 2].map(i => `<div class="grow"><div class="team-panel" id="teamPanel${i}"><div class="meld-title"></div><div class="meld-container" id="meldsP${i}"></div></div></div>`).join('')}
      </div></div></div>`);
    for (const css of styles) await page.addStyleTag({ content: css.replace(/@import\s+[^;]+;/g, '') });
    await page.addStyleTag({content:'.brasao-frame{background-image:url(data:image/svg+xml;base64,'+crestImage+')}'});
    await page.evaluate(source => {
      const noop = () => {}, no = () => false;
      Object.assign(window, {
        state: { mode: '1x1_dominacao', currentPlayer: 1,
          players: [{ id: 0, teamId: 0, name: 'Human' }, { id: 1, teamId: 1, name: 'Bot' }],
          teams: [{ id: 0, name: 'Escravo', melds: [], score: 0 }, { id: 1, name: 'Dominador', score: 5400,
            melds: [[{ rank: '3', suit: 'C' }], [{ rank: '4', suit: 'C' }]] }] },
        myPlayerIndex: 0, selectedHandIndexes: new Set(), pendingDiscardChoice: null,
        discardChoiceIsCurrent: no, isDominationFriendBusy: no, isDominationFriendTurn: no,
        computeTeamMeldScore: team => ({ total: team.score }), dominationFeatureEnabled: no,
        isBossMode: no, appendDominationMeldBadges: noop, showMessage: noop, scheduleNeheleniaMirroredMeldSplit: noop,
        optimizeMeld: noop, isBossMeldLocked: no, isBossMeldPossessed: no,
        isCurrentBossMode: no, classifyMeldForUi: () => ({ kind: 'simple', base: 'Jogo' }),
        suitClass: () => '', deckFaceClass: () => '', cardFrontHTML: card => card.rank,
        scheduleMatriarchGraftLinks: noop, getBossCardEffect: () => null,
        getBossMeldContributionUi: () => null,
        renderedBossMeldContributions: new Map(),
      });
      document.getElementById('gameSection').style.display = 'flex';
      window.render = new Function(source + ';renderMelds();');
      window.update = () => { window.lastScores = state.teams.map(t => t.score); render(); };
      update();
    }, source);
    const result = await page.evaluate(async () => {
      const badge = document.getElementById('statusDom2');
      const frame = badge.querySelector('.brasao-frame');
      const meld = document.querySelector('[data-meld-key="1:0"]');
      const other = document.querySelector('[data-meld-key="1:1"]');
      const clearance = document.createElement('span');
      clearance.className = 'friend-seat-clearance';
      document.getElementById('meldsP2').prepend(clearance);
      const panel = document.getElementById('teamPanel2').closest('.grow');
      const rect = () => { const r = panel.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
      await new Promise(requestAnimationFrame);
      for (const animation of document.getAnimations()) animation.pause();
      await new Promise(requestAnimationFrame);
      const before = rect();
      const animations = document.getAnimations();
      for (let i = 0; i < 10; i++) { update(); await new Promise(requestAnimationFrame); }
      const stable = document.getElementById('statusDom2') === badge && badge.querySelector('.brasao-frame') === frame
        && document.querySelector('[data-meld-key="1:0"]') === meld && clearance.isConnected;
      const currentAnimations = document.getAnimations();
      const sameAnimations = animations.every(a => currentAnimations.includes(a));
      const after = rect();
      state.teams[1].melds[1].push({ rank: '5', suit: 'C' });
      state.teams[1].score += 10; update();
      const incremental = document.querySelector('[data-meld-key="1:0"]') === meld
        && !other.isConnected && document.getElementById('statusDom2') === badge;
      state.teams[1].score = 7200; update();
      const evolves = document.getElementById('statusDom2') === badge && badge.dataset.level === '5'
        && badge.querySelector('.brasao-pontos').textContent === '+7200';
      state.teams[1].melds = []; update();
      const removed = !meld.isConnected && clearance.isConnected;
      state.teams[1].score = 0; update();
      return { stable, sameAnimations, before, after, incremental, evolves, removed,
        noBadge: !document.getElementById('statusDom2') };
    });
    assert.equal(result.stable, true);
    assert.equal(result.sameAnimations, true, 'unchanged renders must not restart effects');
    assert.deepEqual(result.after, result.before, 'layout must remain unchanged');
    for (const key of ['incremental', 'evolves', 'removed', 'noBadge']) assert.equal(result[key], true, key);
    const layout = await page.evaluate(() => {
      const failures = [];
      for (const friend of [true,false]) {
        state.players.forEach(p => p.hand = []);
        state.isBetting = true;
        state.dominationOptions = {friend,friendCapacity:2};
        const scores = friend ? [620,1620,3000,5200,7200,10000] : [310,810,1500,2600,3600,5000];
        for (const team of [0,1]) {
          for (const [i,score] of scores.entries()) {
            state.teams[team].score = score;
            state.teams[1-team].score = 0;
            update();
            const badge = document.getElementById('statusDom'+(team+1));
            const box = badge.getBoundingClientRect();
            const label = badge.querySelector('.brasao-titulo').getBoundingClientRect();
            const points = badge.querySelector('.brasao-pontos').getBoundingClientRect();
            const other = document.getElementById('teamPanel'+(2-team)).getBoundingClientRect();
            if (i === 5 && !badge.querySelector('.brasao-limit').textContent.includes(friend ? '25,00' : '15,00')) failures.push('pix');
            if (badge.querySelectorAll('.active').length !== i+1 ||
                document.querySelectorAll('.brasao-dominacao').length !== 1 ||
                label.left < box.left || label.right > points.left || points.right > box.right ||
                label.bottom > box.bottom || (box.left < other.right && box.right > other.left &&
                box.top < other.bottom && box.bottom > other.top)) failures.push([team,score]);
          }
        }
      }
      return failures;
    });
    assert.deepEqual(layout, [], 'brasão sem sobreposição em '+width+'x'+height);
    await page.evaluate(async()=>{
      const badge=document.getElementById('statusDom2');
      const frame=badge.querySelector('.brasao-frame');
      const image=new Image();
      image.src=getComputedStyle(frame).backgroundImage.slice(5,-2);
      await image.decode();
      for (const score of [3150,850,1700]) {
        state.teams[1].score=score; update();
        if (badge.querySelectorAll('.brasao-outgoing').length!==1) throw Error('duplicate frame');
      }
      await Promise.all(badge.getAnimations({subtree:true}).map(a=>{a.finish();return a.finished;}));
      if (badge.querySelector('.brasao-outgoing') || getComputedStyle(frame).backgroundPositionY!=='40%') throw Error('unexpected final frame');
      document.body.classList.add('game-performance-lite');
      state.teams[1].score=3500;update();
      if (badge.querySelector('.brasao-outgoing') || frame.getAnimations().length) throw Error('lite');
    });
    console.log(`OK stable render ${width}x${height}, touch=${touch}`);
    await page.close();
  }
} finally { await browser.close(); }
