import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBossDeadTaken,
  applyBossFinalStrike,
  applyBossMeldTransition,
  advanceBossTurn,
  beginBossTurn,
  changeMatriarchBloom,
  canBossCreateMeld,
  canBossUseMeld,
  completeBossPlayerTurn,
  consumeBossExtraDraw,
  registerBossFinancedCards,
  createBossState,
  deferBossVault,
  getBossChains,
  getBossCardEffect,
  getBossMeldContribution,
  getBossMeldNatureThreats,
  getBossNaturePriorities,
  getBossNatureThreats,
  getBossPendingChoice,
  getBossVault,
  getBossVaultQuote,
  hasPendingBossChoices,
  healMatriarch,
  canBossPerformCommonAction,
  isBossCardBlocked,
  isBossDiscardBlocked,
  isBossMeldLocked,
  isBossMeldPossessed,
  isBossTurnActive,
  isBossVaultDrawRequired,
  normalizeBossState,
  prepareBossVaultTurn,
  notifyBossDiscardTaken,
  reclaimBossVault,
  resolveBossChoice,
  selectNextBossIntent,
  validateBossClosedDiscardSelection,
  validateBossMeldPlay,
} from '../js/boss/boss-engine.js';
import { buildBossActionPresentation } from '../js/boss/boss-presentation.js';
import { buildBossDebugScenario } from '../js/boss/boss-debug-scenarios.js';

function advanceFlowStage(state) {
  const flow = state.boss.bossFlow;
  assert.ok(flow);
  return advanceBossTurn(state, Math.max(Date.now(), flow.endsAt + 1));
}

function game() {
  const state = {
    mode: 'boss_banker',
    turnNumber: 0,
    stock: Array.from({ length: 63 }, (_, index) => ({ id: `stock-${index}` })),
    players: [
      { id: 0, teamId: 0, hand: [{ rank: '3', suit: '♠' }] },
      { id: 1, teamId: 0, hand: [{ rank: '4', suit: '♠' }] },
    ],
    teams: [
      { id: 0, playerIndexes: [0, 1], melds: [] },
      { id: 1, playerIndexes: [], melds: [] },
    ],
    deadChunksTaken: [0, 0],
    boss: createBossState('banker', 1234),
  };
  selectNextBossIntent(state);
  return state;
}

function dominatrixGame() {
  const state = game();
  state.mode = 'boss_dominadora';
  state.boss = createBossState('dominadora', 4321);
  state.players[0].hand = [{ id: 'd0-a', rank: '3', suit: '♠' }, { id: 'd0-b', rank: '4', suit: '♠' }];
  state.players[1].hand = [{ id: 'd1-a', rank: '5', suit: '♥' }, { id: 'd1-b', rank: '6', suit: '♥' }];
  return state;
}

function matriarchGame() {
  const state = game();
  state.mode = 'boss_matriarca';
  state.variant = 'fechado';
  state.boss = createBossState('matriarca_esmeralda', 2468);
  state.discard = [{ id: 'mat-discard-6', rank: '6', suit: '♠' }];
  state.players[0] = {
    id: 0,
    teamId: 0,
    name: 'Biel',
    hand: [
      { id: 'mat-0-3', rank: '3', suit: '♠' },
      { id: 'mat-0-4', rank: '4', suit: '♠' },
      { id: 'mat-0-5', rank: '5', suit: '♠' },
      { id: 'mat-0-q', rank: 'Q', suit: '♦' },
    ],
  };
  state.players[1] = {
    id: 1,
    teamId: 0,
    name: 'BOT Luana',
    hand: [
      { id: 'mat-1-6', rank: '6', suit: '♥' },
      { id: 'mat-1-7', rank: '7', suit: '♥' },
      { id: 'mat-1-8', rank: '8', suit: '♥' },
      { id: 'mat-1-k', rank: 'K', suit: '♣' },
    ],
  };
  state.teams[0].melds = [
    ['3', '4', '5'].map((rank) => ({ id: `mat-m0-${rank}`, rank, suit: '♣' })),
    ['7', '8', '9'].map((rank) => ({ id: `mat-m1-${rank}`, rank, suit: '♦' })),
  ];
  return state;
}

function applyMatriarchAbility(state, abilityId, payload, phase = state.boss.phase) {
  state.boss.phase = phase;
  state.boss.currentIntent = {
    id: `test-${abilityId}-${state.boss.actionSequence}`,
    abilityId,
    name: abilityId,
    description: abilityId,
    duration: 'full_round',
    announcedPhase: phase,
    payload,
  };
  state.boss.bossFlow = {
    id: `flow-${abilityId}-${state.boss.actionSequence}`,
    stage: 'ability',
    queue: [],
    startedAt: 0,
    endsAt: 0,
    eventActionId: null,
    phase,
  };
  advanceBossTurn(state, Date.now());
  assert.equal(state.boss.bossFlow.stage, 'players');
  return state.boss.lastEvent;
}

test('dano de canastra usa somente a diferenca e e idempotente com HP atual do Banqueiro', () => {
  const state = game();
  const first = applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'suja', cardsAdded: [] });
  assert.equal(first.damage, 100);
  assert.equal(state.boss.hp, 2550);

  const duplicate = applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'suja', cardsAdded: [] });
  assert.equal(duplicate, null);
  assert.equal(state.boss.hp, 2550);

  const upgrade = applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'suja', newKind: 'limpa', cardsAdded: [] });
  assert.equal(upgrade.damage, 100);
  assert.equal(upgrade.debtReduction, 4);
  assert.equal(state.boss.hp, 2450);
});

test('contribuicao de dano por jogo usa meldId estavel e nao duplica apos reload', () => {
  const state = game();
  const meld = [
    { id: 'contrib-3', rank: '3', suit: 'â™£' },
    { id: 'contrib-4', rank: '4', suit: 'â™£' },
    { id: 'contrib-5', rank: '5', suit: 'â™£' },
  ];
  state.teams[0].melds = [meld];
  const event = applyBossMeldTransition(state, {
    teamId: 0,
    playerId: 0,
    meldIndex: 0,
    oldKind: 'simple',
    newKind: 'limpa',
    cardsAdded: meld,
    isNewMeld: true,
  });
  const first = getBossMeldContribution(state, 0, 0);
  assert.ok(first.meldId);
  assert.equal(first.damageDone, event.cardDamage + event.canastraDamage);

  state.teams[0].melds = [[], meld];
  const reorganizedDuplicate = applyBossMeldTransition(state, {
    teamId: 0,
    playerId: 0,
    meldIndex: 1,
    oldKind: 'simple',
    newKind: 'limpa',
    cardsAdded: meld,
    isNewMeld: true,
  });
  assert.equal(reorganizedDuplicate, null);
  assert.deepEqual(getBossMeldContribution(state, 0, 1), first);

  const restored = JSON.parse(JSON.stringify(state));
  const duplicate = applyBossMeldTransition(restored, {
    teamId: 0,
    playerId: 0,
    meldIndex: 1,
    oldKind: 'simple',
    newKind: 'limpa',
    cardsAdded: restored.teams[0].melds[1],
    isNewMeld: true,
  });
  assert.equal(duplicate, null);
  assert.deepEqual(getBossMeldContribution(restored, 0, 1), first);
});

test('cada chefe credita ao jogo somente seu recurso especifico', () => {
  const banker = game();
  banker.boss.danger = 20;
  banker.teams[0].melds = [[{ id: 'banker-meld-card', rank: '3', suit: 'â™£' }]];
  applyBossMeldTransition(banker, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  const bankerContribution = getBossMeldContribution(banker, 0, 0);
  assert.equal(bankerContribution.bankerDebtRelief, 4);
  assert.equal(bankerContribution.dominatrixChainsBroken, 0);

  const dominatrix = dominatrixGame();
  dominatrix.boss.chainsByPlayer[0] = 2;
  dominatrix.teams[0].melds = [[{ id: 'dominatrix-meld-card', rank: '4', suit: 'â™¥' }]];
  applyBossMeldTransition(dominatrix, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  const dominatrixContribution = getBossMeldContribution(dominatrix, 0, 0);
  assert.equal(dominatrixContribution.bankerDebtRelief, 0);
  assert.equal(dominatrixContribution.dominatrixChainsBroken, 0.32);
});

test('contribuicoes por jogo nao sao expostas nos modos comuns', () => {
  const state = game();
  state.mode = '1x1';
  state.teams[0].melds = [[{ id: 'common-meld-card', rank: '5', suit: 'â™£' }]];
  state.boss.meldContributions = {
    meld_0_1: { damageDone: 999, bankerDebtRelief: 99, dominatrixChainsBroken: 3 },
  };
  state.boss.meldIdsByCardId = { 'common-meld-card': 'meld_0_1' };
  assert.equal(getBossMeldContribution(state, 0, 0), null);
});

test('morto nao reduz a divida do Banqueiro', () => {
  const state = game();
  state.boss.danger = 30;
  state.deadChunksTaken[0] = 1;
  assert.equal(applyBossDeadTaken(state).amount, 0);
  assert.equal(state.boss.danger, 30);
  assert.equal(applyBossDeadTaken(state), null);
  state.deadChunksTaken[0] = 2;
  applyBossDeadTaken(state);
  assert.equal(state.boss.danger, 30);
});

test('alteracoes de divida preservam a origem no evento', () => {
  const state = game();
  state.boss.danger = 30;
  state.deadChunksTaken[0] = 1;
  assert.equal(applyBossDeadTaken(state).dangerChangeLabel, '');
  const meld = applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  assert.equal(meld.dangerChangeLabel, 'Canastra limpa: Dívida -4');
});

test('Auditoria concluida evita cobranca sem reduzir divida', () => {
  const state = game();
  state.boss.danger = 20;
  state.boss.currentIntent = { id: 'audit-once', abilityId: 'suit_audit', name: 'Auditoria', duration: 'full_round', payload: { suit: '♦', suitLabel: 'Ouros', required: 3, progress: 3, successDelta: 0, failureDelta: 12 } };
  completeBossPlayerTurn(state, 0);
  const event = completeBossPlayerTurn(state, 1);
  assert.equal(event.dangerDelta, 0);
  assert.equal(event.dangerChangeLabel, '');
  assert.equal(event.outcome, 'Auditoria concluída: sem cobrança.');
  assert.equal(state.boss.danger, 20);
  assert.equal(completeBossPlayerTurn(state, 1), null);
  assert.equal(state.boss.danger, 20);
  assert.equal(state.boss.eventLog.filter((entry) => entry.abilityId === 'suit_audit').length, 1);
});

test('reacao a dano relevante nao bloqueia controles e ocorre no maximo uma vez por rodada', () => {
  const state = game();
  const first = applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  assert.ok(first.reaction?.text);
  assert.ok(first.reaction.until - first.reaction.at <= 2500);
  assert.equal(canBossPerformCommonAction(state), true);
  const reactionId = state.boss.damageReaction.id;
  const second = applyBossMeldTransition(state, { teamId: 0, meldIndex: 1, oldKind: 'simple', newKind: 'real', cardsAdded: [] });
  assert.equal(second.reaction, undefined);
  assert.equal(state.boss.damageReaction.id, reactionId);
});

test('chefe resolve uma vez depois dos dois jogadores', () => {
  const state = game();
  state.boss.currentIntent = { id: 'fixed', abilityId: 'fixed_interest', name: 'Juros Fixos', payload: {} };
  assert.equal(completeBossPlayerTurn(state, 0), null);
  assert.equal(state.boss.eventLog.at(-1).type, 'playerTurn');
  const event = completeBossPlayerTurn(state, 1);
  assert.equal(event.abilityId, 'fixed_interest');
  assert.equal(event.round, 1);
  assert.equal(typeof event.at, 'number');
  assert.equal(state.boss.danger, 10);
  assert.equal(state.boss.roundNumber, 2);
  assert.equal(completeBossPlayerTurn(state, 1), null);
});

test('auditoria contabiliza somente cartas do naipe anunciado', () => {
  const state = game();
  state.boss.currentIntent = { id: 'audit', abilityId: 'suit_audit', name: 'Auditoria', payload: { suit: '♦', suitLabel: 'Ouros', required: 3, progress: 0 } };
  applyBossMeldTransition(state, {
    teamId: 0,
    meldIndex: 0,
    oldKind: 'simple',
    newKind: 'simple',
    cardsAdded: [
      { id: 'audit-3', rank: '3', suit: '♦' },
      { id: 'audit-4', rank: '4', suit: '♦' },
      { id: 'audit-5', rank: '5', suit: '♣' },
    ],
  });
  assert.equal(state.boss.currentIntent.payload.progress, 2);
  applyBossMeldTransition(state, {
    teamId: 0,
    meldIndex: 0,
    oldKind: 'simple',
    newKind: 'simple',
    cardsAdded: [{ id: 'audit-3', rank: '3', suit: '♦' }],
  });
  assert.equal(state.boss.currentIntent.payload.progress, 2);
});

test('bloqueios e compra extra derivam do estado serializado', () => {
  const state = game();
  state.boss.currentIntent = { abilityId: 'credit_block', payload: {} };
  assert.equal(isBossDiscardBlocked(state), true);
  state.boss.currentIntent = { abilityId: 'pledge', payload: { meldIndex: 2 } };
  assert.equal(isBossMeldLocked(state, 0, 2), true);
  state.boss.effects.push({ id: 'maintenance_fee', extraDraw: 2, pendingPlayerIds: [0, 1] });
  assert.equal(consumeBossExtraDraw(state, 0), 2);
  assert.equal(consumeBossExtraDraw(state, 0), 0);
});

test('Carta Financiada usada não gera Dívida e a marca é removida', () => {
  const state = game();
  state.boss.effects = [{ id: 'maintenance_fee', extraDraw: 1, financedDebt: 3, pendingPlayerIds: [0] }];
  assert.equal(consumeBossExtraDraw(state, 0), 1);
  const financed = { id: 'financed-used', rank: '7', suit: '♣' };
  state.players[0].hand.push(financed);
  registerBossFinancedCards(state, 0, [financed]);
  state.players[0].hand = state.players[0].hand.filter((card) => card.id !== financed.id);
  state.teams[0].melds = [[financed]];
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.danger, 0);
  assert.equal(state.boss.effects.some((effect) => effect.id === 'financed_card'), false);
});

test('Carta Financiada restante cobra uma vez e Fase 3 trata duas cartas separadamente', () => {
  const state = game();
  state.boss.phase = 3;
  state.boss.effects = [{ id: 'maintenance_fee', extraDraw: 2, financedDebt: 4, pendingPlayerIds: [0] }];
  assert.equal(consumeBossExtraDraw(state, 0), 2);
  const cards = [
    { id: 'financed-held', rank: '8', suit: '♣' },
    { id: 'financed-played', rank: '9', suit: '♣' },
  ];
  state.players[0].hand.push(...cards);
  const registered = registerBossFinancedCards(state, 0, cards);
  assert.deepEqual(registered.cardIds, cards.map((card) => card.id));
  state.players[0].hand = state.players[0].hand.filter((card) => card.id !== 'financed-played');
  state.teams[0].melds = [[cards[1]]];
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.danger, 4);
  state.turnNumber += 1;
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.danger, 4);
});

