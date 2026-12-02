import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = new URL('../', import.meta.url);
const app = await readFile(new URL('app.js', root), 'utf8');
const extract = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));
const html = (await readFile(new URL('index.html', root), 'utf8'))
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace('class="account-pending"', '');
const fixture = html.replace('</body>', `<script type="module">
  import { createBossState, prepareCooperativeReinforcement, resolveCooperativeReinforcement } from '/js/boss/boss-engine.js';
  import { renderCooperativeReinforcement, syncCooperativeMenuHelp } from '/js/boss/ui/cooperative-reinforcement-ui.js';
  import { createActionGate, hasCooperativeStockGrace } from '/js/game/match-control.js';
  const game = document.getElementById('gameSection');
  const dialog = document.getElementById('cooperativeFinishDialog');
  const menu = document.getElementById('bossModeRules');
  document.body.replaceChildren(menu, game, dialog);
  window.showCooperativeMenuHelp = visible => {
    game.hidden = visible;
    game.style.display = visible ? 'none' : 'flex';
    syncCooperativeMenuHelp(document, visible);
  };
  document.body.classList.add('boss-mode');
  document.body.dataset.bossId = 'dimitrescu';
  document.body.dataset.tableTheme = 'dimitrescu';
  document.body.dataset.deckTheme = 'resident';
  game.style.display = 'flex';
  game.style.minHeight = '100dvh';
  game.style.animation = 'none';
  document.getElementById('drawStockBtn').style.pointerEvents = 'none';
  const myPlayerIndex = Number(new URL(location.href).searchParams.get('player'));
  const localActionGate = createActionGate();
  let state, committing = false, ignoreOwnActionId = null, localUndoStack = [], sequence = 0;
  ${extract('function renderBossHudRichText(', 'function renderBossEffectChipReferences(')}
  ${extract('function closeBossIntentHelp(', 'function syncBossRuleHelp(')}
  ${extract('function createBossCombatHelp(', '// Presentation only: use the engine')}
  const newActionId = () => String(++sequence);
  const sortHand = () => {};
  const saveStateForUndo = () => localUndoStack.push(structuredClone(state));
  const commitState = async () => { await window.publish(state); return true; };
  const passTurn = () => { state.currentPlayer = 1 - state.currentPlayer; state.turnNumber++; state.hasDrawnThisTurn = false; };
  ${extract('async function chooseCooperativeFinish(', 'async function commitCooperativeTurnWithoutStock')}
  const undo = async () => {
    state = localUndoStack.pop(); renderAll(); await commitState();
  };
  function renderAll() {
    document.getElementById('stockCount').textContent = state.stock.length;
    renderCooperativeReinforcement({ document, state, playerId: myPlayerIndex, onChoose: chooseCooperativeFinish,
      canUndo: localUndoStack.length > 0, onUndo: undo, createHelp: createBossCombatHelp,
      canPlayWithoutPurchase: state.currentPlayer === myPlayerIndex && !state.hasDrawnThisTurn && hasCooperativeStockGrace(state) });
  }
  window.read = () => state;
  window.receive = next => { state = next; renderAll(); };
  window.ready = (count, dead = 2, kind) => {
    state = { mode:'boss_dimitrescu', turnNumber:4, currentPlayer:0, hasDrawnThisTurn:true, deadChunksTaken:[dead,0],
      players:[{id:0,teamId:0,hand:[],name:'Gabriel'},{id:1,teamId:0,hand:[],name:'Ana'}],
      teams:[{ id:0, melds:[['3','4','5','6','7','8','9'].map(rank => ({id:'m'+rank,rank,suit:'♠'}))] }],
      boss:createBossState('dimitrescu',1), stock:Array.from({length:count},(_,i) => ({id:'s'+i,rank:'Q',suit:'♥'})) };
    state.boss.bossFlow = { stage:'players' };
    if (kind) prepareCooperativeReinforcement(state, 0, kind);
    renderAll();
    return state;
  };
</script></body>`);

