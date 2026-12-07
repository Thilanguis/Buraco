import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const [app, worker] = await Promise.all([
  readFile(new URL('../app.js', import.meta.url), 'utf8'),
  readFile(new URL('../service-worker.js', import.meta.url), 'utf8'),
]);

test('atualização só é marcada como aplicada quando o novo controller assume', () => {
  assert.match(app, /navigator\.serviceWorker\.addEventListener\('controllerchange'/);
  assert.match(app, /serviceWorkerActivationRequested/);
  const controllerBlock = app.slice(app.indexOf("navigator.serviceWorker.addEventListener('controllerchange'"), app.indexOf("navigator.serviceWorker.register('service-worker.js')"));
  assert.match(controllerBlock, /localStorage\.setItem\('buraco_current_version'/);
  const promptBlock = app.slice(app.indexOf('function showUpdatePrompt'), app.indexOf('const urlParams'));
  assert.doesNotMatch(promptBlock, /localStorage\.setItem\('buraco_current_version'/);
  assert.match(controllerBlock, /!serviceWorkerActivationRequested/);
});

test('checagem ignora cache HTTP e o fluxo oferece retry sem reload prematuro', () => {
  assert.match(app, /version_check=\$\{Date\.now\(\)\}/);
  assert.match(app, /cache: 'no-store'/);
  assert.match(app, /btn-update-retry/);
  assert.doesNotMatch(app, /newVersionNum\s*=\s*93/);
  assert.doesNotMatch(app, /window\.location\.reload\(\);\s*\},\s*1000/);
});

test('service worker novo mantém skipWaiting e sobe a versão de cache', () => {
  const version = Number(worker.match(/CACHE_NAME = 'buraco-v(\d+)'/)?.[1]);
  assert.ok(version >= 276, 'cache version must preserve the approved current release or advance');
  assert.match(worker, /event\.data === 'skipWaiting'/);
  assert.match(worker, /\.\/assets\/images\/domination-decree-lock\.png/);
  assert.match(worker, /'\.\/js\/boss\/boss-balance\.js'/, 'offline boot needs the boss engine balance module');
});


test('apresentação de atualização preserva o contador antigo sem antecipar a ativação', () => {
  const promptBlock = app.slice(app.indexOf('function showUpdatePrompt'), app.indexOf('const urlParams'));
  assert.match(promptBlock, /Sincronizando Módulos/);
  assert.match(promptBlock, /Compilando pacotes \(1\/\$\{steps\}\)/);
  assert.match(promptBlock, /Compilando pacotes \(\$\{currentStep\}\/\$\{steps\}\)/);
  assert.match(promptBlock, /Mesa pronta!/);
  assert.match(promptBlock, /setTimeout\(requestAndWaitForActivation, 600\)/);
  assert.doesNotMatch(promptBlock, /localStorage\.setItem\('buraco_current_version'/);
});

test('falha de cache nunca descarta uma resposta válida e offline mantém fallback', async () => {
  const handlers = new Map();
  let offline = false;
  let storageError = false;
  let cacheEntry;
  let writesNeverFinish = false;
  runInNewContext(worker, {
    self: { location: { origin: 'https://buraco.test' }, addEventListener: (name, handler) => handlers.set(name, handler) },
    fetch: async () => {
      if (offline) throw new Error('offline');
      return new Response('Resposta da rede');
    },
    caches: {
      match: async () => {
        if (storageError) throw new Error('Cache indisponível');
        return cacheEntry?.clone();
      },
      open: async () => ({
        put: async () => {
          if (writesNeverFinish) return new Promise(() => {});
          throw new Error('QuotaExceededError');
        },
      }),
    },
    URL, Request, Response, Headers, console: { warn() {} },
  });
  const request = (path, mode = 'cors') => {
    let response;
    handlers.get('fetch')({
      request: { url: 'https://buraco.test/' + path, method: 'GET', mode, headers: new Headers() },
      respondWith(value) { response = value; },
      waitUntil() {},
    });
    return response;
  };
  for (const path of ['app.js', 'assets/pic.png']) {
    assert.equal(await (await request(path)).text(), 'Resposta da rede');
  }
  assert.equal(await (await request('?game=local', 'navigate')).text(), 'Resposta da rede');
  writesNeverFinish = true;
  for (const [path, mode] of [['', 'navigate'], ['app.js', 'cors'], ['styles/game.css', 'cors']]) {
    assert.equal(await (await request(path, mode)).text(), 'Resposta da rede');
  }
  storageError = true;
  assert.equal((await request('assets/pic.png')).status, 200);
  offline = true;
  assert.equal((await request('app.js')).status, 503);
  storageError = false;
  cacheEntry = new Response('Cache disponível');
  assert.equal(await (await request('app.js')).text(), 'Cache disponível');
});