test('Carta Financiada descartada ainda cobra porque so jogo quita a Tarifa', () => {
  const state = game();
  state.boss.effects = [{ id: 'maintenance_fee', extraDraw: 1, financedDebt: 5, pendingPlayerIds: [0] }];
  assert.equal(consumeBossExtraDraw(state, 0), 1);
  const financed = { id: 'financed-discarded', rank: '6', suit: '♥' };
  state.players[0].hand.push(financed);
  registerBossFinancedCards(state, 0, [financed]);
  state.players[0].hand = state.players[0].hand.filter((card) => card.id !== financed.id);
  state.discard = [financed];
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.danger, 5);
  const charge = state.boss.eventLog.findLast((entry) => entry.type === 'financedCharge');
  assert.ok(charge);
  assert.deepEqual(charge.discardedCardIds, [financed.id]);
  assert.deepEqual(charge.usedInMeldCardIds, []);
});

test('ataque final decide vitoria ou derrota imediatamente', () => {
  const victory = game();
  victory.boss.hp = 100;
  const winEvent = applyBossFinalStrike(victory, 400);
  assert.equal(winEvent.damage, 100);
  assert.equal(victory.boss.result.victory, true);

  const defeat = game();
  defeat.boss.hp = 900;
  applyBossFinalStrike(defeat, 0);
  assert.equal(defeat.boss.hp, 800);
  assert.equal(defeat.boss.result.reason, 'insufficient_final_strike');
});

test('estado recarregado preserva a idempotencia do dano', () => {
  const state = game();
  applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'real', cardsAdded: [] });
  const restored = JSON.parse(JSON.stringify(state));
  const duplicate = applyBossMeldTransition(restored, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'real', cardsAdded: [] });
  assert.equal(duplicate, null);
  assert.equal(restored.boss.hp, 2150);
});

test('fase tres mantem habilidade de rodada ate os dois jogadores agirem', () => {
  const state = game();
  state.stock = state.stock.slice(0, 18);
  state.boss.currentIntent = { id: 'phase3-fixed', abilityId: 'fixed_interest', name: 'Juros Fixos', duration: 'full_round', announcedPhase: 3, payload: { amount: 8 } };
  const first = completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.phase, 1);
  assert.equal(state.boss.pendingPhase, 3);
  assert.equal(first, null);
  const event = completeBossPlayerTurn(state, 1);
  assert.equal(event.dangerDelta, 8);
  assert.equal(state.boss.danger, 8);
  assert.equal(state.boss.roundNumber, 2);
  assert.equal(state.boss.phase, 3);
  assert.equal(state.boss.bossFlow.stage, 'result');
});

test('fases acompanham mortos, monte e os limites de HP', () => {
  const healthyProgress = game();
  healthyProgress.boss.hp = 1;
  healthyProgress.boss.currentIntent = { id: 'still-phase1', abilityId: 'credit_block', name: 'Bloqueio', payload: {} };
  completeBossPlayerTurn(healthyProgress, 0);
  assert.equal(healthyProgress.boss.phase, 1);
  assert.equal(healthyProgress.boss.pendingPhase, 3);
  completeBossPlayerTurn(healthyProgress, 1);
  assert.equal(healthyProgress.boss.phase, 3);

  const lowStock = game();
  lowStock.stock = lowStock.stock.slice(0, 40);
  lowStock.boss.currentIntent = { id: 'phase2-stock', abilityId: 'credit_block', name: 'Bloqueio', payload: {} };
  completeBossPlayerTurn(lowStock, 0);
  assert.equal(lowStock.boss.phase, 1);
  assert.equal(lowStock.boss.pendingPhase, 2);
  completeBossPlayerTurn(lowStock, 1);
  assert.equal(lowStock.boss.phase, 2);

  const firstDead = game();
  firstDead.deadChunksTaken[0] = 1;
  applyBossDeadTaken(firstDead);
  assert.equal(firstDead.boss.phase, 1);
  assert.equal(firstDead.boss.pendingPhase, 2);
  completeBossPlayerTurn(firstDead, 0);
  completeBossPlayerTurn(firstDead, 1);
  assert.equal(firstDead.boss.phase, 2);

  const secondDead = game();
  secondDead.deadChunksTaken[0] = 2;
  applyBossDeadTaken(secondDead);
  completeBossPlayerTurn(secondDead, 0);
  completeBossPlayerTurn(secondDead, 1);
  assert.equal(secondDead.boss.phase, 3);
});

test('auditoria anunciada na fase dois nao muda ao entrar na fase tres', () => {
  const state = game();
  state.boss.phase = 2;
  state.boss.phaseTransitions = [1, 2];
  state.stock = state.stock.slice(0, 18);
  state.boss.currentIntent = { id: 'audit-transition', abilityId: 'suit_audit', name: 'Auditoria', payload: { suit: '♦', suitLabel: 'Ouros', required: 3, progress: 0 } };
  applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'suja', cardsAdded: [] });
  assert.equal(state.boss.phase, 2);
  assert.equal(state.boss.pendingPhase, 3);
  assert.equal(state.boss.currentIntent.payload.required, 3);
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.phase, 3);
});

test('divida maxima encerra a batalha no turno do chefe', () => {
  const state = game();
  state.boss.danger = 96;
  state.boss.currentIntent = { id: 'fatal-fixed', abilityId: 'fixed_interest', name: 'Juros Fixos', payload: {} };
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.danger, 100);
  assert.equal(state.boss.result.victory, false);
  assert.equal(state.boss.result.reason, 'max_debt');
});

test('intencao anunciada permanece ate o fim da rodada', () => {
  const state = game();
  state.boss.currentIntent = { id: 'announced', abilityId: 'credit_block', name: 'Bloqueio', payload: {} };
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.currentIntent.id, 'announced');
  completeBossPlayerTurn(state, 1);
  assert.notEqual(state.boss.currentIntent?.id, 'announced');
});

test('Dominadora usa 2800 HP e bloqueia cartas individuais', () => {
  const state = dominatrixGame();
  state.teams[0].melds = [[{ id: 'effect-base-5', rank: '5', suit: '♠' }, { id: 'effect-base-6', rank: '6', suit: '♠' }]];
  assert.equal(state.boss.hp, 2800);
  state.boss.currentIntent = { abilityId: 'collar', payload: { targetPlayerId: 0, cardId: 'd0-a' } };
  assert.equal(isBossCardBlocked(state, 0, 'd0-a', 'play'), true);
  assert.equal(isBossCardBlocked(state, 0, 'd0-a', 'discard'), true);
  assert.equal(isBossCardBlocked(state, 0, 'd0-b', 'play'), false);

  state.boss.currentIntent = { abilityId: 'exposure', payload: { targetPlayerId: 0, cardId: 'd0-b' } };
  assert.equal(getBossCardEffect(state, 0, 'd0-b'), 'exposed');
  assert.equal(isBossCardBlocked(state, 0, 'd0-b', 'play'), false);
  assert.equal(isBossCardBlocked(state, 0, 'd0-b', 'discard'), true);
});

test('HP máximo atualizado para Banqueiro e Dominadora', () => {
  assert.equal(game().boss.maxHp, 2650);
  assert.equal(dominatrixGame().boss.maxHp, 2800);
});

test('Dominação é individual e derrota a equipe somente quando ambos chegam a 50 pontos', () => {
  const state = dominatrixGame();
  state.boss.chainsByPlayer = { 0: 3.52, 1: 3.52 };
  state.boss.pendingChoices = [
    { id: 'c0', playerId: 0, type: 'forced_choice', options: ['chain'] },
    { id: 'c1', playerId: 1, type: 'forced_choice', options: ['chain'] },
  ];
  resolveBossChoice(state, 0, 'chain');
  assert.equal(getBossChains(state, 0), 4);
  assert.equal(state.boss.result, null);
  resolveBossChoice(state, 1, 'chain');
  assert.equal(getBossChains(state, 1), 4);
  assert.equal(state.boss.result.reason, 'both_players_dominated');
});

test('Mãos Atadas e Separação persistem no estado da intenção', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = { abilityId: 'hands_tied', payload: { newMeldCounts: {} } };
  assert.equal(canBossCreateMeld(state, 0), true);
  applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: [], isNewMeld: true });
  assert.equal(canBossCreateMeld(state, 0), false);
  assert.equal(canBossCreateMeld(state, 1), false);

  state.boss.currentIntent = { abilityId: 'separation', payload: { meldOwners: {} } };
  applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: [{ id: 'x' }] });
  assert.equal(canBossUseMeld(state, 0, 0), true);
  assert.equal(canBossUseMeld(state, 1, 0), false);
});

test('Posse restaura o dano do jogo e uma carta legal reaplica o dano uma única vez', () => {
  const state = dominatrixGame();
  const meld = ['3', '4', '5', '6', '7', '8', '9'].map((rank) => ({ id: `pos-${rank}`, rank, suit: '♠' }));
  state.teams[0].melds = [meld];
  const original = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: meld, isNewMeld: true });
  assert.equal(original.damage, 245);
  assert.equal(state.boss.hp, 2555);
  state.boss.currentIntent = { id: 'possession-order', abilityId: 'possession', name: 'Posse', duration: 'full_round', payload: { meldIndex: 0 } };
  completeBossPlayerTurn(state, 0);
  const possessionEvent = completeBossPlayerTurn(state, 1);
  assert.equal(possessionEvent.suppressedDamage, 245);
  assert.equal(state.boss.hp, 2800);
  const firstContribution = { id: 'pos-10', rank: '10', suit: '♠' };
  state.teams[0].melds[0].push(firstContribution);
  const progressEvent = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'limpa', newKind: 'limpa', cardsAdded: [firstContribution] });
  assert.equal(progressEvent.possessionReleased, false);
  assert.equal(progressEvent.cardDamage, 10);
  assert.equal(state.boss.hp, 2790);
  assert.equal(state.boss.possessions.length, 1);
  const secondContribution = { id: 'pos-j', rank: 'J', suit: '♠' };
  state.teams[0].melds[0].push(secondContribution);
  const breakEvent = applyBossMeldTransition(state, { teamId: 0, playerId: 1, meldIndex: 0, oldKind: 'limpa', newKind: 'limpa', cardsAdded: [secondContribution] });
  assert.equal(breakEvent.possessionReleased, true);
  assert.equal(breakEvent.possessionReappliedDamage, 245);
  assert.equal(breakEvent.cardDamage, 10);
  assert.equal(breakEvent.damage, 255);
  assert.equal(state.boss.possessions.length, 0);
  assert.equal(state.boss.hp, 2535);
  assert.equal(applyBossMeldTransition(state, { teamId: 0, playerId: 1, meldIndex: 0, oldKind: 'limpa', newKind: 'limpa', cardsAdded: [secondContribution] }), null);
  assert.equal(state.boss.hp, 2535);
});