const evidence = new URL('../.cache/cooperative-reinforcement/', import.meta.url);
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  for (const [width, height, input] of [[1920,1080,'click'],[1024,768,'tap'],[390,844,'tap']]) {
    const context = await browser.newContext({ viewport:{width,height}, hasTouch:input === 'tap', reducedMotion:'reduce' });
    const errors = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://reinforcement.test') return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType:'text/html', body:fixture });
      const type = /\.js$/.test(url.pathname) ? 'text/javascript' : /\.css$/.test(url.pathname) ? 'text/css' : 'image/png';
      try { return route.fulfill({ contentType:type, body:await readFile(new URL('.' + url.pathname, root)) }); }
      catch { return route.abort(); }
    });
    const a = await context.newPage(), b = await context.newPage();
    for (const [page, index] of [[a,0],[b,1]]) {
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://reinforcement.test/?player=' + index);
      await page.waitForFunction(() => typeof window.ready === 'function');
    }
    await a.exposeFunction('publish', state => b.evaluate(state => window.receive(state), state));
    assert.equal(await a.locator('#bossModeRules').isVisible(), false);
    await a.evaluate(() => window.showCooperativeMenuHelp(true));
    const howTo = a.getByText('Como jogar no Cooperativo', { exact:true });
    assert.equal(await a.locator('#cooperativeMenuReinforcement').isVisible(), false);
    await howTo[input]();
    assert.match(await a.locator('#cooperativeMenuReinforcement').innerText(), /dois Mortos.*um terço.*máximo de 8/);
    assert.match(await a.locator('#cooperativeMenuSpecial').innerText(), /Suja \+10.*5 cartas do topo do Lixo/);
    if (width === 390) await a.locator('#bossModeRules').screenshot({ path: fileURLToPath(new URL('menu-390.png', evidence)) });
    await a.evaluate(() => window.showCooperativeMenuHelp(false));
    assert.equal(await a.locator('#bossModeRules').isVisible(), false);
    await a.evaluate(() => window.ready(21, 1));
    assert.match(await a.locator('#stockReinforcement').innerText(), /após 2 Mortos/);
    await a.evaluate(() => window.ready(21, 2));
    assert.match(await a.locator('#stockReinforcement').innerText(), /\+7 cartas/);
    if (width === 1024) await a.locator('#drawStockBtn').screenshot({ path: fileURLToPath(new URL('monte-tablet.png', evidence)) });
    const help = a.getByRole('button', { name:'Explicar Reforço Cooperativo' });
    await help[input]();
    assert.match(await a.locator('#bossIntentHelpText').innerText(), /um terço das cartas do Monte/);
    await help[input]();
    assert.equal(await a.locator('#bossIntentHelpPopover').isVisible(), false);
    const snapshot = await a.evaluate(() => window.ready(21, 2, 'indirect'));
    await a.reload();
    await a.waitForFunction(() => typeof window.ready === 'function');
    await a.evaluate(state => window.receive(state), snapshot);
    await b.evaluate(state => window.receive(state), snapshot);
    assert.equal(await b.locator('#cooperativeFinishDialog').isVisible(), false);
    await a.getByText('Receba 7 cartas. Restam 14 cartas no Monte.').waitFor();
    assert.match(await a.locator('#cooperativeAttackDamage').innerText(), /100 de dano base · 0 de dano efetivo/);
    await a.locator('#cooperativeFinishDialog').screenshot({ path: fileURLToPath(new URL(`escolha-${width}.png`, evidence)) });
    await a.locator('#cooperativeReinforce')[input]();
    await b.waitForFunction(() => window.read()?.stock.length === 14);
    assert.match(await a.locator('#stockReinforcement').innerText(), /utilizado/);
    assert.match(await b.locator('#stockReinforcement').innerText(), /\+4 cartas/);
    assert.deepEqual(await a.evaluate(() => [window.read().currentPlayer, window.read().hasDrawnThisTurn]), [1,false]);
    assert.equal(await a.locator('#cooperativeUndoFinish').isVisible(), false);
    await a.evaluate(() => window.ready(1, 2, 'indirect'));
    await a.getByText('Receba 1 carta. O Monte ficará vazio.').waitFor();
    await a.locator('#cooperativeReinforce')[input]();
    await b.locator('#cooperativePlayWithoutPurchase').waitFor();
    await a.evaluate(() => window.ready(0, 2));
    assert.match(await a.locator('#stockReinforcement').innerText(), /indisponível/);
    assert.deepEqual(errors, []);
    console.log(`${width}×${height} ${input}: oferta individual, cotação, consumo e snapshot entre dois clientes.`);
    await context.close();
  }
} finally { await browser.close(); }
