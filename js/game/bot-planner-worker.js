import { planTripleIndexes } from './bot-planner.js';

self.addEventListener('message', async (event) => {
  const { requestId, token, kind, payload } = event.data || {};
  try {
    let result;
    if (kind === 'triples') {
      result = planTripleIndexes(payload?.hand || []);
    } else if (kind === 'bossDiscardPickups') {
      // Other modes use this Worker for triples only.
      const { rankBossDiscardPickups } = await import('../boss/boss-bot-strategy.js');
      result = rankBossDiscardPickups(payload.state, payload.botIndex);
    } else {
      throw new Error(`Planner desconhecido: ${kind}`);
    }
    self.postMessage({ requestId, token, ok: true, result });
  } catch (error) {
    self.postMessage({ requestId, token, ok: false, error: error?.message || String(error) });
  }
});