test('Limpa remove 4 pontos de Dominação de quem causou dano', () => {
  const state = dominatrixGame();
  state.boss.chainsByPlayer[0] = 2;
  const event = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  assert.equal(event.damage, 200);
  assert.equal(event.chainsRemoved, 0.32);
  assert.equal(getBossChains(state, 0), 1.68);
});

test('Troca Forçada e Favorita alteram as mãos e Correntes sem destruir cartas', () => {
  const swapState = dominatrixGame();
  const beforeIds = swapState.players.flatMap((player) => player.hand.map((card) => card.id)).sort();
  swapState.boss.currentIntent = { id: 'swap', abilityId: 'forced_swap', name: 'Troca Forçada', payload: {} };
  completeBossPlayerTurn(swapState, 0);
  const swapEvent = completeBossPlayerTurn(swapState, 1);
  assert.equal(swapEvent.abilityId, 'forced_swap');
  assert.equal(swapEvent.receivedCards.length, 2);
  assert.equal(swapEvent.sentCards.length, 2);
  assert.equal(swapEvent.eventId, swapEvent.actionId);
  assert.ok(swapEvent.receivedCards.every((entry) => entry.cardId && entry.cardLabel && entry.fromPlayerId !== entry.playerId));
  for (const sent of swapEvent.sentCards) {
    assert.equal(sent.card.id, sent.cardId);
    assert.equal(swapState.players[sent.playerId].hand.some((card) => card.id === sent.cardId), false);
    assert.equal(swapState.players[sent.toPlayerId].hand.some((card) => card.id === sent.cardId), true);
  }
  assert.deepEqual(swapState.players.flatMap((player) => player.hand.map((card) => card.id)).sort(), beforeIds);
  assert.ok(swapState.players[0].hand.some((card) => card.id.startsWith('d1-')));

  const favoriteState = dominatrixGame();
  favoriteState.boss.chainsByPlayer = { 0: 1, 1: 0 };
  favoriteState.boss.currentIntent = { id: 'favorite', abilityId: 'favorite', name: 'Favorita', payload: { protectedPlayerId: 0, punishedPlayerId: 1 } };
  completeBossPlayerTurn(favoriteState, 0);
  completeBossPlayerTurn(favoriteState, 1);
  assert.equal(getBossChains(favoriteState, 0), 1);
  assert.equal(getBossChains(favoriteState, 1), 0.64);
});

test('Ordem Final só sorteia duas cartas legalmente jogáveis após o aceite', () => {
  const state = buildBossDebugScenario(null, { bossId: 'dominadora', abilityId: 'final_order', phase: 3 }).state;
  state.boss.phase = 3;
  state.boss.phaseTransitions = [1, 2, 3];
  const intent = selectNextBossIntent(state, { debug: true, forcedAbilityId: 'final_order' });

  assert.equal(intent.abilityId, 'final_order');
  assert.equal(intent.payload.orders.length, 2);
  for (const order of intent.payload.orders) {
    const player = state.players.find((entry) => entry.id === order.playerId);
    assert.equal(order.cardIds, undefined, 'choice is blind before acceptance');
    assert.ok(player.hand.length >= 2);
  }
});

test('Ordem Final oferece escolha cega e marca duas cartas após aceitar', () => {
  const state = buildBossDebugScenario(null, { bossId: 'dominadora', abilityId: 'final_order', phase: 3 }).state;
  state.boss.phase = 3;
  state.stock.length = 18;
  state.boss.currentIntent = {
    id: 'final-order',
    abilityId: 'final_order',
    name: 'Ordem Final',
    payload: {
      orderedPlayerIds: [0, 1],
      orders: [
        { playerId: 0, cardIds: ['d0-a', 'd0-b'] },
        { playerId: 1, cardIds: ['d1-a', 'd1-b'] },
      ],
    },
  };
  assert.equal(completeBossPlayerTurn(state, 0), null);
  const event = completeBossPlayerTurn(state, 1);
  assert.equal(event.abilityId, 'final_order');
  assert.deepEqual(state.boss.pendingChoices.map((choice) => choice.type), ['final_order', 'final_order']);
  assert.deepEqual(state.boss.pendingChoices.map((choice) => choice.options), [
    ['obey', 'chain'],
    ['obey', 'chain'],
  ]);
  assert.equal(state.boss.pendingChoices[0].cardIds, undefined);
  assert.equal(state.boss.pendingChoices[1].cardIds, undefined);
  assert.equal(state.boss.effects.some(effect => effect.id === 'final_order_mark'), false);

  const choiceEvent = resolveBossChoice(state, 0, 'obey');
  assert.equal(choiceEvent.markedCardIds.length, 2);
  assert.ok(choiceEvent.markedCardIds.every(id => state.players[0].hand.some(card => card.id === id)));
  assert.equal(state.boss.effects.filter((effect) => effect.id === 'final_order_mark' && effect.playerId === 0).length, 2);
  assert.equal(getBossCardEffect(state, 0, choiceEvent.markedCardIds[1]), 'final-order');
});

test('Ordem Final aplica um Chicote por carta aceita que nao entrou em jogo', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = null;
  state.boss.pendingChoices = [];
  state.boss.bossFlow = null;
  state.boss.effects.push(
    { id: 'final_order_mark', source: 'final_order', playerId: 0, cardId: 'd0-a', expiresAfterTurn: true },
    { id: 'final_order_mark', source: 'final_order', playerId: 0, cardId: 'd0-b', expiresAfterTurn: true },
  );
  const used = state.players[0].hand.find((card) => card.id === 'd0-a');
  state.players[0].hand = state.players[0].hand.filter((card) => card.id !== used.id);
  state.teams[0].melds = [[used]];

  completeBossPlayerTurn(state, 0);

  assert.equal(getBossChains(state, 0), 0.48);
  assert.equal(state.boss.effects.some((effect) => effect.id === 'final_order_mark' && effect.playerId === 0), false);
  const resolved = [...state.boss.eventLog].reverse().find((entry) => entry.type === 'finalOrderResolved');
  assert.equal(resolved.chainsApplied, 0.48);
  assert.deepEqual(resolved.usedCardIds, ['d0-a']);
  assert.deepEqual(resolved.missedCardIds, ['d0-b']);
});

test('Batida fixa mantém 100 de dano mesmo quando o jogador está Dominado', () => {
  const normal = dominatrixGame();
  normal.boss.hp = 1000;
  const normalEvent = applyBossFinalStrike(normal, 400, 0);

  const dominated = dominatrixGame();
  dominated.boss.hp = 1000;
  dominated.boss.chainsByPlayer[0] = 4;
  const dominatedEvent = applyBossFinalStrike(dominated, 400, 0);
  assert.equal(normalEvent.damage, 100);
  assert.equal(dominatedEvent.damage, 100);
});

test('escolha pendente bloqueia acoes, sobrevive ao reload e impede nova intencao', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = null;
  state.boss.presentationUntil = Date.now() - 1000;
  state.boss.pendingChoices = [{ id: 'mandatory', playerId: 0, type: 'forced_choice', options: ['draw2', 'chain'] }];
  assert.equal(hasPendingBossChoices(state), true);
  assert.equal(canBossPerformCommonAction(state), false);
  assert.equal(selectNextBossIntent(state), null);
  assert.equal(completeBossPlayerTurn(state, 0), null);

  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(hasPendingBossChoices(restored), true);
  assert.equal(canBossPerformCommonAction(restored), false);
  assert.equal(restored.boss.currentIntent, null);
});

test('ultima escolha inicia o turno formal antes da proxima intencao e opcoes invalidas nao executam', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = null;
  state.boss.pendingChoices = [{ id: 'mandatory', playerId: 0, type: 'forced_choice', options: ['draw2', 'chain'] }];
  assert.equal(resolveBossChoice(state, 0, 'lock_card'), null);
  assert.equal(state.boss.pendingChoices.length, 1);
  const event = resolveBossChoice(state, 0, 'chain');
  assert.equal(event.option, 'chain');
  assert.equal(state.boss.pendingChoices.length, 0);
  assert.equal(state.boss.bossFlow.stage, 'result');
  assert.equal(state.boss.currentIntent, null);
  advanceFlowStage(state);
  assert.ok(state.boss.currentIntent);
  assert.equal(state.boss.bossFlow.stage, 'ability');
});

test('comprar duas cartas recicla morto e usa Corrente se a compra for impossivel', () => {
  const recycled = dominatrixGame();
  recycled.stock = [];
  recycled.deadPiles = [[{ id: 'dead-a' }, { id: 'dead-b' }], []];
  recycled.boss.currentIntent = null;
  recycled.boss.pendingChoices = [{ id: 'draw', playerId: 0, type: 'forced_choice', options: ['draw2', 'chain'] }];
  const before = recycled.players[0].hand.length;
  const recycledEvent = resolveBossChoice(recycled, 0, 'draw2');
  assert.equal(recycled.players[0].hand.length, before + 2);
  assert.equal(recycled.deadPiles[0].length, 0);
  assert.equal(recycledEvent.drawnCount, 2);
  assert.deepEqual(new Set(recycledEvent.drawnCardIds), new Set(['dead-a', 'dead-b']));
  assert.match(recycledEvent.outcome, /^2 cartas compradas;/);
  assert.ok(recycledEvent.drawnCardIds.includes(recycledEvent.lockedCardId));
  assert.ok(recycledEvent.lockedCardLabel);
  assert.equal(isBossCardBlocked(recycled, 0, recycledEvent.lockedCardId, 'play'), true);

  const fallback = dominatrixGame();
  fallback.stock = [];
  fallback.deadPiles = [[], []];
  fallback.boss.currentIntent = null;
  fallback.boss.pendingChoices = [{ id: 'draw-fail', playerId: 0, type: 'forced_choice', options: ['draw2', 'chain'] }];
  resolveBossChoice(fallback, 0, 'draw2');
  assert.equal(getBossChains(fallback, 0), 1);
});

test('lock_card exige carta valida', () => {
  const state = dominatrixGame();
  state.players[0].hand = [];
  state.boss.currentIntent = null;
  state.boss.pendingChoices = [{ id: 'lock', playerId: 0, type: 'final_order_lock', options: ['lock_card', 'chain'] }];
  assert.equal(resolveBossChoice(state, 0, 'lock_card'), null);
  assert.equal(state.boss.pendingChoices.length, 1);
  assert.equal(state.boss.effects.length, 0);
});


test('Ordem Final identifica a carta presa no evento e no efeito ativo', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = null;
  state.boss.pendingChoices = [{ id: 'lock-id', playerId: 0, type: 'final_order_lock', options: ['lock_card', 'chain'] }];

  const event = resolveBossChoice(state, 0, 'lock_card');

  assert.equal(event.choiceType, 'final_order_lock');
  assert.ok(event.lockedCardId);
  assert.ok(event.lockedCardLabel);
  assert.deepEqual(event.lockedCardIds, [event.lockedCardId]);
  assert.deepEqual(event.lockedCardLabels, [event.lockedCardLabel]);
  const effect = state.boss.effects.find((entry) => entry.id === 'choice_lock' && entry.playerId === 0);
  assert.equal(effect.cardId, event.lockedCardId);
  assert.equal(isBossCardBlocked(state, 0, event.lockedCardId, 'play'), true);
  assert.ok(event.outcome.includes(event.lockedCardLabel));
});

test('Dupla Coleira afeta os dois durante a rodada', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = {
    id: 'double', abilityId: 'double_collar', name: 'Dupla Coleira', duration: 'full_round',
    payload: { lockedCards: [{ playerId: 0, cardId: 'd0-a' }, { playerId: 1, cardId: 'd1-a' }] },
  };
  assert.equal(isBossCardBlocked(state, 0, 'd0-a'), true);
  assert.equal(isBossCardBlocked(state, 1, 'd1-a'), true);
  completeBossPlayerTurn(state, 0);
  assert.equal(isBossCardBlocked(state, 1, 'd1-a'), true);
});

