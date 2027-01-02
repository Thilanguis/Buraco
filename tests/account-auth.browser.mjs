// Fluxos reais da interface, Firebase substituído em memória. Não cria conta/partida real.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = new URL('../', import.meta.url);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const authStub = `
const state = window.fixture = { currentUser: null, profiles: {}, creates: 0, writes: [], failWrite: false, badLogin: false, resets: 0 };
if (window.restoreFixture) { state.currentUser={uid:'test-user',email:'maria@example.test'}; state.profiles['test-user']={name:'Maria Silva',pixKey:'maria-pix@example.test'}; }
export const getAuth = () => state;
export function onAuthStateChanged(auth, fn) { queueMicrotask(()=>fn(auth.currentUser)); return ()=>{}; }
export async function createUserWithEmailAndPassword(auth,email,password) { state.creates++; auth.currentUser = {uid:'test-user',email}; return {user:auth.currentUser}; }
export async function signInWithEmailAndPassword(auth,email,password) { if(state.badLogin) throw {code:'auth/invalid-credential'}; auth.currentUser = {uid:'test-user',email}; return {user:auth.currentUser}; }
export async function signOut(auth) { auth.currentUser=null; }
export async function sendPasswordResetEmail() { state.resets++; }
`;
const dbStub = `
export const firebaseApp = {}, db = {};
export const doc = (_db, collection, uid) => ({collection,uid});
export async function getDocFromServer(ref) { if(window.restoreFixture) await new Promise(resolve=>window.releaseProfile=resolve); const data=window.fixture.profiles[ref.uid]; return {exists:()=>!!data,data:()=>data}; }
export async function setDoc(ref,data) { if(ref.collection!=='userProfiles') throw Error('unexpected collection'); if(window.fixture.failWrite) {window.fixture.failWrite=false;throw {code:'permission-denied'};} window.fixture.writes.push({ref,data}); window.fixture.profiles[ref.uid]=data; }
`;
const historyStub = `
export const collection = (_db,...path) => path.join('/');
export const query = (ref) => ref;
export const orderBy = () => null;
export const limit = () => null;
export const startAfter = () => null;
export const getDocsFromServer = () => { throw Error('Histórico deveria usar assinatura'); };
export function onSnapshot(ref,options,next) {
  if (ref !== 'userProfiles/test-user/matches' || !options.includeMetadataChanges) throw Error('Consulta incorreta');
  const participants=[{uid:'test-user',name:'Maria Silva',teamId:0},{uid:'other-user',name:'Ana',teamId:1}];
  const teams=[{id:0,score:1200,canastras:{}},{id:1,score:500,canastras:{}}];
  const match=(category,mode,winnerTeamId)=>({matchId:category,category,mode,winnerTeamId,participants,teams,finishedAt:1});
  const docs=[match('players','1x1',0),match('boss','boss_nemesis',1),match('test','1x1',1)].map(item=>({data:()=>item}));
  queueMicrotask(()=>next({docs,metadata:{fromCache:true,hasPendingWrites:false}}));
  window.confirmHistory=()=>next({docs,metadata:{fromCache:false,hasPendingWrites:false}});
  return ()=>{};
}
`;
try {
  for (const viewport of [{width:390,height:844},{width:844,height:390},{width:1280,height:800}]) {
    const page = await browser.newPage({viewport});
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://account.test') return route.abort();
      if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles/account.css"><link rel="stylesheet" href="/styles/profile.css"><body class="account-pending"><div id="configSection"></div><script type="module">import {requireAccount,installAccountMenu} from '/js/account-auth.js'; const account=await requireAccount(); window.accepted=account; installAccountMenu(account);</script>`});
      if (url.pathname === '/auth-stub.js') return route.fulfill({contentType:'text/javascript',body:authStub});
      if (url.pathname === '/history-stub.js') return route.fulfill({contentType:'text/javascript',body:historyStub});
      if (url.pathname === '/js/firebase.js') return route.fulfill({contentType:'text/javascript',body:dbStub});
      const path = url.pathname.slice(1);
      if (!['js/career.js','js/account-auth.js','js/account-profile.js','js/account-page.js','js/history-store.js','js/history-totals.js','js/history-comparison.js','js/match-history.js','styles/account.css','styles/profile.css'].includes(path)) return route.abort();
      const source = (await readFile(new URL(path,root),'utf8'))
        .replace('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js','/auth-stub.js')
        .replace('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js','/history-stub.js');
      return route.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body:source});
    });
    await page.goto('http://account.test');
    await page.locator('#accountSubmit:enabled').waitFor();
    assert.equal(await page.evaluate(()=>!!window.accepted),false);
    await page.locator('[name=email]').fill('maria@example.test');
    await page.locator('#accountReset').click();
    await page.waitForFunction(()=>window.fixture.resets===1);
    await page.evaluate(()=>window.fixture.badLogin=true);
    await page.locator('[name=password]').fill('wrongpass');
    await page.locator('#accountSubmit').click();
    await page.getByText('E-mail ou senha incorretos.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>!!window.accepted),false);
    await page.locator('#accountSwitch').click();
    await page.locator('[name=name]').fill('Maria Silva');
    await page.locator('[name=password]').fill('samplepassword');
    await page.locator('[name=pixKey]').fill('maria-pix@example.test');
    if (process.env.ACCOUNT_SCREENSHOT && viewport.width === 390) await page.screenshot({path:process.env.ACCOUNT_SCREENSHOT,fullPage:true});
    await page.evaluate(()=>window.fixture.failWrite=true);
    await page.locator('#accountSubmit').click();
    await page.getByText('Complete seu perfil',{exact:true}).waitFor();
    await page.locator('#accountSubmit:enabled').waitFor();
    assert.equal(await page.evaluate(()=>!!window.accepted),false);
    assert.equal(await page.locator('[name=password]').inputValue(),'');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.locator('#accountSubmit').click();
    await page.waitForFunction(()=>!!window.accepted);
    const result = await page.evaluate(()=>({accepted:window.accepted,creates:window.fixture.creates,writes:window.fixture.writes,pending:document.body.classList.contains('account-pending')}));
    assert.equal(result.creates,1);
    assert.equal(result.pending,false);
    assert.deepEqual(result.writes[0].data,{name:'Maria Silva',pixKey:'maria-pix@example.test'});
    assert.equal(result.accepted.uid,'test-user');
    await page.goto('http://account.test');
    await page.locator('#accountSubmit:enabled').waitFor();
    await page.evaluate(()=>{window.fixture.profiles['test-user']={name:'Maria Silva',pixKey:'maria-pix@example.test'};});
    await page.locator('[name=email]').fill('maria@example.test');
    await page.locator('[name=password]').fill('samplepassword');
    await page.locator('#accountSubmit').click();
    await page.waitForFunction(()=>!!window.accepted);
    assert.equal(await page.evaluate(()=>window.fixture.creates),0);
    assert.equal(await page.evaluate(()=>window.fixture.writes.length),0);
    await page.addInitScript(()=>window.restoreFixture=true);
    await page.goto('http://account.test');
    await page.waitForFunction(()=>!!window.releaseProfile);
    assert.equal(await page.locator('#accountGate').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.body.classList.contains('account-pending')),true);
    await page.evaluate(()=>window.releaseProfile());
    await page.waitForFunction(()=>!!window.accepted);
    assert.equal(await page.locator('#accountGate').count(),0);
    assert.equal(await page.evaluate(()=>document.body.classList.contains('account-pending')),false);
    await page.getByText('Entre jogadores · Histórico parcial',{exact:true}).waitFor();
    await page.evaluate(()=>window.confirmHistory());
    await page.getByText('Entre jogadores · 1 partida · 100% vitórias',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Abrir Meu perfil'}).click();
    await page.locator('#overviewPanel .profile-stat').first().waitFor();
    assert.deepEqual(await page.locator('#overviewPanel .profile-stat strong').allTextContents(),['1','1','100%','1.200']);
    await page.keyboard.press('Escape');
    await page.locator('#accountPage').waitFor({state:'detached'});
    assert.equal(await page.locator('.account-identity').evaluate(button=>button===document.activeElement),true);
    assert.deepEqual(failures,[]);
    await page.close();
  }
  console.log('PASS: login, cadastro, recuperação, estatísticas do menu e abertura/retorno do perfil em 3 telas; Firebase em memória.');
} finally { await browser.close(); }
