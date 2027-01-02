const CACHE_NAME = 'buraco-v384';
const ASSETS = [
  './js/boss/castle-bot-strategy.js',
  './js/audio-balance.js',
  './js/boss/ui/cooperative-special-presentation.js',
  './js/boss/ui/cooperative-special-assets.js',
  './js/boss/ui/cooperative-special-audio.js',
  './assets/images/special/ada-wong.png',
  './assets/images/special/jill-valentine.png',
  './assets/images/special/sailor-moon.png',
  './assets/images/special/banker.png',
  './assets/images/special/dominadora.png',
  './assets/images/special/matriarca-esmeralda.png',
  './js/boss/ui/matriarch-bloom-view.js',
  './assets/images/matriarch-lotus.png',
  './js/history-totals.js',
  './js/history-comparison.js',
  './js/account-page.js',
  './js/career.js',
  './assets/images/obsidiana.svg',
  './js/history-store.js',
  './js/match-history.js',
  './styles/profile.css',
  './js/bootstrap.js',
  './js/account-auth.js',
  './js/account-profile.js',
  './styles/account.css',
  './js/game/devtools-access.js',
  './js/game/devtools-auth.js',
  './js/game/match-control.js',
  './js/game/table-background.js',
  './js/game/table-motion.js',
  './styles/resident.css',
  './assets/resident/dimitrescu-table.webp',
  ...['spades', 'hearts', 'clubs', 'diamonds'].flatMap((suit) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map((rank) => `./assets/resident/${suit}-${rank}.webp`)),
  ...['joker-red', 'joker-blue', 'back-red', 'back-blue', 'table'].map((name) => `./assets/resident/${name}.webp`),
  './styles/card-readability.css',
  './styles/card-inspector.css',
  './js/game/card-inspector.js',
  './styles/lunar.css',
  './styles/wwe.css',
  ...['spades', 'hearts', 'clubs', 'diamonds'].flatMap((suit) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map((rank) => `./assets/wwe/${suit}-${rank}.webp`)),
  ...['joker-red', 'joker-blue', 'back-red', 'back-blue', 'table'].map((name) => `./assets/wwe/${name}.webp`),
  ...['spades', 'hearts', 'clubs', 'diamonds'].flatMap((suit) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map((rank) => `./assets/lunar/${suit}-${rank}.webp`)),
  ...['joker-red', 'joker-blue', 'back-red', 'back-blue', 'table'].map((name) => `./assets/lunar/${name}.webp`),
  './',
  './index.html',
  './app.js',
  './bot.js',
  './boss-bot.js',
  './js/deck.js',
  './js/audio.js',
  './js/firebase.js',
  './js/themes.js',
  './js/game/undo-transaction.js',
  './js/game/wildcard-choice.js',
  './js/game/domination-friend.js',
  './js/game/domination-strategy.js',
  './js/game/bot-planner.js',
  './js/game/played-meld.js',
  './js/boss/boss-bot-strategy.js',
  './js/game/bot-planner-worker.js',
  './js/game/domination-decree.js',
  './js/game/domination-dev-tools.js',
  './js/game/domination-friend-ui.js',
  './js/game/domination-moments.js',
  './js/game/pix-goals.js',
  './js/game/table-recap.js',
  './js/game/card-face.js',
  './js/game/domination-vision-hint.js',
  './js/game/domination-vision-alert.js',
  './js/game/domination-vision-focus.js',
  './js/game/discard-presentation.js',
  './js/game/opponent-seats.js',
  './js/game/domination-friend-sound.js',
  './js/boss/boss-engine.js',
  './js/boss/boss-balance.js',
  './js/boss/boss-special.js',
  './js/boss/ui/cooperative-special-ui.js',
  './js/boss/ui/cooperative-reinforcement-ui.js',
  './js/game/boss-state-transaction.js',
  './js/boss/boss-combat.js',
  './js/boss/dimitrescu-castle.js',
  './assets/sfx/what-have-you-done-to-my-daughter.mp3',
  './js/boss/ui/dimitrescu-castle-view.js',
  './js/boss/ui/resource-feedback.js',
  './js/boss/ui/boss-immersion-cues.js',
  './js/boss/ui/boss-reaction-presenter.js',
  './assets/sfx/fim-de-jogo.mp3',
  './assets/sfx/boss-effects/shared/phase-transition.mp3',
  ...Object.entries({
    banker: ['death', 'audit', 'tax'],
    dominadora: ['death', 'metal'],
    matriarca_esmeralda: ['death', 'pollen', 'cocoon'],
    dimitrescu: ['death', 'clot', 'punish'],
    nehelenia: ['death', 'glass', 'prison'],
    nemesis: ['death', 'enter', 'repel', 'killed', 'repel-reaction', 'killed-reaction', 'revive', 'omega', 'strike', 'win'],
  }).flatMap(([boss, cues]) => [...cues, 'hurt-real', 'hurt-asas'].map((cue) => './assets/sfx/boss-effects/' + boss + '/' + cue + '.mp3')),
  './assets/images/items/adaga.png',
  './assets/images/items/frasco-frio.png',
  './assets/images/items/anticoagulante.png',
  './assets/images/items/explosivo.png',
  './assets/images/items/reliquia.png',
  './js/boss/bosses/nemesis.js',
  './js/boss/mechanics/nemesis.js',
  './js/boss/presentation/nemesis.js',
  './js/boss/ui/nemesis-ui.js',
  './styles/boss/nemesis.css',
  './assets/images/boss-nemesis.png',
  './assets/images/nemesis-agarrador.png',
  './assets/images/nemesis-infectado.png',
  './assets/images/nemesis-devorador.png',
  './assets/sfx/ganho-infeccao-nemesis.mp3',
  './assets/images/nemesis-infection-meter-frame.png',
  './js/boss/boss-presentation.js',
  './js/boss/presentation/boss-presentation-registry.js',
  './js/boss/presentation/banker.js',
  './js/boss/presentation/dominatrix.js',
  './js/boss/presentation/matriarch.js',
  './js/boss/presentation/dimitrescu.js',
  './js/boss/presentation/nehelenia.js',
  './js/boss/boss-registry.js',
  './js/boss/mechanics/boss-mechanics-registry.js',
  './js/boss/mechanics/dimitrescu.js',
  './js/boss/mechanics/dominatrix.js',
  './js/boss/mechanics/nehelenia.js',
  './js/boss/mechanics/matriarch.js',
  './js/boss/mechanics/banker.js',
  './js/boss/ui/boss-ui-registry.js',
  './js/boss/ui/banker-ui.js',
  './js/boss/ui/dominatrix-ui.js',
  './js/boss/ui/matriarch-ui.js',
  './js/boss/ui/dimitrescu-ui.js',
  './js/boss/ui/nehelenia-ui.js',
  './js/boss/bosses/banker.js',
  './js/boss/bosses/dominatrix.js',
  './js/boss/bosses/matriarch.js',
  './js/boss/bosses/dimitrescu.js',
  './js/boss/bosses/nehelenia.js',
  './styles/base-menu.css',
  './styles/game.css',
  './styles/table-themes.css',
  './styles/domination.css',
  './styles/cards.css',
  './styles/hud.css',
  './styles/responsive.css',
  './styles/effects.css',
  './styles/boss-mode.css',
  './styles/boss/immersion.css',
  './styles/boss/banker.css',
  './styles/boss/dominatrix.css',
  './styles/boss/matriarch.css',
  './styles/boss/dimitrescu.css',
  './styles/boss/nehelenia.css',
  './assets/images/boss-banqueiro.png',
  './assets/images/boss-dominadora.png',
  './assets/images/boss-elfa.png',
  './assets/images/boss-dimitrescu.png',
  './assets/images/boss-dimitrescu-bela.png',
  './assets/images/boss-dimitrescu-cassandra.png',
  './assets/images/boss-dimitrescu-daniela.png',
  './assets/images/boss-nehelenia.png',
  './assets/images/dimitrescu-blood-meter-frame.png',
  './assets/images/portas-castelo-lixo.png',
  './assets/images/nehelenia-discard-mirror-frame.png',
  './assets/images/domination-decree-lock.png',
  './assets/sfx/ganho-sangue-dimitresco.mp3',
  './manifest.json',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const totalFiles = ASSETS.length;
      let loadedFiles = 0;

      for (const url of ASSETS) {
        try {
          await cache.add(url);
          loadedFiles++;

          const allClients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
          for (const client of allClients) {
            client.postMessage({
              type: 'DOWNLOAD_PROGRESS',
              current: loadedFiles,
              total: totalFiles,
              url,
            });
          }
        } catch (error) {
          console.error('[SW] Falha ao cachear recurso:', url, error);
        }
      }
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key.startsWith('buraco-v') && key !== CACHE_NAME).map((key) => caches.delete(key)));
      } catch (error) {
        console.warn('[SW] Falha ao limpar versões antigas do cache:', error);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

function unavailableResponse() {
  return new Response('Recurso offline indisponível.', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: new Headers({ 'Content-Type': 'text/plain; charset=utf-8' }),
  });
}