test('Fechado nega o lixo quando a justificativa usa carta presa pela Coleira sem mutar a mesa', () => {
  const state = dominatrixGame();
  const threeClubs = { id: 'three-clubs', rank: '3', suit: '\u2663' };
  const fiveClubs = { id: 'five-clubs', rank: '5', suit: '\u2663' };
  state.variant = 'fechado';
  state.players[0].hand = [threeClubs, fiveClubs];
  state.discard = [{ id: 'four-clubs', rank: '4', suit: '\u2663' }];
  state.teams[0].melds = [];
  state.boss.currentIntent = {
    id: 'collar-closed-discard',
    abilityId: 'collar',
    name: 'Coleira',
    duration: 'target_turn',
    payload: { targetPlayerId: 0, cardId: threeClubs.id },
  };
  const before = structuredClone({ hand: state.players[0].hand, discard: state.discard, melds: state.teams[0].melds });

  const result = validateBossClosedDiscardSelection(state, 0, [threeClubs, fiveClubs]);

  assert.equal(result.allowed, false);
  assert.equal(result.blockedCardId, threeClubs.id);
  assert.match(result.message, /carta.*presa/i);
  assert.deepEqual({ hand: state.players[0].hand, discard: state.discard, melds: state.teams[0].melds }, before);
});

test('Fechado permite a mesma justificativa do lixo quando o 3 de paus nao esta preso', () => {
  const state = dominatrixGame();
  const threeClubs = { id: 'three-clubs-free', rank: '3', suit: '\u2663' };
  const fiveClubs = { id: 'five-clubs-free', rank: '5', suit: '\u2663' };
  state.variant = 'fechado';
  state.players[0].hand = [threeClubs, fiveClubs];
  state.discard = [{ id: 'four-clubs-free', rank: '4', suit: '\u2663' }];
  state.teams[0].melds = [];
  state.boss.currentIntent = null;

  const result = validateBossClosedDiscardSelection(state, 0, [threeClubs, fiveClubs]);

  assert.equal(result.allowed, true);
  assert.equal(result.message, '');
});

test('Separacao e Maos Atadas duram a rodada inteira', () => {
  for (const abilityId of ['separation', 'hands_tied']) {
    const state = dominatrixGame();
    state.boss.currentIntent = { id: abilityId, abilityId, name: abilityId, duration: 'full_round', payload: abilityId === 'separation' ? { meldOwners: {} } : { newMeldCounts: {} } };
    completeBossPlayerTurn(state, 0);
    assert.equal(state.boss.currentIntent.abilityId, abilityId);
    completeBossPlayerTurn(state, 1);
    assert.notEqual(state.boss.currentIntent?.id, abilityId);
  }
});

test('Controle Absoluto permanece ate o jogador alvo concluir o turno', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = { id: 'control', abilityId: 'absolute_control', name: 'Controle Absoluto', duration: 'target_turn', payload: { targetPlayerId: 1, cardId: 'd1-a' } };
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.currentIntent.id, 'control');
  completeBossPlayerTurn(state, 1);
  assert.notEqual(state.boss.currentIntent?.id, 'control');
});

test('valor anunciado na fase dois fica congelado ao entrar na fase tres', () => {
  const state = game();
  state.boss.currentIntent = { id: 'frozen', abilityId: 'fixed_interest', name: 'Juros Fixos', duration: 'full_round', announcedPhase: 2, payload: { amount: 6 } };
  state.stock = state.stock.slice(0, 18);
  completeBossPlayerTurn(state, 0);
  const event = completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.phase, 3);
  assert.equal(event.dangerDelta, 6);
});

test('Coleira no primeiro jogador nao permite outra habilidade resolver no mesmo round', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = { id: 'collar-r1', abilityId: 'collar', name: 'Coleira', duration: 'target_turn', activatedRound: 1, payload: { targetPlayerId: 0, cardId: 'd0-a' } };
  const collarEvent = completeBossPlayerTurn(state, 0);
  assert.equal(collarEvent.abilityId, 'collar');
  assert.equal(state.boss.currentIntent, null);
  const secondTurnEvent = completeBossPlayerTurn(state, 1);
  assert.equal(secondTurnEvent, null);
  assert.equal(state.boss.roundNumber, 2);
  assert.equal(state.boss.eventLog.filter((entry) => entry.type === 'bossAbility').length, 1);
  assert.equal(state.boss.bossFlow.stage, 'result');
  let guard = 0;
  while (!state.boss.currentIntent && guard++ < 6) advanceFlowStage(state);
  if (state.boss.currentIntent) assert.equal(state.boss.currentIntent.activatedRound, 2);
  assert.equal(state.boss.eventLog.filter((entry) => entry.type === 'bossAbility').length, 1);
});

test('habilidade anunciada na virada so resolve no ciclo seguinte', () => {
  const state = dominatrixGame();
  state.teams[0].melds = [[{ id: 'exposure-base-1', rank: '4', suit: '♠' }, { id: 'exposure-base-2', rank: '5', suit: '♠' }]];
  state.boss.currentIntent = { id: 'exposure-r1', abilityId: 'exposure', name: 'Exposicao', duration: 'target_turn', activatedRound: 1, payload: { targetPlayerId: 0, cardId: 'd0-a' } };
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  advanceFlowStage(state);
  const nextIntent = state.boss.currentIntent;
  assert.equal(nextIntent.activatedRound, 2);
  assert.equal(state.boss.eventLog.filter((entry) => entry.type === 'bossAbility').length, 1);
  completeBossPlayerTurn(state, 0);
  assert.ok(state.boss.eventLog.filter((entry) => entry.type === 'bossAbility').length <= 2);
});

test('Posse atravessa a rodada e termina com contribuicao dos dois jogadores', () => {
  const state = dominatrixGame();
  state.teams[0].melds = [[{ id: 'base-possession-round', rank: '3', suit: '♠' }]];
  state.boss.possessions = [{ id: 'possession-r1', teamId: 0, meldIndex: 0, progress: 0, required: 1, suppressedDamage: 0 }];
  state.boss.currentIntent = { id: 'hands-r1', abilityId: 'hands_tied', name: 'Mãos Atadas', duration: 'full_round', activatedRound: 1, payload: { newMeldCounts: {} } };
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.roundNumber, 2);
  assert.equal(state.boss.possessions[0].id, 'possession-r1');
  assert.equal(state.boss.possessions[0].progress, 0);
  applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'suja', cardsAdded: [{ id: 'pos-1' }] });
  assert.equal(state.boss.possessions.length, 1);
  applyBossMeldTransition(state, { teamId: 0, playerId: 1, meldIndex: 0, oldKind: 'suja', newKind: 'suja', cardsAdded: [{ id: 'pos-2' }] });
  assert.equal(state.boss.possessions.length, 0);
  assert.match(state.boss.lastEvent.outcome, /rompeu a Posse/);
});

test('Coleira e Exposicao nunca recebem cardId nulo', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const state = dominatrixGame();
    state.boss.seed = seed;
    state.boss.phase = 1;
    state.players[0].hand = [];
    state.players[1].hand = [{ id: `valid-${seed}`, rank: '8', suit: '♥' }];
    const intent = selectNextBossIntent(state);
    if (intent?.abilityId === 'collar' || intent?.abilityId === 'exposure') {
      assert.equal(intent.payload.targetPlayerId, 1);
      assert.equal(intent.payload.cardId, `valid-${seed}`);
    }
  }
});

test('Ordem Final encontra primeiro a escolha do jogador local', () => {
  const state = dominatrixGame();
  state.boss.pendingChoices = [
    { id: 'choice-player-0', playerId: 0, options: ['draw2', 'chain'] },
    { id: 'choice-player-1', playerId: 1, options: ['lock_card', 'chain'] },
  ];
  assert.equal(getBossPendingChoice(state, 1).id, 'choice-player-1');
});

test('primeira rodada comeca pelo turno formal do chefe e bloqueia controles durante a apresentacao', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = null;
  const started = beginBossTurn(state, { first: true, now: 1000 });
  assert.equal(started.stage, 'ability');
  assert.equal(state.boss.bossFlow.endsAt, 7000);
  assert.ok(state.boss.currentIntent);
  assert.equal(isBossTurnActive(state), true);
  assert.equal(canBossPerformCommonAction(state), false);
  assert.equal(advanceBossTurn(state, 6999), null);

  let guard = 0;
  while ((isBossTurnActive(state) || getBossPendingChoice(state, 0)) && guard++ < 8) {
    const choice = getBossPendingChoice(state, 0);
    if (choice) resolveBossChoice(state, 0, choice.options.includes('chain') ? 'chain' : choice.options[0]);
    else advanceFlowStage(state);
  }
  assert.equal(state.boss.bossFlow.stage, 'players');
  assert.equal(canBossPerformCommonAction(state), true);
});

test('mudanca de fase apresenta resultado, fase, provocacao e so depois escolhe a nova habilidade', () => {
  const state = game();
  state.stock = state.stock.slice(0, 40);
  state.boss.currentIntent = { id: 'old-phase-intent', abilityId: 'fixed_interest', name: 'Juros Fixos', duration: 'full_round', announcedPhase: 1, payload: { amount: 6 } };
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.phase, 2);
  assert.equal(state.boss.currentIntent, null);
  assert.equal(state.boss.bossFlow.stage, 'result');
  assert.equal(advanceFlowStage(state).stage, 'phase');
  assert.equal(state.boss.currentIntent, null);
  assert.equal(advanceFlowStage(state).stage, 'taunt');
  assert.equal(state.boss.currentIntent, null);
  assert.equal(advanceFlowStage(state).stage, 'ability');
  assert.ok(state.boss.currentIntent);
  assert.notEqual(state.boss.currentIntent.id, 'old-phase-intent');
  assert.equal(state.boss.currentIntent.announcedPhase, 2);
});

test('Coleira escolhe ate duas cartas distintas e nunca anuncia alvo nulo', () => {
  let twoCardIntent = null;
  for (let seed = 1; seed <= 120 && !twoCardIntent; seed++) {
    const state = dominatrixGame();
    state.boss.seed = seed;
    const intent = selectNextBossIntent(state);
    if (intent?.abilityId === 'collar') twoCardIntent = intent;
  }
  assert.ok(twoCardIntent);
  assert.ok(twoCardIntent.payload.targetPlayerId != null);
  assert.equal(twoCardIntent.payload.cardIds.length, 1);
  assert.equal(new Set(twoCardIntent.payload.cardIds).size, 1);

  let oneCardIntent = null;
  for (let seed = 1; seed <= 120 && !oneCardIntent; seed++) {
    const state = dominatrixGame();
    state.boss.seed = seed;
    state.players.forEach((player, index) => { player.hand = [{ id: `only-${index}`, rank: '8', suit: '♥' }]; });
    const intent = selectNextBossIntent(state);
    if (intent?.abilityId === 'collar') oneCardIntent = intent;
  }
  assert.equal(oneCardIntent, null);
});

test('Exposicao permite jogar, impede descarte e registra sucesso ou Chicote por falha', () => {
  const success = dominatrixGame();
  success.teams[0].melds = [[{ id: 'exposure-success-1', rank: '4', suit: '♠' }, { id: 'exposure-success-2', rank: '5', suit: '♠' }]];
  success.boss.currentIntent = { id: 'exposure-success', abilityId: 'exposure', name: 'Exposicao', duration: 'target_turn', payload: { targetPlayerId: 0, cardId: 'd0-a' } };
  assert.equal(isBossCardBlocked(success, 0, 'd0-a', 'play'), false);
  assert.equal(isBossCardBlocked(success, 0, 'd0-a', 'discard'), true);
  success.players[0].hand = success.players[0].hand.filter((card) => card.id !== 'd0-a');
  const successEvent = completeBossPlayerTurn(success, 0);
  assert.equal(successEvent.exposureSuccess, true);
  assert.match(successEvent.outcome, /Dominação \+1/);

  const failure = dominatrixGame();
  failure.teams[0].melds = [[{ id: 'exposure-failure-1', rank: '4', suit: '♠' }, { id: 'exposure-failure-2', rank: '5', suit: '♠' }]];
  failure.boss.currentIntent = { id: 'exposure-failure', abilityId: 'exposure', name: 'Exposicao', duration: 'target_turn', payload: { targetPlayerId: 0, cardId: 'd0-a' } };
  const failureEvent = completeBossPlayerTurn(failure, 0);
  assert.equal(failureEvent.exposureSuccess, false);
  assert.equal(getBossChains(failure, 0), 0.72);
  assert.match(failureEvent.outcome, /Dominação \+9/);
});

test('Escolha Forcada oferece somente Corrente ou ordem valida', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = null;
  state.boss.pendingChoices = [{
    id: 'forced-order',
    playerId: 0,
    type: 'forced_choice',
    options: ['chain', 'order'],
    order: { type: 'no_new_meld', label: 'Nao criar jogo novo neste turno.' },
  }];
  const choice = getBossPendingChoice(state, 0);
  assert.deepEqual(choice.options, ['chain', 'order']);
  assert.equal(resolveBossChoice(state, 0, 'draw2'), null);
  assert.equal(state.boss.pendingChoices.length, 1);
  const event = resolveBossChoice(state, 0, 'order');
  assert.equal(event.option, 'order');
  assert.equal(state.boss.activeOrders[0].type, 'no_new_meld');
});

test('Escolha Forcada bloqueia imediatamente apos o anuncio e libera o turno depois da decisao', () => {
  const state = dominatrixGame();
  state.stock = [{ id: 'choice-a', rank: '9', suit: '♣' }, { id: 'choice-b', rank: '10', suit: '♣' }];
  state.boss.currentIntent = {
    id: 'forced-now',
    abilityId: 'forced_choice',
    name: 'Escolha Forcada',
    duration: 'until_choice',
    payload: { targetPlayerId: 0 },
  };
  state.boss.bossFlow = { id: 'flow-forced', stage: 'ability', queue: [], startedAt: 1000, endsAt: 2000 };

  const choiceStep = advanceBossTurn(state, 2001);
  assert.equal(choiceStep.stage, 'choice');
  assert.equal(getBossPendingChoice(state, 0)?.type, 'forced_choice');
  assert.equal(canBossPerformCommonAction(state), false);

  const event = resolveBossChoice(state, 0, 'chain');
  assert.equal(event.option, 'chain');
  assert.equal(getBossChains(state, 0), 0.48);
  assert.equal(state.boss.pendingChoices.length, 0);
  assert.equal(state.boss.currentIntent, null);
  assert.equal(state.boss.bossFlow.stage, 'players');
  assert.equal(canBossPerformCommonAction(state), true);
});

test('Ordem aceita pelo segundo jogador permanece ate o turno dele', () => {
  const state = dominatrixGame();
  state.currentPlayer = 0;
  state.turnNumber = 7;
  state.boss.currentIntent = {
    id: 'forced-second',
    abilityId: 'forced_choice',
    name: 'Escolha Forcada',
    duration: 'until_choice',
    payload: { targetPlayerId: 1, order: { type: 'no_new_meld', label: 'Nao criar jogo novo neste turno.' } },
  };
  state.boss.bossFlow = { id: 'flow-second', stage: 'ability', queue: [], startedAt: 1000, endsAt: 2000 };

  advanceBossTurn(state, 2001);
  const event = resolveBossChoice(state, 1, 'order');
  assert.equal(event.option, 'order');
  assert.equal(state.boss.activeOrders[0].targetPlayerId, 1);

  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.activeOrders[0].status, 'active');

  state.turnNumber += 1;
  completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.activeOrders[0].status, 'obeyed');
});

test('Correntes nao diminuem automaticamente no fim do turno', () => {
  const state = dominatrixGame();
  state.boss.chainsByPlayer[0] = 4;
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.chainsByPlayer[0], 4);
  assert.equal(state.boss.eventLog.some((entry) => entry.type === 'chainChange' && entry.reason === 'domination_ended'), false);
});

test('primeira habilidade das fases novas usa a lista introdutoria de cada chefe', () => {
  const cases = [
    { create: game, phase: 2, allowed: ['suit_audit', 'pledge', 'compound_interest'] },
    { create: game, phase: 3, allowed: ['compound_interest', 'suit_audit', 'maintenance_fee'] },
    { create: dominatrixGame, phase: 2, allowed: ['forced_swap', 'hands_tied', 'possession', 'favorite'] },
    { create: dominatrixGame, phase: 3, allowed: ['double_collar', 'separation', 'absolute_control', 'break_will', 'final_order'] },
  ];
  cases.forEach(({ create, phase, allowed }) => {
    const state = create();
    state.boss.currentIntent = null;
    state.boss.phase = phase;
    state.boss.phaseTransitionId = `phase-${phase}`;
    state.boss.phaseIntroPending = phase;
    if (state.boss.id === 'dominadora') state.teams[0].melds = [[{ id: 'meld-card' }]];
    const intent = selectNextBossIntent(state);
    assert.ok(allowed.includes(intent.abilityId), `${state.boss.id} fase ${phase}: ${intent.abilityId}`);
    assert.equal(intent.selectionSource, 'phase_intro');
    assert.equal(intent.phaseTransitionId, `phase-${phase}`);
    assert.equal(state.boss.phaseIntroPending, null);
  });
});

test('depois da introducao da fase o sorteio volta ao fluxo normal', () => {
  const state = dominatrixGame();
  state.boss.phase = 2;
  state.boss.phaseTransitionId = 'phase-2';
  state.boss.phaseIntroPending = 2;
  state.teams[0].melds = [[{ id: 'meld-card' }]];
  const intro = selectNextBossIntent(state);
  assert.equal(intro.selectionSource, 'phase_intro');
  state.boss.lastAbilityId = intro.abilityId;
  state.boss.currentIntent = null;
  const next = selectNextBossIntent(state);
  assert.equal(next.selectionSource, 'normal');
  assert.equal(next.phaseTransitionId, null);
});

test('habilidade introdutoria inelegivel tenta outra da lista e fallback normal permanece seguro', () => {
  const banker = game();
  banker.boss.currentIntent = null;
  banker.boss.phase = 2;
  banker.boss.phaseIntroPending = 2;
  banker.teams[0].melds = [];
  const eligibleIntro = selectNextBossIntent(banker);
  assert.equal(eligibleIntro.selectionSource, 'phase_intro');
  assert.notEqual(eligibleIntro.abilityId, 'pledge');

  const fallback = dominatrixGame();
  fallback.players = [fallback.players[0]];
  fallback.teams[0].playerIndexes = [0];
  fallback.teams[0].melds = [];
  fallback.boss.phase = 2;
  fallback.boss.phaseIntroPending = 2;
  const normalIntent = selectNextBossIntent(fallback);
  assert.ok(normalIntent);
  assert.equal(normalIntent.selectionSource, 'phase_intro_fallback');
  assert.ok(['collar', 'forced_choice', 'exposure'].includes(normalIntent.abilityId));
  assert.ok(normalIntent.payload);
});

test('transicao de fase usa id estavel e ordena fase, provocacao e habilidade', () => {
  const state = game();
  state.stock = state.stock.slice(0, 40);
  state.boss.currentIntent = { id: 'old', abilityId: 'fixed_interest', name: 'Juros Fixos', duration: 'full_round', payload: { amount: 6 } };
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  const transitionId = state.boss.phaseTransitionId;
  assert.ok(transitionId);
  assert.equal(state.boss.bossFlow.phaseTransitionId, transitionId);
  assert.equal(state.boss.bossFlow.stage, 'result');
  assert.equal(canBossPerformCommonAction(state), false);
  assert.equal(advanceFlowStage(state).stage, 'phase');
  assert.equal(canBossPerformCommonAction(state), false);
  assert.equal(state.boss.bossFlow.endsAt - state.boss.bossFlow.startedAt, 3000);
  assert.equal(advanceFlowStage(state).stage, 'taunt');
  assert.equal(canBossPerformCommonAction(state), false);
  assert.equal(state.boss.bossFlow.endsAt - state.boss.bossFlow.startedAt, 4000);
  assert.equal(advanceFlowStage(state).stage, 'ability');
  assert.equal(canBossPerformCommonAction(state), false);
  assert.equal(state.boss.currentIntent.selectionSource, 'phase_intro');
  assert.notEqual(state.boss.currentIntent.id, 'old');
});

test('Troca Forcada e anunciada antes de aplicar e snapshot nao duplica o efeito', () => {
  let state = null;
  for (let seed = 1; seed < 300 && !state; seed++) {
    const candidate = dominatrixGame();
    candidate.boss.seed = seed;
    candidate.boss.phase = 2;
    candidate.boss.phaseIntroPending = 2;
    candidate.teams[0].melds = [[{ id: 'meld-card' }]];
    beginBossTurn(candidate, { now: 1000 });
    if (candidate.boss.currentIntent?.abilityId === 'forced_swap') state = candidate;
  }
  assert.ok(state);
  const handsBefore = state.players.map((player) => player.hand.map((card) => card.id));
  const sequenceBefore = state.boss.actionSequence;
  assert.equal(state.boss.currentIntent.intentStatus, 'announced');
  assert.deepEqual(state.players.map((player) => player.hand.map((card) => card.id)), handsBefore);

  const reloaded = structuredClone(state);
  const resultStep = advanceBossTurn(reloaded, reloaded.boss.bossFlow.endsAt + 1);
  assert.equal(resultStep.stage, 'result');
  assert.equal(reloaded.boss.currentIntent.intentStatus, 'applied');
  assert.notDeepEqual(reloaded.players.map((player) => player.hand.map((card) => card.id)), handsBefore);
  assert.equal(reloaded.boss.actionSequence, sequenceBefore + 1);
  assert.equal(advanceBossTurn(reloaded, resultStep.endsAt - 1), null);
  assert.equal(reloaded.boss.actionSequence, sequenceBefore + 1);
});

test('Favorita aplica Correntes uma unica vez somente depois do anuncio', () => {
  let state = null;
  for (let seed = 1; seed < 300 && !state; seed++) {
    const candidate = dominatrixGame();
    candidate.boss.seed = seed;
    candidate.boss.phase = 2;
    candidate.boss.phaseIntroPending = 2;
    candidate.teams[0].melds = [[{ id: 'meld-card' }]];
    candidate.boss.chainsByPlayer = { 0: 1, 1: 1 };
    beginBossTurn(candidate, { now: 1000 });
    if (candidate.boss.currentIntent?.abilityId === 'favorite') state = candidate;
  }
  assert.ok(state);
  const before = structuredClone(state.boss.chainsByPlayer);
  assert.deepEqual(state.boss.chainsByPlayer, before);
  state = structuredClone(state);
  const resultStep = advanceBossTurn(state, state.boss.bossFlow.endsAt + 1);
  assert.equal(resultStep.stage, 'result');
  const applied = structuredClone(state.boss.chainsByPlayer);
  assert.notDeepEqual(applied, before);
  advanceBossTurn(state, resultStep.endsAt - 1);
  assert.deepEqual(state.boss.chainsByPlayer, applied);
});
function prepareFixedInterestChoice({ phase = 1, occupiedVaults = false } = {}) {
  const state = game();
  state.currentPlayer = 0;
  state.hasDrawnThisTurn = false;
  state.players[0].name = 'Biel';
  state.players[1].name = 'BOT Luana';
  state.players[0].hand = [{ id: 'guarantee-human', rank: '7', suit: '♣' }];
  state.players[1].hand = [{ id: 'guarantee-bot', rank: '8', suit: '♣' }];
  state.boss.phase = phase;
  state.boss.currentIntent = {
    id: `fixed-phase-${phase}`,
    abilityId: 'fixed_interest',
    name: 'Juros Fixos',
    duration: 'full_round',
    announcedPhase: phase,
    payload: { amount: phase === 3 ? 8 : 6, collateralAmount: phase === 3 ? 5 : 3, holderPlayerId: 0 },
  };
  if (occupiedVaults) {
    state.boss.vaultsByPlayer = {
      0: { playerId: 0, card: { id: 'vault-human', rank: 'Q', suit: '♥' }, requiredDraw: true },
      1: { playerId: 1, card: { id: 'vault-bot', rank: 'K', suit: '♥' }, requiredDraw: true },
    };
  }
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);
  return state;
}

test('Juros Fixos permite pagamento integral ou Cofre com valores congelados', () => {
  const full = prepareFixedInterestChoice();
  const fullChoice = getBossPendingChoice(full, 0);
  assert.deepEqual(fullChoice.options, ['full', 'guarantee']);
  const fullEvent = resolveBossChoice(full, 0, 'full');
  assert.equal(fullEvent.dangerDelta, 6);
  assert.equal(full.boss.danger, 6);

  const collateral = prepareFixedInterestChoice({ phase: 3 });
  const collateralEvent = resolveBossChoice(collateral, 0, 'guarantee');
  assert.equal(collateralEvent.dangerDelta, 0);
  assert.equal(collateral.boss.danger, 0);
  assert.equal(collateral.boss.pendingChoices.length, 0);
  assert.equal(getBossVault(collateral, 0).card.id, 'guarantee-human');
  assert.equal(collateral.players[0].hand.some((card) => card.id === 'guarantee-human'), false);
  assert.equal(getBossVaultQuote(collateral, 0).baseDebt, 5);
  assert.equal(getBossVaultQuote(collateral, 0).maxDebt, 8);
});