async function readCached(key) {
  try {
    return await caches.match(key, { cacheName: CACHE_NAME });
  } catch {
    return undefined;
  }
}

async function storeResponse(key, copy) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, copy);
  } catch (error) {
    console.warn('[SW] Resposta online disponível, mas não armazenada:', error);
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Audio e video usam requisicoes Range (respostas 206). O Cache API nao
  // aceita armazenar essas respostas parciais e a rejeicao acabava virando 503.
  // Deixa o navegador cuidar do streaming e do buffer nativo desses arquivos.
  if (request.headers.has('range') || request.destination === 'audio' || request.destination === 'video') return;

  const isNavigation = request.mode === 'navigate';
  const isAppCode = /\.(?:css|html|js|json|webmanifest)$/i.test(url.pathname);
  const networkFirst = isNavigation || isAppCode;
  const key = isNavigation ? './index.html' : request;
  let cacheWrite;
  const response = (async () => {
    if (!networkFirst) {
      const cached = await readCached(key);
      if (cached) return cached;
    }
    try {
      const online = await fetch(request);
      if (online.ok && online.status !== 206) cacheWrite = storeResponse(key, online.clone());
      return online;
    } catch (error) {
      return (networkFirst && (await readCached(key))) || unavailableResponse();
    }
  })();
  // A resposta da navegação e dos módulos não depende da gravação no disco.
  event.respondWith(response);
  event.waitUntil(response.then(() => cacheWrite));
});