test('Cofre permite adiar com juros e força o resgate ao atingir o valor integral', () => {
  const state = prepareFixedInterestChoice();
  resolveBossChoice(state, 0, 'guarantee');
  const restored = JSON.parse(JSON.stringify(state));
  restored.boss.bossFlow = { id: 'players', stage: 'players', queue: [] };
  restored.currentPlayer = 0;
  restored.hasDrawnThisTurn = false;

  assert.equal(isBossVaultDrawRequired(restored, 0), false);
  assert.equal(isBossDiscardBlocked(restored), false);

  restored.turnNumber = 2;
  assert.ok(prepareBossVaultTurn(restored, 0));
  assert.equal(getBossVaultQuote(restored, 0).state, 'open');

  restored.hasDrawnThisTurn = true;
  assert.ok(deferBossVault(restored, 0));
  assert.equal(getBossVaultQuote(restored, 0).totalDebt, 5);

  restored.turnNumber = 3;
  restored.hasDrawnThisTurn = true;
  assert.ok(deferBossVault(restored, 0));
  assert.equal(getBossVaultQuote(restored, 0).totalDebt, 6);

  restored.turnNumber = 4;
  restored.hasDrawnThisTurn = false;
  assert.equal(isBossVaultDrawRequired(restored, 0), true);
  assert.equal(isBossDiscardBlocked(restored), true);
  const event = reclaimBossVault(restored, 0);
  assert.equal(event.cardId, 'guarantee-human');
  assert.equal(event.dangerDelta, 6);
  assert.equal(restored.hasDrawnThisTurn, true);
  assert.equal(getBossVault(restored, 0), null);
  assert.equal(isBossVaultDrawRequired(restored, 0), false);
  assert.equal(reclaimBossVault(restored, 0), null);
  assert.equal(restored.players[0].hand.filter((card) => card.id === 'guarantee-human').length, 1);
});

test('Garantia fica indisponivel quando os dois Cofres estao ocupados', () => {
  const state = prepareFixedInterestChoice({ occupiedVaults: true });
  assert.equal(state.boss.pendingChoices.length, 0);
  assert.equal(state.boss.danger, 6);
});

test('Penhora ignora As-a-As completo e jogos sem extensao legal', () => {
  const completeRanks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  for (let seed = 1; seed <= 80; seed += 1) {
    const state = game();
    state.boss.currentIntent = null;
    state.boss.phase = 2;
    state.boss.seed = seed;
    state.teams[0].melds = [completeRanks.map((rank, index) => ({ id: `complete-${index}`, rank, suit: '♠' }))];
    assert.notEqual(selectNextBossIntent(state)?.abilityId, 'pledge');
  }

  let pledge = null;
  for (let seed = 1; seed <= 200 && !pledge; seed += 1) {
    const state = game();
    state.boss.currentIntent = null;
    state.boss.phase = 2;
    state.boss.seed = seed;
    state.teams[0].melds = [
      completeRanks.map((rank, index) => ({ id: `complete-${index}`, rank, suit: '♠' })),
      ['4', '5', '6'].map((rank) => ({ id: `open-${rank}`, rank, suit: '♥' })),
    ];
    const intent = selectNextBossIntent(state);
    if (intent?.abilityId === 'pledge') pledge = intent;
  }
  assert.ok(pledge);
  assert.equal(pledge.payload.meldIndex, 1);
});

test('Posse nunca escolhe Ás-a-Ás completa e exige jogo com extensão legal', () => {
  const state = dominatrixGame();
  const completeAceToAce = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
    .map((rank, index) => ({ id: `asas-${index}`, rank, suit: '♣', forceNatural: rank === '2' }));
  state.teams[0].melds = [
    completeAceToAce,
    ['4', '5', '6'].map((rank) => ({ id: `eligible-${rank}`, rank, suit: '♥' })),
  ];
  let possession = null;
  for (let seed = 1; seed <= 400 && !possession; seed += 1) {
    state.boss.seed = seed;
    state.boss.phase = 2;
    state.boss.phaseIntroPending = 2;
    state.boss.currentIntent = null;
    const intent = selectNextBossIntent(state);
    if (intent?.abilityId === 'possession') possession = intent;
  }
  assert.ok(possession);
  assert.equal(possession.payload.meldIndex, 1);
});

test('Exposicao so escolhe carta com jogada legal imediata', () => {
  let exposure = null;
  for (let seed = 1; seed <= 300 && !exposure; seed += 1) {
    const state = dominatrixGame();
    state.boss.seed = seed;
    state.boss.currentIntent = null;
    state.teams[0].melds = [[
      { id: 'meld-4', rank: '4', suit: '♠' },
      { id: 'meld-5', rank: '5', suit: '♠' },
      { id: 'meld-6', rank: '6', suit: '♠' },
    ]];
    state.players[0].hand = [
      { id: 'playable-3', rank: '3', suit: '♠' },
      { id: 'dead-q', rank: 'Q', suit: '♦' },
    ];
    state.players[1].hand = [{ id: 'dead-k', rank: 'K', suit: '♣' }];
    const intent = selectNextBossIntent(state);
    if (intent?.abilityId === 'exposure') exposure = intent;
  }
  assert.ok(exposure);
  assert.equal(exposure.payload.targetPlayerId, 0);
  assert.equal(exposure.payload.cardId, 'playable-3');

  for (let seed = 1; seed <= 80; seed += 1) {
    const state = dominatrixGame();
    state.boss.seed = seed;
    state.boss.currentIntent = null;
    state.players[0].hand = [{ id: 'isolated-q', rank: 'Q', suit: '♦' }];
    state.players[1].hand = [{ id: 'isolated-k', rank: 'K', suit: '♣' }];
    assert.notEqual(selectNextBossIntent(state)?.abilityId, 'exposure');
  }
});

test('tres Correntes controla novos jogos e quatro bloqueia o lixo de forma persistente', () => {
  const state = dominatrixGame();
  state.currentPlayer = 0;
  state.boss.chainsByPlayer[0] = 3;
  assert.equal(canBossCreateMeld(state, 0), false);
  assert.equal(canBossUseMeld(state, 0, 0), true);
  assert.equal(isBossDiscardBlocked(state), false);
  state.boss.chainsByPlayer[0] = 4;
  assert.equal(isBossDiscardBlocked(state), true);
  completeBossPlayerTurn(state, 0);
  assert.equal(getBossChains(state, 0), 4);
});

test('cada nova Limpa remove 4 pontos de Dominação, sem limite artificial por rodada', () => {
  const state = dominatrixGame();
  state.boss.chainsByPlayer[0] = 4;
  const first = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  const second = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 1, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  assert.equal(first.chainsRemoved, 0.32);
  assert.equal(second.chainsRemoved, 0.32);
  assert.ok(Math.abs(getBossChains(state, 0) - 3.36) < 1e-9);
});

test('Posse acumula progresso entre turnos, aceita duas simultaneas e volta ao sorteio apos liberar', () => {
  const state = dominatrixGame();
  state.boss.phase = 2;
  state.teams[0].melds = [
    ['3', '4', '5'].map((rank) => ({ id: `p0-${rank}`, rank, suit: '♣' })),
    ['7', '8', '9'].map((rank) => ({ id: `p1-${rank}`, rank, suit: '♥' })),
    ['9', '10', 'J'].map((rank) => ({ id: `p2-${rank}`, rank, suit: '♠' })),
  ];
  state.boss.possessions = [
    { id: 'pos-0', teamId: 0, meldIndex: 0, progress: 0, required: 1, suppressedDamage: 0 },
    { id: 'pos-1', teamId: 0, meldIndex: 1, progress: 0, required: 1, suppressedDamage: 0 },
  ];
  assert.equal(isBossMeldPossessed(state, 0, 0), true);
  for (let seed = 1; seed <= 80; seed += 1) {
    state.boss.seed = seed;
    state.boss.currentIntent = null;
    assert.notEqual(selectNextBossIntent(state)?.abilityId, 'possession');
  }
  applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: [{ id: 'release-card-a', rank: '6', suit: '♣' }] });
  assert.equal(state.boss.possessions.length, 2);
  applyBossMeldTransition(state, { teamId: 0, playerId: 1, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: [{ id: 'release-card-b', rank: '7', suit: '♣' }] });
  assert.equal(state.boss.possessions.length, 1);
  assert.equal(isBossMeldPossessed(state, 0, 0), false);

  let selectedAgain = false;
  for (let seed = 1; seed <= 300 && !selectedAgain; seed += 1) {
    state.boss.seed = seed;
    state.boss.currentIntent = null;
    selectedAgain = selectNextBossIntent(state)?.abilityId === 'possession';
  }
  assert.equal(selectedAgain, true);
});

test('jogada e recusada quando deixaria somente uma carta presa para o descarte', () => {
  const state = dominatrixGame();
  state.boss.currentIntent = {
    id: 'safe-discard-collar',
    abilityId: 'collar',
    payload: { targetPlayerId: 0, cardId: 'd0-b', cardIds: ['d0-b'] },
  };
  const validation = validateBossMeldPlay(state, 0, [state.players[0].hand[0]]);
  assert.equal(validation.allowed, false);
  assert.equal(validation.message, 'Você precisa conservar uma carta livre para encerrar o turno.');
  assert.equal(state.players[0].hand.length, 2);

  const legacyState = dominatrixGame();
  legacyState.boss.effects = [
    { id: 'choice_lock', playerId: 0, cardId: 'd0-a', expiresAfterTurn: true },
    { id: 'choice_lock', playerId: 0, cardId: 'd0-b', expiresAfterTurn: true },
  ];
  normalizeBossState(legacyState);
  assert.equal(legacyState.boss.effects.some((effect) => effect.cardId === 'd0-a'), true);
  assert.equal(legacyState.boss.effects.some((effect) => effect.cardId === 'd0-b'), false);
  assert.equal(isBossCardBlocked(legacyState, 0, 'd0-b', 'discard'), false);
});

test('Escolha Forcada na fase tres expoe cada compra e cobra somente a carta mantida', () => {
  const state = dominatrixGame();
  state.currentPlayer = 0;
  state.boss.currentIntent = null;
  state.boss.bossFlow = { id: 'phase3-choice-flow', stage: 'choice', queue: [], endsAt: 0 };
  state.boss.awaitingBossTurn = { resumePlayersAfterChoice: true, flowId: 'phase3-choice-flow' };
  state.stock = [{ id: 'phase3-choice-a', rank: '8', suit: '♣' }, { id: 'phase3-choice-b', rank: '9', suit: '♣' }];
  state.boss.pendingChoices = [{ id: 'phase3-choice', playerId: 0, type: 'forced_choice', options: ['draw2', 'chain'], announcedPhase: 3 }];

  const event = resolveBossChoice(state, 0, 'draw2');
  assert.deepEqual(new Set(event.exposedCardIds), new Set(['phase3-choice-a', 'phase3-choice-b']));
  assert.equal(isBossCardBlocked(state, 0, 'phase3-choice-a', 'play'), false);
  assert.equal(isBossCardBlocked(state, 0, 'phase3-choice-a', 'discard'), true);

  state.players[0].hand = state.players[0].hand.filter((card) => card.id !== 'phase3-choice-a');
  completeBossPlayerTurn(state, 0);
  assert.equal(getBossChains(state, 0), 0.64);
  assert.equal(state.boss.effects.some((effect) => effect.id === 'choice_exposure' && effect.playerId === 0), false);
});

test('cartas causam dano individual uma vez sem aliviar Corrente', () => {
  const state = dominatrixGame();
  state.boss.chainsByPlayer[0] = 2;
  const cards = [
    { id: 'damage-3', rank: '3', suit: '♣' },
    { id: 'damage-8', rank: '8', suit: '♣' },
    { id: 'damage-a', rank: 'A', suit: '♣' },
    { id: 'damage-joker', rank: 'JOKER', suit: 'JOKER', joker: true },
  ];
  const first = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: cards });
  assert.equal(first.cardDamage, 50);
  assert.equal(first.canastraDamage, 0);
  assert.equal(first.chainsRemoved, 0);
  assert.equal(getBossChains(state, 0), 2);

  const duplicate = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: cards });
  assert.equal(duplicate, null);
  const canastra = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  assert.equal(canastra.canastraDamage, 200);
  assert.equal(canastra.chainsRemoved, 0.32);
});

test('dano reaplicado pela Posse não duplica em snapshot ou reorganização', () => {
  const state = dominatrixGame();
  state.teams[0].melds = [[{ id: 'possession-base', rank: '3', suit: '♥' }]];
  state.boss.hp = 2100;
  state.boss.possessions = [{ id: 'persistent-possession', teamId: 0, meldIndex: 0, progress: 1, required: 2, progressCardIds: [], contributorPlayerIds: [0], suppressedDamage: 75 }];
  const card = { id: 'possessed-release', rank: 'K', suit: '♥' };
  const release = applyBossMeldTransition(state, { teamId: 0, playerId: 1, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: [card] });
  assert.equal(release.damage, 85);
  assert.equal(state.boss.hp, 2015);
  const restored = JSON.parse(JSON.stringify(state));
  const replay = applyBossMeldTransition(restored, { teamId: 0, playerId: 1, meldIndex: 0, oldKind: 'simple', newKind: 'simple', cardsAdded: [card] });
  assert.equal(replay, null);
  assert.equal(restored.boss.hp, 2015);
});

test('snapshot remove Cofre, Posse e Exposicao invalidos sem criar Corrente', () => {
  const banker = game();
  banker.boss.vaultsByPlayer[0] = { playerId: 0, card: null, requiredDraw: true };
  normalizeBossState(banker);
  assert.equal(getBossVault(banker, 0), null);
  assert.equal(isBossVaultDrawRequired(banker, 0), false);

  const dominatrix = dominatrixGame();
  dominatrix.currentPlayer = 0;
  dominatrix.boss.possessions = [{ id: 'ghost-possession', teamId: 0, meldIndex: 9, progress: 1, required: 2 }];
  dominatrix.boss.currentIntent = {
    id: 'impossible-exposure',
    abilityId: 'exposure',
    duration: 'target_turn',
    payload: { targetPlayerId: 1, cardId: 'd1-a' },
  };
  normalizeBossState(dominatrix);
  assert.equal(dominatrix.boss.possessions.length, 0);
  assert.equal(dominatrix.boss.currentIntent, null);
  assert.equal(getBossChains(dominatrix, 1), 0);
});

test('reload libera fluxo de escolha obsoleto e preserva escolha real', () => {
  const released = dominatrixGame();
  released.boss.bossFlow = { id: 'stale-choice', stage: 'choice', endsAt: 0 };
  released.boss.pendingChoices = [];
  normalizeBossState(released);
  assert.equal(released.boss.bossFlow.stage, 'players');
  assert.equal(canBossPerformCommonAction(released), true);

  const pending = dominatrixGame();
  pending.boss.bossFlow = { id: 'real-choice', stage: 'choice', endsAt: 0 };
  pending.boss.pendingChoices = [{ id: 'persisted', playerId: 0, type: 'forced_choice', options: ['chain'] }];
  normalizeBossState(pending);
  assert.equal(pending.boss.pendingChoices[0].id, 'persisted');
  assert.equal(canBossPerformCommonAction(pending), false);

  const interrupted = dominatrixGame();
  interrupted.boss.currentIntent = null;
  interrupted.boss.bossFlow = {
    id: 'interrupted-ability',
    stage: 'ability',
    queue: [],
    endsAt: 0,
  };
  normalizeBossState(interrupted);
  assert.equal(isBossTurnActive(interrupted), true);
  advanceBossTurn(interrupted, Date.now());
  assert.equal(interrupted.boss.bossFlow.stage, 'players');
  assert.equal(canBossPerformCommonAction(interrupted), true);
});

test('Matriarca inicia registrada com 2300 HP, Buraco Fechado e zero Florescimento', () => {
  const state = matriarchGame();
  assert.equal(state.boss.id, 'matriarca_esmeralda');
  assert.equal(state.boss.maxHp, 2300);
  assert.equal(state.boss.hp, 2300);
  assert.equal(state.boss.bloom, 0);
  assert.equal(state.boss.maxDanger, 10);
  assert.equal(state.variant, 'fechado');
  const intent = selectNextBossIntent(state);
  assert.ok(intent);
  assert.ok(intent.abilityId);
});

test('décima Flor derrota uma vez e cura respeita o limite de cada fase', () => {
  const fatal = matriarchGame();
  assert.equal(changeMatriarchBloom(fatal, 4, 'teste', 'bloom-4').amount, 4);
  assert.equal(changeMatriarchBloom(fatal, 4, 'teste', 'bloom-4'), null);
  assert.equal(fatal.boss.bloom, 4);
  changeMatriarchBloom(fatal, 5, 'teste intermediário', 'bloom-9');
  assert.equal(fatal.boss.result, null);
  changeMatriarchBloom(fatal, 1, 'teste final', 'bloom-10');
  assert.equal(fatal.boss.result.reason, 'max_bloom');
  assert.equal(changeMatriarchBloom(fatal, 1, 'duplicado', 'bloom-6'), null);

  for (const [phase, limit] of [[1, 100], [2, 150], [3, 200]]) {
    const state = matriarchGame();
    state.boss.phase = phase;
    state.boss.hp = 1000;
    const first = healMatriarch(state, limit - 20, 'primeira cura', `heal-${phase}-a`);
    const second = healMatriarch(state, 100, 'segunda cura', `heal-${phase}-b`);
    assert.equal(first.amount + second.amount, limit);
    assert.equal(state.boss.natureHealingThisRound, limit);
    assert.equal(healMatriarch(state, 100, 'excesso', `heal-${phase}-c`), null);
    assert.equal(healMatriarch(state, 100, 'duplicada', `heal-${phase}-b`), null);
  }
});

test('save anterior conserva o alívio de Flores por tier e o marcador sem duplicar no reload', () => {
  const state = matriarchGame();
  delete state.boss.natureBalanceVersion;
  state.boss.bloom = 3;
  state.boss.danger = 3;
  const clean = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  const real = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'limpa', newKind: 'real', cardsAdded: [] });
  const aceToAce = applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'real', newKind: 'asas', cardsAdded: [] });
  assert.equal(clean.bloomRemoved, 1);
  assert.equal(real.bloomRemoved, 1);
  assert.equal(aceToAce.bloomRemoved, 1);
  assert.equal(state.boss.bloom, 0);
  const contribution = getBossMeldContribution(state, 0, 0);
  assert.equal(contribution.matriarchBloomRemoved, 3);
  assert.equal(contribution.matriarchBloomTier, 3);

  const restored = JSON.parse(JSON.stringify(state));
  const duplicate = applyBossMeldTransition(restored, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'real', newKind: 'asas', cardsAdded: [] });
  assert.equal(duplicate, null);
  assert.equal(getBossMeldContribution(restored, 0, 0).matriarchBloomRemoved, 3);
});

test('Semente usa alvo legal, resolve ao ser jogada e cancela alvo desaparecido sem punicao', () => {
  const success = matriarchGame();
  applyMatriarchAbility(success, 'living_seed', { targetPlayerId: 0, cardId: 'mat-0-3' });
  assert.equal(getBossNatureThreats(success).length, 1);
  assert.equal(getBossCardEffect(success, 0, 'mat-0-3'), 'nature-seed');
  const seedCard = success.players[0].hand.find((card) => card.id === 'mat-0-3');
  success.players[0].hand = success.players[0].hand.filter((card) => card.id !== seedCard.id);
  applyBossMeldTransition(success, { teamId: 0, playerId: 0, meldIndex: 0, cardsAdded: [seedCard] });
  assert.equal(getBossNatureThreats(success).length, 0);
  assert.equal(success.boss.bloom, 0);

  const cancelled = matriarchGame();
  applyMatriarchAbility(cancelled, 'living_seed', { targetPlayerId: 0, cardId: 'mat-0-3' });
  cancelled.players[0].hand = cancelled.players[0].hand.filter((card) => card.id !== 'mat-0-3');
  normalizeBossState(cancelled);
  assert.equal(getBossNatureThreats(cancelled).length, 0);
  assert.equal(cancelled.boss.bloom, 0);
  assert.equal(cancelled.boss.hp, 2300);
});

test('limites de ameacas por fase impedem novas marcacoes', () => {
  for (const [phase, limit] of [[1, 1], [2, 2], [3, 3]]) {
    const state = matriarchGame();
    state.boss.phase = phase;
    for (let index = 0; index < limit + 1; index += 1) {
      applyMatriarchAbility(state, 'restorative_dew', { baseHeal: 100, reductionPerCard: 20, countedCardIds: [] }, phase);
    }
    assert.equal(getBossNatureThreats(state).length, limit);
  }
});

test('Raiz e Enxerto resolvem sucesso, falha parcial e falha total separadamente', () => {
  const rootSuccess = matriarchGame();
  applyBossMeldTransition(rootSuccess, { teamId: 0, meldIndex: 0, cardsAdded: [] });
  const rootMeldId = getBossMeldContribution(rootSuccess, 0, 0).meldId;
  applyMatriarchAbility(rootSuccess, 'hungry_root', { meldIndex: 0, meldId: rootMeldId });
  assert.equal(getBossMeldNatureThreats(rootSuccess, 0, 0).length, 1);
  applyBossMeldTransition(rootSuccess, { teamId: 0, playerId: 0, meldIndex: 0, cardsAdded: [{ id: 'root-fed', rank: '6', suit: '♣' }] });
  assert.equal(getBossNatureThreats(rootSuccess).length, 0);

  const rootFailure = matriarchGame();
  rootFailure.boss.hp = 1900;
  applyBossMeldTransition(rootFailure, { teamId: 0, meldIndex: 0, cardsAdded: [] });
  applyMatriarchAbility(rootFailure, 'hungry_root', { meldIndex: 0, meldId: getBossMeldContribution(rootFailure, 0, 0).meldId });
  completeBossPlayerTurn(rootFailure, 0);
  completeBossPlayerTurn(rootFailure, 1);
  assert.equal(rootFailure.boss.bloom, 1);
  assert.equal(rootFailure.boss.hp, 1900);

  for (const fedCount of [0, 1, 2]) {
    const state = matriarchGame();
    state.boss.phase = 2;
    state.boss.phaseTransitions = [1, 2];
    state.boss.hp = 1700;
    applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, cardsAdded: [] });
    applyBossMeldTransition(state, { teamId: 0, meldIndex: 1, cardsAdded: [] });
    const targets = [0, 1].map((meldIndex) => ({ meldIndex, meldId: getBossMeldContribution(state, 0, meldIndex).meldId }));
    applyMatriarchAbility(state, 'graft', { targets, partialHeal: 50 }, 2);
    for (let index = 0; index < fedCount; index += 1) {
      applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: index, cardsAdded: [{ id: `graft-${fedCount}-${index}`, rank: index ? '10' : '6', suit: index ? '♦' : '♣' }] });
    }
    completeBossPlayerTurn(state, 0);
    completeBossPlayerTurn(state, 1);
    assert.equal(state.boss.bloom, fedCount === 0 ? 1 : 0);
    const cardDamage = fedCount === 2 ? 15 : fedCount === 1 ? 5 : 0;
    assert.equal(state.boss.hp, 1700 - cardDamage + (fedCount === 1 ? 50 : 0));
  }
});

for (const abilityId of ['twin_vines', 'graft', 'royal_bloom']) {
  test(`Matriarca ${abilityId}: falhas da mesma ativação somam no máximo +1 Flor`, () => {
    const state = matriarchGame();
    state.boss.phase = 3; state.boss.phaseTransitions = [1, 2, 3];
    const targets = [0, 1].map(meldIndex => {
      applyBossMeldTransition(state, { teamId: 0, meldIndex, cardsAdded: [] });
      return { meldIndex, meldId: getBossMeldContribution(state, 0, meldIndex).meldId };
    });
    const payload = abilityId === 'royal_bloom' ? { objectives: [
      { type: 'seed', targetPlayerId: 0, cardId: state.players[0].hand[0].id },
      ...targets.map(target => ({ type: 'root', ...target })),
    ] } : { targets, targetCount: 2 };
    applyMatriarchAbility(state, abilityId, payload, 3);
    const activationId = state.boss.currentIntent.id;
    completeBossPlayerTurn(state, 0);
    const restored = JSON.parse(JSON.stringify(state)); normalizeBossState(restored);
    completeBossPlayerTurn(restored, 1);
    assert.equal(restored.boss.bloom, 1);
    const threats = restored.boss.natureThreats.filter(t => t.sourceIntentId === activationId);
    assert.equal(threats.reduce((sum, t) => sum + (t.bloomApplied || 0), 0), 1);
    assert.ok(threats.every(t => t.status === 'failed'));
  });
}

test('Matriarca: Pólen Real imediato e falhas posteriores compartilham uma Flor após reload', () => {
  let state = matriarchGame(); state.boss.phase = 3; state.boss.phaseTransitions = [1, 2, 3];
  applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, cardsAdded: [] });
  const meldId = getBossMeldContribution(state, 0, 0).meldId;
  applyMatriarchAbility(state, 'royal_bloom', { objectives: [
    { type: 'pollen', discardCardId: state.discard[0].id },
    { type: 'seed', targetPlayerId: 1, cardId: state.players[1].hand[0].id },
    { type: 'root', meldId, meldIndex: 0 },
  ] }, 3);
  const activationId = state.boss.currentIntent.id;
  const card = state.discard.pop(); state.players[0].hand.push(card);
  notifyBossDiscardTaken(state, 0, [card]); assert.equal(state.boss.bloom, 1);
  state = JSON.parse(JSON.stringify(state)); normalizeBossState(state);
  completeBossPlayerTurn(state, 0); completeBossPlayerTurn(state, 1);
  const threats = state.boss.natureThreats.filter(t => t.sourceIntentId === activationId);
  assert.equal(threats.reduce((sum, t) => sum + (t.bloomApplied || 0), 0), 1);
  assert.equal(state.boss.bloom, 1);
});

test('Matriarca: canastra entre falhas não reabre quota; outra ativação tem sua própria quota', () => {
  let state = matriarchGame(); state.boss.phase = 3; state.boss.phaseTransitions = [1, 2, 3];
  applyBossMeldTransition(state, { teamId: 0, meldIndex: 0, cardsAdded: [] });
  const meldId = getBossMeldContribution(state, 0, 0).meldId;
  applyMatriarchAbility(state, 'royal_bloom', { objectives: [
    { type: 'seed', targetPlayerId: 0, cardId: state.players[0].hand[0].id },
    { type: 'root', meldId, meldIndex: 0 },
  ] }, 3);
  completeBossPlayerTurn(state, 0); assert.equal(state.boss.bloom, 1);
  applyBossMeldTransition(state, { teamId: 0, playerId: 0, meldIndex: 1, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  state = JSON.parse(JSON.stringify(state)); normalizeBossState(state);
  completeBossPlayerTurn(state, 1); assert.equal(state.boss.bloom, 0);
  state.turnNumber = (state.turnNumber || 0) + 2;
  applyMatriarchAbility(state, 'living_seed', { targetPlayerId: 1, cardId: state.players[1].hand[0].id }, 3);
  const nextActivationId = state.boss.currentIntent.id;
  completeBossPlayerTurn(state, 0); completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.natureThreats.filter(t => t.sourceIntentId === nextActivationId).reduce((sum, t) => sum + (t.bloomApplied || 0), 0), 1);
});

test('Polen pune imediatamente a retirada do lixo, Colheita usa as tres faixas e Orvalho conta IDs unicos', () => {
  const pollen = matriarchGame();
  pollen.boss.hp = 1900;
  applyMatriarchAbility(pollen, 'discard_pollen', { discardCardId: 'mat-discard-6' });
  const contaminated = pollen.discard.pop();
  const pollenEvents = notifyBossDiscardTaken(pollen, 0, [contaminated]);
  assert.equal(pollenEvents.length, 1);
  assert.equal(pollenEvents[0].status, 'failed');
  assert.equal(getBossCardEffect(pollen, 0, contaminated.id), null);
  assert.equal(pollen.boss.bloom, 1);
  assert.equal(pollen.boss.hp, 1930);
  completeBossPlayerTurn(pollen, 0);
  assert.equal(pollen.boss.bloom, 1);
  assert.equal(pollen.boss.hp, 1930);

  const changedTop = matriarchGame();
  applyMatriarchAbility(changedTop, 'discard_pollen', { discardCardId: 'mat-discard-6' });
  changedTop.discard.push({ id: 'new-top', rank: '8', suit: '♦' });
  normalizeBossState(changedTop);
  assert.equal(getBossNatureThreats(changedTop).length, 1);
  completeBossPlayerTurn(changedTop, 0);
  assert.equal(getBossNatureThreats(changedTop).length, 1);
  completeBossPlayerTurn(changedTop, 1);
  assert.equal(getBossNatureThreats(changedTop).length, 0);
  assert.equal(changedTop.boss.natureThreats.find((threat) => threat.type === 'pollen')?.status, 'cancelled');
  assert.equal(changedTop.boss.bloom, 0);

  for (const [cards, expectedHeal, expectedBloom] of [[7, 0, 0], [9, 50, 0], [11, 80, 1]]) {
    const state = matriarchGame();
    state.boss.phase = 2;
    state.boss.hp = 1700;
    state.players[0].hand = Array.from({ length: cards }, (_, index) => ({ id: `harvest-${cards}-${index}`, rank: 'Q', suit: '♣' }));
    applyMatriarchAbility(state, 'harvest', { targetPlayerId: 0 }, 2);
    completeBossPlayerTurn(state, 0);
    assert.equal(state.boss.hp, 1700 + expectedHeal);
    assert.equal(state.boss.bloom, expectedBloom);
  }

  const dew = matriarchGame();
  dew.boss.hp = 1800;
  applyMatriarchAbility(dew, 'restorative_dew', { baseHeal: 150, reductionPerCard: 15, countedCardIds: [] });
  const cards = [{ id: 'dew-a', rank: '6', suit: '♣' }, { id: 'dew-b', rank: '10', suit: '♦' }];
  applyBossMeldTransition(dew, { teamId: 0, playerId: 0, meldIndex: 0, cardsAdded: cards });
  applyBossMeldTransition(dew, { teamId: 0, playerId: 0, meldIndex: 0, cardsAdded: cards });
  assert.deepEqual(dew.boss.currentIntent.payload.countedCardIds, ['dew-a', 'dew-b']);
  const dewPresentation = buildBossActionPresentation(dew);
  assert.equal(dewPresentation.progress, '');
  assert.equal(dewPresentation.consequence, 'Cura prevista: 65 HP');
  assert.equal(dewPresentation.rangeMeters?.[0]?.value, 2);
  assert.equal(dewPresentation.rangeMeters?.[0]?.currentEffect, 'CURA 65 HP');
  completeBossPlayerTurn(dew, 0);
  completeBossPlayerTurn(dew, 1);
  assert.equal(dew.boss.hp, 1850);
});

test('Matriarca nao repete a resolucao da mesma rodada depois de normalizar o snapshot', () => {
  const state = matriarchGame();
  state.boss.hp = 1800;
  applyMatriarchAbility(state, 'restorative_dew', { countedCardIds: [] });
  completeBossPlayerTurn(state, 0);
  completeBossPlayerTurn(state, 1);

  const restored = JSON.parse(JSON.stringify(state));
  normalizeBossState(restored);
  const hpAfterResolution = restored.boss.hp;
  const bloomAfterResolution = restored.boss.bloom;
  const resolvedRoundIds = [...restored.boss.resolvedNatureRoundIds];
  const eventCount = restored.boss.eventLog.length;

  completeBossPlayerTurn(restored, 1);

  assert.equal(restored.boss.hp, hpAfterResolution);
  assert.equal(restored.boss.bloom, bloomAfterResolution);
  assert.deepEqual(restored.boss.resolvedNatureRoundIds, resolvedRoundIds);
  assert.equal(restored.boss.eventLog.length, eventCount);
});

test('Casulo absorve, rompe e cura; Coroa encerra sem efeito extra quando a ameaca marcada e cumprida', () => {
  const cocoon = matriarchGame();
  cocoon.boss.phase = 3;
  cocoon.boss.phaseTransitions = [1, 2, 3];
  applyMatriarchAbility(cocoon, 'emerald_cocoon', { amount: 180 }, 3);
  const hit = applyBossMeldTransition(cocoon, { teamId: 0, playerId: 0, meldIndex: 0, cardsAdded: [{ id: 'cocoon-hit', rank: 'JOKER', suit: 'JOKER', joker: true }] });
  assert.equal(hit.absorbedDamage, 20);
  assert.equal(cocoon.boss.hp, 2300);
  const breakEvent = applyBossMeldTransition(cocoon, { teamId: 0, playerId: 0, meldIndex: 0, oldKind: 'simple', newKind: 'limpa', cardsAdded: [] });
  assert.equal(breakEvent.cocoonBroken, true);
  assert.equal(cocoon.boss.hp, 2100);

  const healing = matriarchGame();
  healing.boss.phase = 3;
  healing.boss.phaseTransitions = [1, 2, 3];
  healing.boss.hp = 1500;
  applyMatriarchAbility(healing, 'emerald_cocoon', { amount: 180 }, 3);
  completeBossPlayerTurn(healing, 0);
  completeBossPlayerTurn(healing, 1);
  assert.equal(healing.boss.hp, 1590);
  assert.equal(healing.boss.emeraldCocoon, null);

  const crown = matriarchGame();
  crown.boss.phase = 3;
  crown.boss.phaseTransitions = [1, 2, 3];
  crown.boss.hp = 1500;
  applyBossMeldTransition(crown, { teamId: 0, meldIndex: 0, cardsAdded: [] });
  applyBossMeldTransition(crown, { teamId: 0, meldIndex: 1, cardsAdded: [] });
  crown.boss.natureThreats = [0].map((meldIndex) => ({
    id: 'crown-root-marked',
    name: 'Raiz Faminta',
    type: 'root',
    meldIndex,
    meldId: getBossMeldContribution(crown, 0, meldIndex).meldId,
    healAmount: 60,
    bloomAmount: 1,
    status: 'active',
  }));
  applyMatriarchAbility(crown, 'spring_crown', { markedThreatId: 'crown-root-marked', markedThreatName: 'Raiz Faminta' }, 3);
  applyBossMeldTransition(crown, { teamId: 0, playerId: 0, meldIndex: 0, cardsAdded: [{ id: 'crown-contained', rank: '9', suit: crown.teams[0].melds[0][0].suit }] });
  assert.equal(crown.boss.hp, 1490);
  assert.equal(crown.boss.bloom, 0);
  assert.equal(crown.boss.springCrown.status, 'completed');
  assert.equal(crown.boss.pendingRootPropagation, null);
});

test('Renascimento ocorre uma vez, inclusive no ataque final, e prioridades do bot refletem urgencia', () => {
  const state = matriarchGame();
  state.boss.phase = 3;
  state.boss.phaseTransitions = [1, 2, 3];
  state.boss.hp = 20;
  state.boss.bloom = 3;
  state.boss.danger = 3;
  applyBossMeldTransition(state, {
    teamId: 0,
    playerId: 0,
    meldIndex: 0,
    oldKind: 'simple',
    newKind: 'simple',
    cardsAdded: [{ id: 'rebirth-hit-1', rank: 'JOKER', suit: 'JOKER', joker: true }],
  });
  assert.equal(state.boss.hp, 300);
  assert.equal(state.boss.bloom, 2);
  assert.equal(state.boss.rebirthUsed, true);
  state.boss.hp = 20;
  state.boss.bloom = 3;
  state.boss.danger = 3;
  applyBossMeldTransition(state, {
    teamId: 0,
    playerId: 0,
    meldIndex: 1,
    oldKind: 'simple',
    newKind: 'simple',
    cardsAdded: [{ id: 'rebirth-hit-2', rank: 'JOKER', suit: 'JOKER', joker: true }],
  });
  assert.equal(state.boss.hp, 0);
  assert.equal(state.boss.defeated, true);

  const final = matriarchGame();
  final.boss.phase = 3;
  final.boss.phaseTransitions = [1, 2, 3];
  final.boss.hp = 100;
  final.boss.bloom = 3;
  final.boss.danger = 3;
  applyBossFinalStrike(final, 0, 0);
  assert.equal(final.boss.hp, 300);
  assert.equal(final.boss.result, null);
  assert.equal(final.boss.rebirthUsed, true);

  const priorities = matriarchGame();
  priorities.boss.phase = 3;
  priorities.boss.bloom = 9;
  priorities.boss.danger = 9;
  priorities.boss.natureThreats = [{ id: 'urgent-seed', type: 'seed', targetPlayerId: 0, cardId: 'mat-0-3', status: 'active' }];
  const botPlan = getBossNaturePriorities(priorities, 0);
  assert.equal(botPlan.urgent, true);
  assert.deepEqual(botPlan.markedCardIds, ['mat-0-3']);
});

test('fase hibrida e introducao de fase usam habilidades exclusivas da Matriarca', () => {
  const state = matriarchGame();
  state.boss.hp = 1400;
  state.boss.currentIntent = { id: 'phase-trigger', abilityId: 'restorative_dew', name: 'Orvalho', duration: 'full_round', payload: { baseHeal: 100, reductionPerCard: 20, countedCardIds: [] } };
  completeBossPlayerTurn(state, 0);
  assert.equal(state.boss.pendingPhase, 2);
  completeBossPlayerTurn(state, 1);
  assert.equal(state.boss.phase, 2);
  state.boss.currentIntent = null;
  const intro = selectNextBossIntent(state);
  assert.equal(intro.selectionSource, 'phase_intro');
  assert.ok(['twin_vines', 'graft', 'discard_pollen', 'harvest'].includes(intro.abilityId));
});
